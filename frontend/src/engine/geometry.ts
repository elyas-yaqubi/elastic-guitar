// Small, pure geometry helpers shared by the engine. All coordinates are canvas
// CSS pixels unless a name says "normalized".

export interface Point {
  x: number;
  y: number;
}

export function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/**
 * Where the video is drawn on the canvas. We use "object-fit: cover": scale the
 * video until it fills the canvas, centre it, and crop whatever overflows.
 */
export interface VideoRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function coverRect(
  videoWidth: number,
  videoHeight: number,
  canvasWidth: number,
  canvasHeight: number,
): VideoRect {
  const scale = Math.max(canvasWidth / videoWidth, canvasHeight / videoHeight);
  const width = videoWidth * scale;
  const height = videoHeight * scale;
  return { x: (canvasWidth - width) / 2, y: (canvasHeight - height) / 2, width, height };
}

/**
 * Converts a MediaPipe landmark (normalized 0..1 in the *unmirrored* video) to a
 * canvas pixel. x is flipped (`1 - x`) because we draw the video mirrored, like
 * a selfie camera, so moving your right hand right moves the dot right.
 */
export function landmarkToCanvas(nx: number, ny: number, rect: VideoRect): Point {
  return { x: rect.x + (1 - nx) * rect.width, y: rect.y + ny * rect.height };
}
