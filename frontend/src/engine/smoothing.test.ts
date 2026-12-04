import { describe, expect, it } from 'vitest';
import { OneEuroFilter, PointFilter } from './smoothing';

const params = { minCutoff: 1.0, beta: 0.02, dCutoff: 1.0 };
const FRAME_MS = 1000 / 30;

/** Deterministic pseudo-random jitter in [-1, 1] so tests never flake. */
function jitter(i: number): number {
  const s = Math.sin(i * 12.9898) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

describe('OneEuroFilter', () => {
  it('returns the first sample unchanged', () => {
    const f = new OneEuroFilter(params);
    expect(f.filter(42, 0)).toBe(42);
  });

  it('leaves a constant signal constant', () => {
    const f = new OneEuroFilter(params);
    for (let i = 0; i < 60; i++) expect(f.filter(100, i * FRAME_MS)).toBeCloseTo(100);
  });

  it('reduces jitter on a stationary signal (RMS error)', () => {
    const f = new OneEuroFilter(params);
    let rawSq = 0;
    let smoothSq = 0;
    f.filter(500, 0);
    for (let i = 1; i < 300; i++) {
      const raw = 500 + 4 * jitter(i); // ±4 px of noise around x = 500
      const out = f.filter(raw, i * FRAME_MS);
      if (i > 30) {
        rawSq += (raw - 500) ** 2;
        smoothSq += (out - 500) ** 2;
      }
    }
    // With the default params the RMS error drops by ~60%.
    expect(Math.sqrt(smoothSq)).toBeLessThan(Math.sqrt(rawSq) / 2);
  });

  it('lags less on fast motion when beta is higher', () => {
    const slow = new OneEuroFilter({ ...params, beta: 0 });
    const fast = new OneEuroFilter({ ...params, beta: 0.05 });
    let outSlow = 0;
    let outFast = 0;
    // Hand sweeping at 1500 px/s for half a second.
    for (let i = 0; i <= 15; i++) {
      const x = 1500 * ((i * FRAME_MS) / 1000);
      outSlow = slow.filter(x, i * FRAME_MS);
      outFast = fast.filter(x, i * FRAME_MS);
    }
    const target = 1500 * ((15 * FRAME_MS) / 1000);
    expect(target - outFast).toBeLessThan(target - outSlow);
  });

  it('ignores a repeated timestamp and starts fresh after reset', () => {
    const f = new OneEuroFilter(params);
    f.filter(10, 0);
    f.filter(20, FRAME_MS);
    const held = f.filter(999, FRAME_MS); // same time -> no update
    expect(held).toBeLessThan(20);
    f.reset();
    expect(f.filter(999, 2 * FRAME_MS)).toBe(999);
  });
});

describe('PointFilter', () => {
  it('filters x and y independently', () => {
    const f = new PointFilter(params);
    expect(f.filter({ x: 1, y: 2 }, 0)).toEqual({ x: 1, y: 2 });
    const p = f.filter({ x: 1, y: 50 }, FRAME_MS);
    expect(p.x).toBeCloseTo(1);
    expect(p.y).toBeGreaterThan(2);
    expect(p.y).toBeLessThan(50);
  });
});
