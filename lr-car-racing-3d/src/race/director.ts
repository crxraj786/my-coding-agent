import { LapTracker } from './lapTracker';
import type { Track } from '../track/track';

export type RacePhase = 'countdown' | 'racing' | 'finished' | 'complete';
export type RaceMode = 'circuit' | 'timetrial' | 'free';

export interface Racer {
  index: number;
  name: string;
  isPlayer: boolean;
  tracker: LapTracker;
  finished: boolean;
  finishTime: number | null;
  position: number;
}

export interface ResultEntry {
  index: number;
  name: string;
  isPlayer: boolean;
  position: number;
  time: number | null;
  estimated: boolean;
  bestLap: number | null;
  laps: number;
}

export type DirectorEvent =
  | { type: 'count'; value: number }
  | { type: 'go' }
  | { type: 'lap'; racer: number; lap: number; time: number; best: boolean }
  | { type: 'finish'; racer: number; position: number; time: number }
  | { type: 'complete' };

export interface RacerSample {
  s: number;
  speedAlong: number;
  facing: number;
}

const FINISH_DELAY = 2.6;
const MAX_RACE_TIME = 20 * 60;

/**
 * The single authority over race state: countdown, lap and checkpoint rules,
 * positions, finish detection and results.
 */
export class RaceDirector {
  phase: RacePhase = 'countdown';
  countdown = 3.4;
  time = 0;
  private lastCount = 4;
  private finishDelay = 0;
  private finishOrder = 0;

  constructor(
    readonly mode: RaceMode,
    readonly laps: number,
    readonly racers: Racer[],
    private readonly track: Track,
  ) {
    this.updatePositions();
  }

  static createRacer(index: number, name: string, isPlayer: boolean, track: Track, startS: number): Racer {
    return { index, name, isPlayer, tracker: new LapTracker(track, startS), finished: false, finishTime: null, position: index + 1 };
  }

  /** Advances the countdown; returns false while cars must stay locked. */
  tickCountdown(dt: number, events: DirectorEvent[]): boolean {
    if (this.phase !== 'countdown') return true;
    this.countdown -= dt;
    const value = Math.ceil(this.countdown - 1e-9);
    if (value >= 1 && value <= 3 && value < this.lastCount) {
      this.lastCount = value;
      events.push({ type: 'count', value });
    }
    if (this.countdown > 0) return false;
    this.countdown = 0;
    this.phase = 'racing';
    events.push({ type: 'go' });
    return true;
  }

  tick(dt: number, samples: ReadonlyArray<RacerSample>, events: DirectorEvent[]): void {
    if (this.phase === 'countdown' || this.phase === 'complete') return;
    this.time += dt;
    for (const racer of this.racers) {
      if (racer.finished) continue;
      const sample = samples[racer.index]!;
      const lapDone = racer.tracker.update(sample.s, this.time, dt, sample.speedAlong, sample.facing);
      if (!lapDone) continue;
      const lapTime = racer.tracker.lapTimes[racer.tracker.lapTimes.length - 1]!;
      events.push({
        type: 'lap', racer: racer.index, lap: racer.tracker.laps, time: lapTime,
        best: lapTime <= (racer.tracker.bestLap ?? Infinity),
      });
      if (this.mode !== 'free' && racer.tracker.laps >= this.laps) {
        racer.finished = true;
        racer.finishTime = racer.tracker.currentLapStart;
        this.finishOrder++;
        events.push({ type: 'finish', racer: racer.index, position: this.finishOrder, time: racer.finishTime });
      }
    }
    this.updatePositions();

    const player = this.racers.find((r) => r.isPlayer);
    if (this.phase === 'racing' && player?.finished) {
      this.phase = 'finished';
      this.finishDelay = FINISH_DELAY;
    }
    if (this.phase === 'finished') {
      this.finishDelay -= dt;
      if (this.finishDelay <= 0) this.complete(events);
    } else if (this.time > MAX_RACE_TIME && this.mode !== 'free') {
      this.complete(events);
    }
  }

  private complete(events: DirectorEvent[]): void {
    if (this.phase === 'complete') return;
    this.phase = 'complete';
    events.push({ type: 'complete' });
  }

  standings(): Racer[] {
    return [...this.racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime! - b.finishTime!;
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      return b.tracker.total - a.tracker.total;
    });
  }

  private updatePositions(): void {
    this.standings().forEach((r, i) => (r.position = i + 1));
  }

  /** Final classification. Unfinished AI cars receive a fair time estimate from their pace. */
  results(): ResultEntry[] {
    let previous = 0;
    return this.standings().map((r, i) => {
      let time = r.finishTime;
      let estimated = false;
      if (time === null && !r.isPlayer && this.mode !== 'free') {
        const remaining = Math.max(0, this.laps * this.track.length - r.tracker.total);
        const pace = Math.max(12, r.tracker.total / Math.max(this.time, 1));
        time = Math.max(this.time + remaining / pace, previous + 0.05);
        estimated = true;
      }
      previous = time ?? previous;
      return {
        index: r.index, name: r.name, isPlayer: r.isPlayer, position: i + 1,
        time, estimated, bestLap: r.tracker.bestLap, laps: r.tracker.laps,
      };
    });
  }
}
