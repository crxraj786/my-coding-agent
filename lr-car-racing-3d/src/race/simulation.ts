import { DIFFICULTIES, type DifficultyId } from '../config/difficulty';
import type { TrackId } from '../config/tracks';
import type { VehicleId } from '../config/vehicles';
import { clamp, createRng } from '../core/math';
import { computeRacingLine, computeSpeedProfile } from '../track/racingLine';
import type { Track } from '../track/track';
import { Vehicle, type Assists, type DriverInput, type VehicleEvent } from '../vehicle/physics';
import type { VehicleSpec } from '../vehicle/spec';
import { AIDriver } from './ai';
import { resolveCarCollisions, type CrashEvent } from './collisions';
import { RaceDirector, type DirectorEvent, type RaceMode, type RacerSample, type ResultEntry } from './director';

export const SIM_DT = 1 / 120;
const RESET_COOLDOWN = 2.5;
const GHOST_TIME = 2;

export interface RacerSetup {
  name: string;
  isPlayer: boolean;
  carId: VehicleId;
  spec: VehicleSpec;
  paint: string;
  decal: string;
  wheel?: string;
  spoiler?: string;
  assists?: Assists;
}

export interface RaceOptions {
  track: Track;
  mode: RaceMode;
  laps: number;
  difficulty: DifficultyId;
  racers: RacerSetup[];
  seed?: number;
  raceId?: string;
}

export type SimEvent =
  | DirectorEvent
  | CrashEvent
  | (VehicleEvent & { racer: number })
  | { type: 'reset'; racer: number }
  | { type: 'drift'; points: number };

export interface RaceResult {
  raceId: string;
  trackId: TrackId;
  mode: RaceMode;
  laps: number;
  difficulty: DifficultyId;
  entries: ResultEntry[];
  player: ResultEntry;
  lapTimes: number[];
  driftScore: number;
  wallHits: number;
  topSpeedKmh: number;
}

/** One complete race, independent of rendering so it can be simulated headlessly. */
export class RaceSim {
  readonly track: Track;
  readonly vehicles: Vehicle[] = [];
  readonly setups: RacerSetup[];
  readonly director: RaceDirector;
  readonly playerIndex: number;
  readonly raceId: string;
  readonly difficulty: DifficultyId;
  /** Lets the AI drive the player's car (used by automated tests). */
  autopilot = false;
  driftScore = 0;
  driftRun = 0;
  wallHits = 0;
  topSpeed = 0;
  private driftIdle = 0;
  private readonly ai: AIDriver[] = [];
  private readonly ghost: number[];
  private resetCooldown = 0;

  constructor(options: RaceOptions) {
    const { track, mode, laps, racers } = options;
    this.track = track;
    this.setups = racers;
    this.difficulty = options.difficulty;
    this.raceId = options.raceId ?? `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
    this.playerIndex = Math.max(0, racers.findIndex((r) => r.isPlayer));
    const rng = createRng(options.seed ?? 1);
    const line = computeRacingLine(track);

    // AI cars take the front grid slots; the player starts from the back.
    let aiSlot = 0;
    const aiCount = racers.filter((r) => !r.isPlayer).length;
    const directorRacers = racers.map((setup, i) => {
      const slot = setup.isPlayer ? aiCount : aiSlot++;
      const grid = track.gridSlot(slot);
      const vehicle = new Vehicle(setup.spec, setup.assists ?? { steering: false, stability: true });
      vehicle.place(track, grid.s, grid.d);
      this.vehicles.push(vehicle);
      const profileDifficulty = DIFFICULTIES[setup.isPlayer ? 'hard' : options.difficulty];
      const profile = computeSpeedProfile(track, line, setup.spec, profileDifficulty.cornerFactor, profileDifficulty.brakeFactor);
      const bias = setup.isPlayer ? 0 : ((i % 3) - 1) * 0.9;
      this.ai.push(new AIDriver(track, line, profile, profileDifficulty, createRng(Math.floor(rng() * 1e9)), bias));
      return RaceDirector.createRacer(i, setup.name, setup.isPlayer, track, grid.s);
    });
    this.director = new RaceDirector(mode, laps, directorRacers, track);
    this.ghost = racers.map(() => 0);
  }

  get player(): Vehicle {
    return this.vehicles[this.playerIndex]!;
  }

  isGhost(i: number): boolean {
    return this.ghost[i]! > 0;
  }

  /** Puts a car back on the centre line at its current position along the lap. */
  reset(i: number, events: SimEvent[]): boolean {
    if (i === this.playerIndex && this.resetCooldown > 0) return false;
    if (this.director.phase === 'countdown') return false;
    const vehicle = this.vehicles[i]!;
    const s = vehicle.s;
    vehicle.place(this.track, s, clamp(vehicle.d, -3, 3));
    this.director.racers[i]!.tracker.relocate(vehicle.s);
    this.ghost[i] = GHOST_TIME;
    if (i === this.playerIndex) {
      this.resetCooldown = RESET_COOLDOWN;
      this.driftRun = 0;
    }
    events.push({ type: 'reset', racer: i });
    return true;
  }

  /** Advances exactly one fixed physics step. */
  step(playerInput: DriverInput): SimEvent[] {
    const events: SimEvent[] = [];
    const dt = SIM_DT;
    if (!this.director.tickCountdown(dt, events as DirectorEvent[])) {
      for (const v of this.vehicles) v.savePrevious();
      return events;
    }
    this.resetCooldown = Math.max(0, this.resetCooldown - dt);

    const vehicleEvents: VehicleEvent[] = [];
    const playerProgress = this.director.racers[this.playerIndex]!.tracker.total;
    for (let i = 0; i < this.vehicles.length; i++) {
      const vehicle = this.vehicles[i]!;
      const racer = this.director.racers[i]!;
      const isPlayer = i === this.playerIndex;
      let input = playerInput;
      if (!isPlayer || this.autopilot || racer.finished) {
        const command = this.ai[i]!.update(vehicle, {
          others: this.vehicles, ownProgress: racer.tracker.total,
          playerProgress: isPlayer || this.director.mode !== 'circuit' ? null : playerProgress, dt,
        });
        input = command.input;
        if (racer.finished) {
          input.nitro = false;
          if (vehicle.u > 28) input.throttle = 0;
          input.throttle = Math.min(input.throttle, 0.4);
        }
        if (command.requestReset) this.reset(i, events);
      }
      vehicle.step(input, this.track, dt, vehicleEvents);
      for (const e of vehicleEvents) events.push({ ...e, racer: i });
      vehicleEvents.length = 0;
    }

    const crashes: CrashEvent[] = [];
    const ghostFlags = this.ghost.map((g) => g > 0);
    for (const i of resolveCarCollisions(this.vehicles, ghostFlags, crashes)) {
      this.vehicles[i]!.constrainToTrack(this.track, vehicleEvents);
    }
    vehicleEvents.length = 0;
    events.push(...crashes);
    for (let i = 0; i < this.ghost.length; i++) this.ghost[i] = Math.max(0, this.ghost[i]! - dt);

    const samples: RacerSample[] = this.vehicles.map((v) => {
      const idx = v.trackIndex;
      const tx = this.track.tx[idx]!;
      const tz = this.track.tz[idx]!;
      return { s: v.s, speedAlong: v.vx * tx + v.vz * tz, facing: Math.sin(v.yaw) * tx + Math.cos(v.yaw) * tz };
    });
    const playerFinished = this.director.racers[this.playerIndex]!.finished;
    this.director.tick(dt, samples, events as DirectorEvent[]);
    if (!playerFinished) this.scorePlayer(dt, samples[this.playerIndex]!, events);
    return events;
  }

  private scorePlayer(dt: number, sample: RacerSample, events: SimEvent[]): void {
    const car = this.player;
    this.topSpeed = Math.max(this.topSpeed, car.speed);
    const hit = events.some(
      (e) => (e.type === 'wall' && e.racer === this.playerIndex) || (e.type === 'crash' && (e.a === this.playerIndex || e.b === this.playerIndex)),
    );
    if (hit) {
      this.wallHits++;
      this.driftRun = 0;
    }
    if (car.drifting && car.u > 10 && sample.speedAlong > 6 && !car.wallContact) {
      this.driftRun += Math.abs(car.slip) * car.u * dt * 12;
      this.driftIdle = 0;
    } else if (this.driftRun > 0) {
      this.driftIdle += dt;
      if (this.driftIdle > 0.45) {
        const points = Math.round(this.driftRun);
        this.driftRun = 0;
        if (points >= 10) {
          this.driftScore += points;
          events.push({ type: 'drift', points });
        }
      }
    }
  }

  result(): RaceResult {
    const entries = this.director.results();
    const player = entries.find((e) => e.isPlayer)!;
    return {
      raceId: this.raceId,
      trackId: this.track.config.id,
      mode: this.director.mode,
      laps: this.director.laps,
      difficulty: this.difficulty,
      entries,
      player,
      lapTimes: [...this.director.racers[this.playerIndex]!.tracker.lapTimes],
      driftScore: this.driftScore + Math.round(this.driftRun),
      wallHits: this.wallHits,
      topSpeedKmh: Math.round(this.topSpeed * 3.6),
    };
  }
}
