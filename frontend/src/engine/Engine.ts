// The real-time core. Owns the requestAnimationFrame loop:
//
//   camera frame -> MediaPipe detection -> canvas-space hands (smoothed) -> draw
//
// (Gestures, strings, strumming and audio join this loop in Milestones 2-3.)
//
// This is plain TypeScript on purpose: running 60 times a second through React
// state would re-render the UI every frame. React creates one Engine, calls
// start() from the Start button, and dispose() on unmount. The engine reports
// back only on rare events (status changes) through callbacks.

import { unlockAudio } from './audio';
import { Camera, CameraError } from './camera';
import { FpsMeter } from './fps';
import { coverRect } from './geometry';
import { HandProcessor, type TrackedHand } from './hands';
import { HandTracker } from './handTracker';
import { Renderer } from './renderer';
import { TUNING } from './tuning';

export type EngineStatus =
  | { state: 'idle' }
  | { state: 'loading'; message: string }
  | { state: 'running' }
  | { state: 'error'; message: string; kind?: CameraError['kind'] };

export interface EngineOptions {
  debug: boolean;
  onStatus: (status: EngineStatus) => void;
  /** Non-fatal, user-visible messages (e.g. "switched to lower resolution"). */
  onNotice?: (message: string) => void;
}

export class Engine {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly renderer: Renderer;
  private readonly camera = new Camera();
  private readonly handProcessor = new HandProcessor();
  private readonly resizeObserver: ResizeObserver;
  private tracker: HandTracker | null = null;

  private width = 0; // canvas size in CSS pixels
  private height = 0;
  private hands: TrackedHand[] = [];
  private rafId = 0;
  private started = false;
  private disposed = false;

  // Performance monitoring.
  private readonly loopFps = new FpsMeter();
  private readonly detectFps = new FpsMeter();
  private runningSince = 0;
  private lowFpsSince = 0;
  private usingFallbackResolution = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly options: EngineOptions,
  ) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D is not supported');
    this.ctx = ctx;
    this.renderer = new Renderer(ctx);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();
  }

  /** Must be called from a click handler (audio unlock needs a user gesture). */
  async start(): Promise<void> {
    if (this.started) return;
    this.started = true;

    // Kick off the audio unlock synchronously, inside the user gesture.
    const audioReady = unlockAudio();

    this.options.onStatus({ state: 'loading', message: 'Starting camera and hand model…' });
    // Load the model and start the camera in parallel; on a retry, reuse the model.
    const [trackerResult, cameraResult, audioResult] = await Promise.allSettled([
      this.tracker ?? HandTracker.create(),
      this.camera.start(TUNING.camera.width, TUNING.camera.height),
      audioReady,
    ]);
    if (trackerResult.status === 'fulfilled') this.tracker = trackerResult.value;

    if (this.disposed) {
      this.dispose(); // unmounted while loading: release what just started
      return;
    }
    if (audioResult.status === 'rejected') {
      console.warn('[engine] audio unlock failed', audioResult.reason);
    }
    const failure =
      cameraResult.status === 'rejected'
        ? cameraResult.reason
        : trackerResult.status === 'rejected'
          ? trackerResult.reason
          : null;
    if (failure) {
      this.started = false; // allow the user to retry
      this.camera.stop();
      this.options.onStatus(
        failure instanceof CameraError
          ? { state: 'error', message: failure.message, kind: failure.kind }
          : {
              state: 'error',
              message: `Could not load hand tracking (${failure instanceof Error ? failure.message : String(failure)}).`,
            },
      );
      return;
    }

    this.runningSince = performance.now();
    this.options.onStatus({ state: 'running' });
    this.rafId = requestAnimationFrame(this.tick);
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.camera.stop();
    this.tracker?.close();
    this.tracker = null;
  }

  /** One frame of the loop. Arrow function so `this` is bound for rAF. */
  private tick = (now: number): void => {
    if (this.disposed) return;
    this.loopFps.tick(now);

    const video = this.camera.ready ? this.camera.video : null;
    const rect = video
      ? coverRect(video.videoWidth, video.videoHeight, this.width, this.height)
      : null;

    if (video && rect && this.tracker) {
      const raw = this.tracker.detect(video, now);
      if (raw) {
        // New camera frame: update hands. Otherwise keep last frame's hands.
        this.detectFps.tick(now);
        this.hands = this.handProcessor.process(raw, rect, now);
      }
    }

    this.renderer.draw({
      width: this.width,
      height: this.height,
      video,
      videoRect: rect,
      hands: this.hands,
      debug: this.options.debug
        ? {
            loopFps: this.loopFps.value,
            detectFps: this.detectFps.value,
            delegate: this.tracker?.delegate ?? '…',
            resolution: video ? `${video.videoWidth}×${video.videoHeight}` : '…',
          }
        : null,
    });

    this.checkPerformance(now);
    this.rafId = requestAnimationFrame(this.tick);
  };

  /**
   * If the loop stays below TUNING.performance.lowFps, restart the camera at a
   * lower resolution once (smaller frames = faster detection and drawing).
   */
  private checkPerformance(now: number): void {
    const p = TUNING.performance;
    if (this.usingFallbackResolution || now - this.runningSince < p.warmupMs) return;

    if (this.loopFps.value === 0 || this.loopFps.value >= p.lowFps) {
      this.lowFpsSince = 0;
      return;
    }
    if (this.lowFpsSince === 0) this.lowFpsSince = now;
    if (now - this.lowFpsSince < p.lowFpsGraceMs) return;

    this.usingFallbackResolution = true;
    const c = TUNING.camera;
    console.info(
      `[engine] low FPS (${this.loopFps.value.toFixed(1)}), trying ${c.fallbackWidth}×${c.fallbackHeight}`,
    );
    this.camera
      .start(c.fallbackWidth, c.fallbackHeight)
      .then(() => {
        this.tracker?.resetFrameClock();
        this.handProcessor.reset();
        this.options.onNotice?.('Low frame rate: switched to a lower camera resolution.');
      })
      .catch((err: unknown) => {
        if (this.disposed) return;
        this.options.onStatus({
          state: 'error',
          message: err instanceof Error ? err.message : 'Camera restart failed.',
        });
      });
  }

  /** Match the canvas backing store to its CSS size × devicePixelRatio. */
  private resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, TUNING.performance.maxDevicePixelRatio);
    const { width, height } = this.canvas.getBoundingClientRect();
    if (width === this.width && height === this.height) return;
    this.width = width;
    this.height = height;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    // Draw in CSS pixels; the transform scales up to device pixels.
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Pixel positions from before the resize no longer line up.
    this.handProcessor.reset();
    this.hands = [];
    // When not running yet, paint the background once so the canvas isn't blank white.
    if (!this.rafId) {
      this.renderer.draw({ width, height, video: null, videoRect: null, hands: [], debug: null });
    }
  }
}
