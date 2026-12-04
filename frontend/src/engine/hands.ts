// Turns raw MediaPipe hands into canvas-space hands with smoothed key points.
// Keeps one set of One Euro filters per hand so smoothing is continuous
// from frame to frame.

import { landmarkToCanvas, type Point, type VideoRect } from './geometry';
import type { RawHand } from './handTracker';
import { PointFilter } from './smoothing';
import { TUNING } from './tuning';

/** MediaPipe hand landmark indices we use (see the hand landmarker docs). */
export const LM = {
  WRIST: 0,
  THUMB_TIP: 4,
  INDEX_TIP: 8,
  MIDDLE_KNUCKLE: 9, // middle finger MCP joint
} as const;

export interface TrackedHand {
  /** Stable id across frames ("Left" / "Right"), used to keep per-hand state. */
  id: string;
  /** All 21 landmarks in canvas pixels (unsmoothed; drawn in debug mode). */
  points: Point[];
  /** Smoothed key points in canvas pixels. */
  wrist: Point;
  thumbTip: Point;
  indexTip: Point;
  middleKnuckle: Point;
}

interface HandFilters {
  wrist: PointFilter;
  thumbTip: PointFilter;
  indexTip: PointFilter;
  middleKnuckle: PointFilter;
}

function makeFilters(): HandFilters {
  const p = TUNING.smoothing;
  return {
    wrist: new PointFilter(p),
    thumbTip: new PointFilter(p),
    indexTip: new PointFilter(p),
    middleKnuckle: new PointFilter(p),
  };
}

export class HandProcessor {
  private filters = new Map<string, HandFilters>();

  /** Converts this frame's detections to canvas space and smooths the key points. */
  process(raw: RawHand[], rect: VideoRect, timeMs: number): TrackedHand[] {
    const seen = new Set<string>();
    const hands: TrackedHand[] = [];

    for (const hand of raw) {
      // MediaPipe can occasionally label both hands the same; keep ids unique.
      let id = hand.handedness;
      if (seen.has(id)) id = `${id}-2`;
      seen.add(id);

      let f = this.filters.get(id);
      if (!f) {
        f = makeFilters();
        this.filters.set(id, f);
      }

      const points = hand.landmarks.map((lm) => landmarkToCanvas(lm.x, lm.y, rect));
      const at = (i: number): Point => points[i] ?? { x: 0, y: 0 };
      hands.push({
        id,
        points,
        wrist: f.wrist.filter(at(LM.WRIST), timeMs),
        thumbTip: f.thumbTip.filter(at(LM.THUMB_TIP), timeMs),
        indexTip: f.indexTip.filter(at(LM.INDEX_TIP), timeMs),
        middleKnuckle: f.middleKnuckle.filter(at(LM.MIDDLE_KNUCKLE), timeMs),
      });
    }

    // A hand that vanished starts fresh when it returns (no smoothing across the gap).
    for (const id of this.filters.keys()) {
      if (!seen.has(id)) this.filters.delete(id);
    }
    return hands;
  }

  /** Call when the canvas size changes: old pixel positions are meaningless. */
  reset(): void {
    this.filters.clear();
  }
}
