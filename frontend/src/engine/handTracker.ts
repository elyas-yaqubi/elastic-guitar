// Thin wrapper around MediaPipe's HandLandmarker. The model and WASM runtime are
// served from our own static assets (public/models, public/wasm), never a CDN.

import { FilesetResolver, HandLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import { TUNING } from './tuning';

export interface RawHand {
  /** "Left" / "Right" from the person's point of view (we feed unmirrored frames). */
  handedness: string;
  /** 21 landmarks, normalized 0..1 in the unmirrored video frame. */
  landmarks: NormalizedLandmark[];
}

export type Delegate = 'GPU' | 'CPU';

// Vite's BASE_URL ends with "/" ("/" in dev and with the default S3 build).
const BASE = import.meta.env.BASE_URL;
const WASM_PATH = `${BASE}wasm`;
const MODEL_PATH = `${BASE}models/hand_landmarker.task`;

export class HandTracker {
  private lastVideoTime = -1;

  private constructor(
    private readonly landmarker: HandLandmarker,
    readonly delegate: Delegate,
  ) {}

  /** Loads the WASM + model. Tries the GPU delegate first, then falls back to CPU. */
  static async create(): Promise<HandTracker> {
    const fileset = await FilesetResolver.forVisionTasks(WASM_PATH);
    const make = (delegate: Delegate) =>
      HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL_PATH, delegate },
        runningMode: 'VIDEO',
        numHands: TUNING.detection.numHands,
        minHandDetectionConfidence: TUNING.detection.minHandDetectionConfidence,
        minHandPresenceConfidence: TUNING.detection.minHandPresenceConfidence,
        minTrackingConfidence: TUNING.detection.minTrackingConfidence,
      });

    try {
      return new HandTracker(await make('GPU'), 'GPU');
    } catch (err) {
      console.warn('[handTracker] GPU delegate failed, falling back to CPU', err);
      return new HandTracker(await make('CPU'), 'CPU');
    }
  }

  /**
   * Runs detection on the current video frame. Returns null when the video has
   * not advanced since the last call (the screen refreshes faster than most
   * webcams deliver frames, so re-detecting the same frame is wasted work).
   */
  detect(video: HTMLVideoElement, timestampMs: number): RawHand[] | null {
    if (video.currentTime === this.lastVideoTime) return null;
    this.lastVideoTime = video.currentTime;

    const result = this.landmarker.detectForVideo(video, timestampMs);
    return result.landmarks.map((landmarks, i) => ({
      landmarks,
      handedness: result.handedness[i]?.[0]?.categoryName ?? 'Unknown',
    }));
  }

  /** Forces the next detect() to run (e.g. after the camera restarts). */
  resetFrameClock(): void {
    this.lastVideoTime = -1;
  }

  close(): void {
    this.landmarker.close();
  }
}

/** Pairs of landmark indices that form the hand skeleton (for drawing). */
export const HAND_CONNECTIONS = HandLandmarker.HAND_CONNECTIONS;
