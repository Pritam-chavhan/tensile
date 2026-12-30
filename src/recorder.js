// Records the instrument (picture + sound) straight to a video file, framed
// for where it will be posted: 16:9 for the web, 9:16 for LinkedIn and Reels.

const TYPES = [
  'video/mp4;codecs=avc1.42E01F,mp4a.40.2',
  'video/mp4;codecs=avc1,mp4a',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];

export const FORMATS = {
  landscape: { w: 1920, h: 1080, label: '16:9' },
  vertical: { w: 1080, h: 1920, label: '9:16' },
};

export function pickMimeType() {
  if (typeof MediaRecorder === 'undefined') return null;
  return TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
}

export class Recorder {
  constructor(source, audioStream) {
    this.source = source;
    this.audioStream = audioStream;
    this.recording = false;
    this.startedAt = 0;
  }

  get supported() {
    return pickMimeType() !== null && 'captureStream' in HTMLCanvasElement.prototype;
  }

  /**
   * @param {'landscape'|'vertical'} format
   * @param {{x,y,w,h}} crop  region of the source canvas, in CSS px
   * @param {number} dpr      source canvas pixel ratio
   */
  start(format, crop, dpr) {
    const f = FORMATS[format];
    this.format = format;
    this.crop = crop;
    this.dpr = dpr;
    this.canvas = document.createElement('canvas');
    this.canvas.width = f.w;
    this.canvas.height = f.h;
    this.ctx = this.canvas.getContext('2d');
    const stream = this.canvas.captureStream(30);
    for (const t of this.audioStream?.getAudioTracks() ?? []) stream.addTrack(t);
    this.mime = pickMimeType();
    this.chunks = [];
    this.rec = new MediaRecorder(stream, {
      mimeType: this.mime || undefined,
      videoBitsPerSecond: 9_000_000,
      audioBitsPerSecond: 192_000,
    });
    this.rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.rec.start(250);
    this.recording = true;
    this.startedAt = performance.now();
  }

  /** Copy the latest frame (call right after the main canvas has been drawn). */
  frame() {
    if (!this.recording) return;
    const { ctx, canvas, crop, dpr } = this;
    const sx = crop.x * dpr, sy = crop.y * dpr, sw = crop.w * dpr, sh = crop.h * dpr;
    // cover-fit the crop into the output frame
    const scale = Math.max(canvas.width / sw, canvas.height / sh);
    const dw = sw * scale, dh = sh * scale;
    ctx.fillStyle = '#05060b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(this.source, sx, sy, sw, sh, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
    this.watermark();
  }

  watermark() {
    const { ctx, canvas } = this;
    const s = canvas.width / 1080;
    ctx.save();
    ctx.font = `600 ${Math.round(26 * s)}px "Space Grotesk", system-ui, sans-serif`;
    ctx.textBaseline = 'bottom';
    const pad = 36 * s;
    const grad = ctx.createLinearGradient(pad, 0, pad + 160 * s, 0);
    grad.addColorStop(0, '#ffd79a');
    grad.addColorStop(1, '#ff8fb5');
    ctx.fillStyle = grad;
    ctx.fillText('Tensile', pad, canvas.height - pad - 22 * s);
    ctx.font = `400 ${Math.round(17 * s)}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.fillText('github.com/Pritam-chavhan/tensile', pad, canvas.height - pad);
    ctx.restore();
  }

  elapsed() {
    return this.recording ? (performance.now() - this.startedAt) / 1000 : 0;
  }

  /** Stop and resolve with { blob, filename }. */
  stop() {
    return new Promise((resolve) => {
      if (!this.rec) return resolve(null);
      this.rec.onstop = () => {
        const type = this.rec.mimeType || this.mime || 'video/webm';
        const ext = type.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(this.chunks, { type });
        const d = new Date();
        const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
        resolve({ blob, filename: `tensile-${this.format}-${stamp}.${ext}` });
      };
      this.recording = false;
      this.rec.stop();
    });
  }
}

export function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
