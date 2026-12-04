// Every tunable number in the engine lives here, so tuning never means hunting
// through the code. Distances are in canvas CSS pixels unless noted.

export const TUNING = {
  camera: {
    /** Preferred capture size; the browser picks the closest it supports. */
    width: 1280,
    height: 720,
    /** Used if the loop runs below performance.lowFps (detection is cheaper on smaller frames). */
    fallbackWidth: 640,
    fallbackHeight: 480,
  },

  detection: {
    numHands: 2,
    minHandDetectionConfidence: 0.5,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  },

  /**
   * One Euro filter (applied in canvas pixel space, so `beta` is per px/s of speed).
   * Lower minCutoff = less jitter at rest; higher beta = less lag when moving fast.
   */
  smoothing: {
    minCutoff: 1.0,
    beta: 0.02,
    dCutoff: 1.0,
  },

  performance: {
    /** Below this loop FPS we drop to the fallback camera resolution (once). */
    lowFps: 24,
    /** How long FPS must stay low before we react (ignores warm-up hiccups). */
    lowFpsGraceMs: 3000,
    /** Wait this long after start before judging FPS (model warm-up is slow). */
    warmupMs: 3000,
    /** Cap devicePixelRatio so a 4K screen doesn't quadruple the canvas cost. */
    maxDevicePixelRatio: 2,
  },
} as const;
