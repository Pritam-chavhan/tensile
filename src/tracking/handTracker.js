// Webcam + MediaPipe Hand Landmarker, running on the GPU when it can.
//
// Everything stays on the device: frames go from the camera straight into the
// model in this tab and are never uploaded anywhere.

import { HandSmoother } from './oneEuro.js';

const VISION_VERSION = '1.5.0';
const VISION_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VISION_VERSION}`;
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export class HandTracker {
  constructor() {
    this.video = document.createElement('video');
    this.video.playsInline = true;
    this.video.muted = true;
    this.landmarker = null;
    this.lastVideoTime = -1;
    this.inferMs = 0;
    this.delegate = 'GPU';
    this.slots = []; // smoothed hands carried between frames
  }

  async start(onStatus = () => {}) {
    onStatus('Asking for the camera…');
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 }, facingMode: 'user' },
      audio: false,
    });
    this.stream = stream;
    this.video.srcObject = stream;
    await this.video.play();

    onStatus('Loading hand tracking…');
    const { FilesetResolver, HandLandmarker } = await import(`${VISION_URL}/vision_bundle.mjs`);
    const fileset = await FilesetResolver.forVisionTasks(`${VISION_URL}/wasm`);
    const make = (delegate) =>
      HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
    try {
      this.landmarker = await make('GPU');
    } catch {
      this.delegate = 'CPU';
      this.landmarker = await make('CPU');
    }
    onStatus('');
  }

  get ready() {
    return !!this.landmarker && this.video.readyState >= 2;
  }

  get size() {
    return { w: this.video.videoWidth || 1280, h: this.video.videoHeight || 720 };
  }

  /**
   * Run the model on the newest frame (once per new frame).
   * @param {(p:{x:number,y:number}) => {x:number,y:number}} toScreen  maps normalised video coords to canvas px
   * @returns {null | Array<{landmarks, world, label, score, wrist}>} null when no new frame
   */
  detect(toScreen, nowMs) {
    if (!this.ready) return null;
    const v = this.video;
    if (v.currentTime === this.lastVideoTime) return null;
    this.lastVideoTime = v.currentTime;
    const t0 = performance.now();
    const res = this.landmarker.detectForVideo(v, nowMs);
    this.inferMs = this.inferMs * 0.85 + (performance.now() - t0) * 0.15;

    const raw = (res.landmarks || []).map((lm, i) => ({
      screen: lm.map((p) => ({ ...toScreen(p), z: p.z })),
      world: res.worldLandmarks?.[i],
      score: res.handedness?.[i]?.[0]?.score ?? res.handednesses?.[i]?.[0]?.score ?? 1,
    }));
    return this.smooth(raw, nowMs / 1000);
  }

  /** Keep each hand's filter attached to the same physical hand between frames. */
  smooth(raw, t) {
    const used = new Set();
    const next = [];
    for (const h of raw) {
      const wrist = h.screen[0];
      let best = -1;
      let bestD = Infinity;
      this.slots.forEach((s, i) => {
        if (used.has(i)) return;
        const d = Math.hypot(s.wrist.x - wrist.x, s.wrist.y - wrist.y);
        if (d < bestD) { bestD = d; best = i; }
      });
      let slot;
      if (best >= 0 && bestD < 260) {
        slot = this.slots[best];
        used.add(best);
      } else {
        slot = { smoother: new HandSmoother({ minCutoff: 1.6, beta: 0.035 }), id: Math.random().toString(36).slice(2, 7) };
      }
      const landmarks = slot.smoother.apply(h.screen, t);
      slot.wrist = landmarks[0];
      next.push({ ...slot, landmarks, world: h.world, score: h.score, wrist: landmarks[0] });
    }
    this.slots = next.map(({ smoother, id, wrist }) => ({ smoother, id, wrist }));
    return next;
  }

  stop() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.landmarker?.close?.();
    this.landmarker = null;
  }
}
