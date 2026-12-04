// One Euro filter (Casiez, Roussel & Vogel, CHI 2012).
//
// Hand landmarks jitter by a few pixels even when the hand is still. A plain
// low-pass filter removes jitter but adds lag when the hand moves fast. The One
// Euro filter is a low-pass filter whose cutoff frequency adapts to speed:
//
//   cutoff = minCutoff + beta * |speed|
//
// - Hand still  -> speed ~ 0 -> low cutoff  -> heavy smoothing (no jitter).
// - Hand moving -> high speed -> high cutoff -> light smoothing (little lag).
//
// Each step is an exponential moving average  x̂ = α·x + (1 − α)·x̂_prev, where
// the smoothing factor α comes from the cutoff and the time step:
//
//   τ = 1 / (2π · cutoff),   α = 1 / (1 + τ / Δt)
//
// The speed itself is also smoothed (with the fixed dCutoff) so one noisy frame
// doesn't open the filter up.

import type { Point } from './geometry';

export interface OneEuroParams {
  minCutoff: number; // Hz
  beta: number; // cutoff increase per unit of speed
  dCutoff: number; // Hz, for the speed estimate
}

function alpha(cutoffHz: number, dtSeconds: number): number {
  const tau = 1 / (2 * Math.PI * cutoffHz);
  return 1 / (1 + tau / dtSeconds);
}

/** One Euro filter for a single number (e.g. the x coordinate of a fingertip). */
export class OneEuroFilter {
  private prevValue: number | null = null;
  private prevSpeed = 0;
  private prevTimeMs = 0;

  constructor(private readonly params: OneEuroParams) {}

  /** Feed a new sample taken at `timeMs`; returns the smoothed value. */
  filter(value: number, timeMs: number): number {
    if (this.prevValue === null) {
      // First sample: nothing to smooth against yet.
      this.prevValue = value;
      this.prevTimeMs = timeMs;
      return value;
    }

    const dt = (timeMs - this.prevTimeMs) / 1000;
    if (dt <= 0) return this.prevValue; // same frame or clock went backwards

    // 1. Smoothed speed (units per second).
    const rawSpeed = (value - this.prevValue) / dt;
    const speed = this.prevSpeed + alpha(this.params.dCutoff, dt) * (rawSpeed - this.prevSpeed);

    // 2. Speed-dependent cutoff, then smooth the value itself.
    const cutoff = this.params.minCutoff + this.params.beta * Math.abs(speed);
    const smoothed = this.prevValue + alpha(cutoff, dt) * (value - this.prevValue);

    this.prevValue = smoothed;
    this.prevSpeed = speed;
    this.prevTimeMs = timeMs;
    return smoothed;
  }

  reset(): void {
    this.prevValue = null;
    this.prevSpeed = 0;
  }
}

/** Two independent One Euro filters, one per axis. */
export class PointFilter {
  private readonly fx: OneEuroFilter;
  private readonly fy: OneEuroFilter;

  constructor(params: OneEuroParams) {
    this.fx = new OneEuroFilter(params);
    this.fy = new OneEuroFilter(params);
  }

  filter(p: Point, timeMs: number): Point {
    return { x: this.fx.filter(p.x, timeMs), y: this.fy.filter(p.y, timeMs) };
  }

  reset(): void {
    this.fx.reset();
    this.fy.reset();
  }
}
