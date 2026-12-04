/** Counts events per second over a sliding half-second window. */
export class FpsMeter {
  private count = 0;
  private windowStart = 0;
  value = 0;

  tick(nowMs: number): void {
    if (this.windowStart === 0) this.windowStart = nowMs;
    this.count++;
    const elapsed = nowMs - this.windowStart;
    if (elapsed >= 500) {
      this.value = (this.count * 1000) / elapsed;
      this.count = 0;
      this.windowStart = nowMs;
    }
  }

  reset(): void {
    this.count = 0;
    this.windowStart = 0;
    this.value = 0;
  }
}
