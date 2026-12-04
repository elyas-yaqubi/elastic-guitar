import { describe, expect, it } from 'vitest';
import { coverRect, dist, landmarkToCanvas, midpoint } from './geometry';

describe('geometry', () => {
  it('computes distance and midpoint', () => {
    expect(dist({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
    expect(midpoint({ x: 0, y: 0 }, { x: 4, y: 2 })).toEqual({ x: 2, y: 1 });
  });

  it('cover-fits a 4:3 video into a 16:9 canvas by cropping top and bottom', () => {
    const r = coverRect(640, 480, 1600, 900);
    expect(r.width).toBe(1600);
    expect(r.height).toBe(1200);
    expect(r.x).toBe(0);
    expect(r.y).toBe(-150);
  });

  it('mirrors x when mapping landmarks to the canvas', () => {
    const r = { x: 0, y: 0, width: 1000, height: 500 };
    // A landmark on the left of the raw video appears on the right of the mirror.
    expect(landmarkToCanvas(0.1, 0.5, r)).toEqual({ x: 900, y: 250 });
    expect(landmarkToCanvas(0.5, 0, r)).toEqual({ x: 500, y: 0 });
  });
});
