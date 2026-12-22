/** Local-only diagnostics: recent state transitions, errors and frame timing. */
export interface LogEntry {
  at: number;
  type: string;
  detail?: string;
}

export class Diagnostics {
  private readonly entries: LogEntry[] = [];
  private readonly frames = new Float32Array(900);
  private frameCount = 0;

  log(type: string, detail?: string): void {
    this.entries.push({ at: Math.round(performance.now()), type, detail });
    if (this.entries.length > 200) this.entries.shift();
  }

  frame(milliseconds: number): void {
    this.frames[this.frameCount++ % this.frames.length] = milliseconds;
  }

  report(): { frames: number; p50: number; p95: number; heapMB: number | null; log: LogEntry[] } {
    const sample = [...this.frames.slice(0, Math.min(this.frameCount, this.frames.length))].sort((a, b) => a - b);
    const at = (q: number) => Math.round((sample[Math.floor(q * (sample.length - 1))] ?? 0) * 10) / 10;
    // Only Chromium-based views expose the JavaScript heap size.
    const heap = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize;
    const heapMB = heap === undefined ? null : Math.round(heap / 1e6);
    return { frames: sample.length, p50: at(0.5), p95: at(0.95), heapMB, log: [...this.entries] };
  }
}
