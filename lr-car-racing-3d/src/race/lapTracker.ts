import { wrapDelta } from '../core/math';
import type { Track } from '../track/track';

/**
 * Lap progress for one racer. Progress is continuous ("unwrapped") distance, so
 * crossing the line backwards and forwards can never add a lap, and every
 * checkpoint must be passed in order before the finish line counts.
 */
export class LapTracker {
  /** Distance driven relative to the start line (negative on the grid). */
  total: number;
  checkpoint = 0;
  laps = 0;
  readonly lapTimes: number[] = [];
  wrongWayTime = 0;
  private lastS: number;
  private lapStart = 0;

  constructor(private readonly track: Track, startS: number) {
    this.lastS = startS;
    this.total = startS > track.length / 2 ? startS - track.length : startS;
  }

  get bestLap(): number | null {
    return this.lapTimes.length ? Math.min(...this.lapTimes) : null;
  }

  get currentLapStart(): number {
    return this.lapStart;
  }

  /** Call after a respawn so the jump back onto the road is not counted as driving. */
  relocate(s: number): void {
    this.total += wrapDelta(s - this.lastS, this.track.length);
    this.lastS = s;
    this.wrongWayTime = 0;
  }

  /**
   * @param speedAlong velocity component along the track direction
   * @param facing dot product of the car heading and the track direction
   * @returns true when a lap was completed during this step
   */
  update(s: number, time: number, dt: number, speedAlong: number, facing: number): boolean {
    const L = this.track.length;
    const ds = wrapDelta(s - this.lastS, L);
    this.lastS = s;
    const wrong = (facing < -0.3 && Math.abs(speedAlong) > 4) || speedAlong < -9;
    this.wrongWayTime = wrong ? this.wrongWayTime + dt : Math.max(0, this.wrongWayTime - dt * 3);
    // A discontinuity (more than a car could travel in one step) never counts.
    if (Math.abs(ds) > 20) return false;
    this.total += ds;

    const cps = this.track.checkpoints;
    while (this.checkpoint < cps.length && this.total >= this.laps * L + cps[this.checkpoint]!) this.checkpoint++;
    const finishGate = (this.laps + 1) * L;
    if (this.checkpoint === cps.length && this.total >= finishGate) {
      const overshoot = Math.min(dt, (this.total - finishGate) / Math.max(speedAlong, 0.5));
      const crossing = time - overshoot;
      this.lapTimes.push(crossing - this.lapStart);
      this.lapStart = crossing;
      this.laps++;
      this.checkpoint = 0;
      return true;
    }
    return false;
  }
}
