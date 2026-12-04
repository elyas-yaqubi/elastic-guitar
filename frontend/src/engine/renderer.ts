// Canvas 2D drawing. Stateless apart from the context: the engine passes in
// everything to draw each frame. Coordinates are canvas CSS pixels (the
// context is pre-scaled by devicePixelRatio in Engine.resize).

import type { Point, VideoRect } from './geometry';
import type { TrackedHand } from './hands';
import { HAND_CONNECTIONS } from './handTracker';

export interface DebugInfo {
  loopFps: number;
  detectFps: number;
  delegate: string;
  resolution: string;
}

export interface FrameState {
  width: number;
  height: number;
  video: HTMLVideoElement | null;
  videoRect: VideoRect | null;
  hands: TrackedHand[];
  debug: DebugInfo | null;
}

const HAND_COLORS: Record<string, string> = { Left: '#4dd8ff', Right: '#ff5fd2' };
const handColor = (id: string) => HAND_COLORS[id.split('-')[0] ?? ''] ?? '#ffd84d';

export class Renderer {
  constructor(private readonly ctx: CanvasRenderingContext2D) {}

  draw(s: FrameState): void {
    const { ctx } = this;
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, s.width, s.height);

    if (s.video && s.videoRect) this.drawMirroredVideo(s.video, s.videoRect, s.width, s.height);

    for (const hand of s.hands) {
      if (s.debug) this.drawSkeleton(hand);
      this.drawFingertips(hand);
    }

    if (s.debug) this.drawDebug(s.debug, s.hands);
  }

  /**
   * Flip the context horizontally so the video looks like a mirror. Because the
   * cover rect is centred, a pixel at normalized x lands at rect.x + (1 - x) *
   * rect.width on screen, which matches landmarkToCanvas().
   */
  private drawMirroredVideo(
    video: HTMLVideoElement,
    r: VideoRect,
    canvasWidth: number,
    canvasHeight: number,
  ): void {
    const { ctx } = this;
    ctx.save();
    ctx.translate(canvasWidth, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, r.x, r.y, r.width, r.height);
    ctx.restore();
    // Dim the video slightly so strings and labels stand out.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  }

  private drawFingertips(hand: TrackedHand): void {
    const color = handColor(hand.id);
    this.dot(hand.thumbTip, 7, color);
    this.dot(hand.indexTip, 9, color);
  }

  private drawSkeleton(hand: TrackedHand): void {
    const { ctx } = this;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const { start, end } of HAND_CONNECTIONS) {
      const a = hand.points[start];
      const b = hand.points[end];
      if (!a || !b) continue;
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    ctx.stroke();
    for (const p of hand.points) this.dot(p, 3, '#fff');
  }

  private drawDebug(info: DebugInfo, hands: TrackedHand[]): void {
    const { ctx } = this;
    const lines = [
      `loop ${info.loopFps.toFixed(0)} fps · detect ${info.detectFps.toFixed(0)} fps`,
      `${info.delegate} · ${info.resolution}`,
      `hands: ${hands.map((h) => h.id).join(', ') || 'none'}`,
    ];
    ctx.font = '13px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillRect(8, 8, 270, lines.length * 18 + 10);
    ctx.fillStyle = '#7CFC00';
    lines.forEach((line, i) => ctx.fillText(line, 16, 28 + i * 18));
  }

  private dot(p: Point, radius: number, color: string): void {
    const { ctx } = this;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
}
