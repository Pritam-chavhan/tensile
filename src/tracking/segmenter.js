// Cuts you out of the camera image with MediaPipe's selfie segmenter, so a
// scene can sit behind you and the crowd can sit around you.
//
// Like the hand tracking, it runs entirely in this tab. The model is about
// 250 KB. The mask is eased between frames and given a soft edge, and it only
// runs on every other frame, which is plenty for a person and keeps the hand
// tracking fast.

const visionUrl = (v) => `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${v}`;
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class PersonSegmenter {
  constructor() {
    this.seg = null;
    this.ready = false;
    this.failed = false;
    this.loading = false;
    this.delegate = '';
    this.frame = 0;
    this.lastTs = -1;
    this.prev = null;
    this.votes = 0; // > 0 means the model reports background, not person
    this.coverage = 0;
    this.ms = 0;
    this.mask = null;
    this.person = null;
  }

  async load(version = '1.5.0') {
    if (this.loading || this.ready) return;
    this.loading = true;
    try {
      const url = visionUrl(version);
      const { FilesetResolver, ImageSegmenter } = await import(`${url}/vision_bundle.mjs`);
      const fileset = await FilesetResolver.forVisionTasks(`${url}/wasm`);
      const make = (delegate) =>
        ImageSegmenter.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate },
          runningMode: 'VIDEO',
          outputConfidenceMasks: true,
          outputCategoryMask: false,
        });
      try {
        this.seg = await make('GPU');
        this.delegate = 'GPU';
      } catch {
        this.seg = await make('CPU');
        this.delegate = 'CPU';
      }
      this.ready = true;
    } catch (err) {
      console.warn('person cut-out unavailable, scenes will light the camera image instead', err);
      this.failed = true;
    } finally {
      this.loading = false;
    }
  }

  async retryOnCpu() {
    if (this.delegate === 'CPU' || this.switching) return this.fail();
    this.switching = true;
    this.ready = false;
    try {
      this.seg?.close?.();
      const url = visionUrl('1.5.0');
      const { FilesetResolver, ImageSegmenter } = await import(`${url}/vision_bundle.mjs`);
      const fileset = await FilesetResolver.forVisionTasks(`${url}/wasm`);
      this.seg = await ImageSegmenter.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
        runningMode: 'VIDEO',
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      });
      this.delegate = 'CPU';
      this.ready = true;
    } catch {
      this.fail();
    } finally {
      this.switching = false;
    }
  }

  fail() {
    this.failed = true;
    this.ready = false;
    this.person = null;
  }

  // Run on the newest frame and rebuild the cut-out. Returns the cut-out
  // canvas (video orientation, not mirrored) or null.
  update(video, nowMs, tint = null) {
    if (!this.ready || !video || video.readyState < 2) return null;
    this.frame++;
    if (!this.mask || this.frame % 2 === 0) {
      const ts = Math.max(this.lastTs + 1, Math.round(nowMs));
      this.lastTs = ts;
      const t0 = performance.now();
      let res;
      try {
        res = this.seg.segmentForVideo(video, ts);
      } catch (err) {
        console.warn('person cut-out failed on', this.delegate, err);
        this.retryOnCpu();
        return null;
      }
      const m = res?.confidenceMasks?.[0];
      if (m) {
        this.ingest(m.getAsFloat32Array(), m.width, m.height);
      }
      res?.close?.();
      this.ms = this.ms * 0.85 + (performance.now() - t0) * 0.15;
    }
    if (!this.mask) return null;
    this.composite(video, tint);
    return this.person;
  }

  ingest(data, mw, mh) {
    if (!this.mask || this.mask.width !== mw || this.mask.height !== mh) {
      this.mask = document.createElement('canvas');
      this.mask.width = mw;
      this.mask.height = mh;
      this.mctx = this.mask.getContext('2d');
      this.img = this.mctx.createImageData(mw, mh);
      this.prev = new Float32Array(mw * mh);
      this.prev.fill(-1);
    }
    // Which way round is the mask? People sit in the middle and lower part of
    // the frame; the top corners are almost always background.
    let centre = 0, nc = 0, edge = 0, ne = 0;
    for (let y = 0; y < mh; y += 4) {
      for (let x = 0; x < mw; x += 4) {
        const v = data[y * mw + x];
        if (x > mw * 0.38 && x < mw * 0.62 && y > mh * 0.45) { centre += v; nc++; }
        else if (y < mh * 0.18 && (x < mw * 0.15 || x > mw * 0.85)) { edge += v; ne++; }
      }
    }
    centre /= nc || 1;
    edge /= ne || 1;
    if (Math.abs(centre - edge) > 0.25) this.votes = Math.max(-40, Math.min(40, this.votes + (edge > centre ? 1 : -1)));
    const invert = this.votes > 0;

    const px = this.img.data;
    const prev = this.prev;
    let cover = 0;
    for (let i = 0; i < mw * mh; i++) {
      let c = data[i];
      if (invert) c = 1 - c;
      const p = prev[i];
      const s = p < 0 ? c : p * 0.4 + c * 0.6;
      prev[i] = s;
      const a = smooth(0.32, 0.72, s);
      cover += a;
      const j = i * 4;
      px[j] = 255;
      px[j + 1] = 255;
      px[j + 2] = 255;
      px[j + 3] = a * 255;
    }
    this.coverage = cover / (mw * mh);
    this.mctx.putImageData(this.img, 0, 0);
  }

  composite(video, tint) {
    const vw = video.videoWidth || 1280;
    const vh = video.videoHeight || 720;
    const k = Math.min(1, 960 / vw);
    const pw = Math.round(vw * k);
    const ph = Math.round(vh * k);
    if (!this.person || this.person.width !== pw || this.person.height !== ph) {
      this.person = document.createElement('canvas');
      this.person.width = pw;
      this.person.height = ph;
      this.pctx = this.person.getContext('2d');
    }
    const c = this.pctx;
    c.globalCompositeOperation = 'copy';
    c.filter = 'none';
    c.drawImage(video, 0, 0, pw, ph);
    c.globalCompositeOperation = 'destination-in';
    c.imageSmoothingEnabled = true;
    if ('filter' in c) c.filter = `blur(${Math.max(1, pw / 420).toFixed(1)}px)`;
    c.drawImage(this.mask, 0, 0, pw, ph);
    if ('filter' in c) c.filter = 'none';
    if (tint) {
      // let the scene's light fall on you
      c.globalCompositeOperation = 'source-atop';
      c.fillStyle = `rgba(${tint[0]},${tint[1]},${tint[2]},0.14)`;
      c.fillRect(0, 0, pw, ph);
    }
    c.globalCompositeOperation = 'source-over';
  }

  close() {
    this.seg?.close?.();
    this.seg = null;
    this.ready = false;
  }
}
