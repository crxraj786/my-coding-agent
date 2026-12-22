import { describe, expect, it } from 'vitest';
import { CAREER_EVENTS, CHAPTERS, MAX_STARS } from '../src/config/career';
import type { DifficultyId } from '../src/config/difficulty';
import { TRACKS, getTrack } from '../src/config/tracks';
import { VEHICLES, getVehicle, type VehicleId } from '../src/config/vehicles';
import { LapTracker } from '../src/race/lapTracker';
import { computeReward, starsFor } from '../src/race/rewards';
import { RaceSim, SIM_DT, type RaceOptions, type RaceResult, type SimEvent } from '../src/race/simulation';
import { computeTimeTargets } from '../src/race/targets';
import { Track } from '../src/track/track';
import { neutralInput } from '../src/vehicle/physics';
import { buildSpec } from '../src/vehicle/spec';

const tracks = new Map(TRACKS.map((t) => [t.id, new Track(t)]));

function makeSim(overrides: Partial<RaceOptions> & { cars?: number; carId?: VehicleId } = {}): RaceSim {
  const { cars = 6, carId = 'ember', ...options } = overrides;
  return new RaceSim({
    track: tracks.get('harbor')!,
    mode: 'circuit',
    laps: 2,
    difficulty: 'normal',
    seed: 3,
    racers: Array.from({ length: cars }, (_, i) => ({
      name: i === 0 ? 'You' : `Rival ${i}`, isPlayer: i === 0, carId, spec: buildSpec(carId), paint: 'crimson', decal: 'none',
    })),
    ...options,
  });
}

function run(sim: RaceSim, seconds: number, input = neutralInput(), events: SimEvent[] = []): SimEvent[] {
  for (let i = 0; i < seconds / SIM_DT && sim.director.phase !== 'complete'; i++) events.push(...sim.step(input));
  return events;
}

describe('countdown', () => {
  it('locks the controls until GO and announces 3, 2, 1, GO once each', () => {
    const sim = makeSim();
    const start = sim.vehicles.map((v) => [v.x, v.z]);
    const events = run(sim, 3.3, { ...neutralInput(), throttle: 1, nitro: true, steer: 1 });
    sim.vehicles.forEach((v, i) => expect([v.x, v.z]).toEqual(start[i]));
    expect(events.map((e) => (e.type === 'count' ? e.value : e.type))).toEqual([3, 2, 1]);
    const after = run(sim, 1, { ...neutralInput(), throttle: 1 });
    expect(after.filter((e) => e.type === 'go')).toHaveLength(1);
    expect(sim.player.speed).toBeGreaterThan(1);
    expect(sim.director.time).toBeGreaterThan(0.5);
  });

  it('ignores reset requests during the countdown', () => {
    const sim = makeSim();
    const events: SimEvent[] = [];
    expect(sim.reset(0, events)).toBe(false);
    expect(events).toHaveLength(0);
  });
});

describe('full races', () => {
  const difficulties: DifficultyId[] = ['easy', 'normal', 'hard'];
  it.each(TRACKS.flatMap((t) => difficulties.map((d) => [t.id, d] as const)))(
    '%s on %s: every car completes the laps and results are ordered',
    (trackId, difficulty) => {
      const sim = makeSim({ track: tracks.get(trackId)!, difficulty });
      sim.autopilot = true;
      const events = run(sim, 400);
      expect(sim.director.phase).toBe('complete');
      expect(events.filter((e) => e.type === 'complete')).toHaveLength(1);
      expect(events.filter((e) => e.type === 'reset')).toHaveLength(0);
      const result = sim.result();
      expect(result.entries).toHaveLength(6);
      expect(result.player.time).not.toBeNull();
      expect(result.player.estimated).toBe(false);
      expect(result.lapTimes).toHaveLength(2);
      expect(result.lapTimes[0]! + result.lapTimes[1]!).toBeCloseTo(result.player.time!, 5);
      const times = result.entries.map((e) => e.time!);
      expect([...times].sort((a, b) => a - b)).toEqual(times);
      expect(result.entries.map((e) => e.position)).toEqual([1, 2, 3, 4, 5, 6]);
      for (const v of sim.vehicles) expect(Number.isFinite(v.x + v.z + v.yaw + v.u)).toBe(true);
      // Races stay within the 2-4 minute target (here two laps, so at least 1 minute).
      expect(result.player.time!).toBeGreaterThan(55);
      expect(result.player.time!).toBeLessThan(240);
    },
    60_000,
  );

  it.each(VEHICLES.map((v) => v.id))('AI can race the %s cleanly', (carId) => {
    for (const trackId of ['coast', 'frost'] as const) {
      const sim = makeSim({ track: tracks.get(trackId)!, carId, difficulty: 'hard' });
      sim.autopilot = true;
      let off = 0;
      let total = 0;
      for (let step = 0; sim.director.phase !== 'complete' && step < 400 / SIM_DT; step++) {
        sim.step(neutralInput());
        if (sim.director.phase !== 'racing' || step % 12 !== 0) continue;
        for (const v of sim.vehicles) {
          total++;
          if (Math.abs(v.d) > sim.track.halfWidth + 0.8) off++;
        }
      }
      expect(sim.director.phase).toBe('complete');
      expect(off / total).toBeLessThan(0.05);
    }
  }, 60_000);

  it('runs a solo time trial and a free drive', () => {
    const trial = makeSim({ mode: 'timetrial', cars: 1, laps: 1 });
    trial.autopilot = true;
    run(trial, 200);
    expect(trial.director.phase).toBe('complete');
    expect(trial.result().lapTimes).toHaveLength(1);

    const free = makeSim({ mode: 'free', cars: 1, laps: 1 });
    free.autopilot = true;
    const events = run(free, 130);
    expect(free.director.phase).toBe('racing');
    expect(events.filter((e) => e.type === 'lap').length).toBeGreaterThanOrEqual(2);
    expect(events.some((e) => e.type === 'finish')).toBe(false);
  });

  it('keeps simulating safely under random player input', () => {
    const sim = makeSim();
    let seed = 11;
    const random = () => (seed = (seed * 48271) % 0x7fffffff) / 0x7fffffff;
    const input = neutralInput();
    for (let i = 0; i < 90 / SIM_DT; i++) {
      if (i % 60 === 0) {
        input.throttle = random() > 0.3 ? 1 : 0;
        input.brake = random() > 0.8 ? 1 : 0;
        input.steer = random() * 2 - 1;
        input.handbrake = random() > 0.85;
        input.nitro = random() > 0.7;
      }
      if (i % 700 === 699) sim.reset(0, []);
      sim.step(input);
    }
    for (const v of sim.vehicles) {
      expect(Number.isFinite(v.x + v.z + v.yaw + v.u + v.s + v.d)).toBe(true);
      const p = sim.track.project(v.x, v.z, v.trackIndex);
      expect(p.d).toBeLessThanOrEqual(p.wallRight + 0.5);
      expect(p.d).toBeGreaterThanOrEqual(-p.wallLeft - 0.5);
    }
  });
});

describe('reset', () => {
  it('returns the car to the road, without counting the jump, and has a cooldown', () => {
    const sim = makeSim();
    sim.autopilot = true;
    run(sim, 12);
    sim.autopilot = false;
    const progress = sim.director.racers[0]!.tracker.total;
    const events: SimEvent[] = [];
    expect(sim.reset(0, events)).toBe(true);
    expect(sim.player.speed).toBe(0);
    expect(Math.abs(sim.player.d)).toBeLessThanOrEqual(3.5);
    expect(Math.abs(sim.director.racers[0]!.tracker.total - progress)).toBeLessThan(3);
    expect(sim.isGhost(0)).toBe(true);
    expect(sim.reset(0, events)).toBe(false);
    run(sim, 3);
    expect(sim.isGhost(0)).toBe(false);
    expect(sim.reset(0, events)).toBe(true);
  });
});

describe('lap rules', () => {
  const track = tracks.get('harbor')!;
  const L = track.length;
  const drive = (tracker: LapTracker, from: number, to: number, clock: { t: number }, step = 5) => {
    const direction = Math.sign(to - from);
    let laps = 0;
    for (let p = from; direction * (to - p) >= 0; p += direction * step) {
      clock.t += 0.1;
      if (tracker.update(((p % L) + L) % L, clock.t, 0.1, direction * 50, direction)) laps++;
    }
    return laps;
  };

  it('counts a lap only after every checkpoint, in order', () => {
    const tracker = new LapTracker(track, L - 10);
    const clock = { t: 0 };
    expect(drive(tracker, L - 10, 2 * L + 5, clock)).toBe(1);
    expect(tracker.laps).toBe(1);
    expect(tracker.lapTimes).toHaveLength(1);
  });

  it('does not count a shortcut across the circuit', () => {
    const tracker = new LapTracker(track, L - 10);
    const clock = { t: 0 };
    drive(tracker, L - 10, L + 200, clock);
    // Jump most of the way round, then cross the line.
    expect(drive(tracker, 2 * L - 100, 2 * L + 20, clock)).toBe(0);
    expect(tracker.laps).toBe(0);
  });

  it('cannot farm laps by reversing over the finish line', () => {
    const tracker = new LapTracker(track, L - 10);
    const clock = { t: 0 };
    for (let i = 0; i < 10; i++) {
      expect(drive(tracker, L - 10, L + 20, clock)).toBe(0);
      expect(drive(tracker, L + 20, L - 10, clock)).toBe(0);
    }
    expect(tracker.laps).toBe(0);
  });

  it('flags wrong-way driving and clears it again', () => {
    const tracker = new LapTracker(track, 200);
    for (let i = 0; i < 100; i++) tracker.update(200 - i * 0.3, i / 60, 1 / 60, -18, -1);
    expect(tracker.wrongWayTime).toBeGreaterThan(1.2);
    for (let i = 0; i < 60; i++) tracker.update(170 + i * 0.3, 2 + i / 60, 1 / 60, 18, 1);
    expect(tracker.wrongWayTime).toBe(0);
  });
});

function fakeResult(position: number, time: number | null, mode: RaceResult['mode'] = 'circuit'): RaceResult {
  const player = { index: 0, name: 'You', isPlayer: true, position, time, estimated: false, bestLap: 40, laps: 2 };
  const entries = Array.from({ length: mode === 'circuit' ? 6 : 1 }, (_, i) =>
    i === 0 ? player : { ...player, index: i, isPlayer: false, position: i + 1 });
  return {
    raceId: 'x', trackId: 'harbor', mode, laps: 2, difficulty: 'normal', entries, player,
    lapTimes: [], driftScore: 0, wallHits: 1, topSpeedKmh: 200,
  };
}

describe('rewards', () => {
  it('pays by finishing position and awards podium stars', () => {
    const results = [1, 2, 3, 6].map((p) => computeReward(fakeResult(p, 90), { purse: 1000, firstCompletion: false, newBestLap: false }));
    expect(results.map((r) => r.stars)).toEqual([3, 2, 1, 0]);
    expect(results[0]!.total).toBeGreaterThan(results[1]!.total);
    expect(results[1]!.total).toBeGreaterThan(results[3]!.total);
    for (const r of results) expect(Number.isInteger(r.total) && r.total > 0).toBe(true);
  });

  it('pays nothing for an unfinished race or free drive', () => {
    const context = { purse: 1000, firstCompletion: true, newBestLap: true };
    expect(computeReward(fakeResult(1, null), context).total).toBe(0);
    expect(computeReward(fakeResult(1, 80, 'free'), context).total).toBe(0);
  });

  it('gives time-trial medals against targets', () => {
    const targets = computeTimeTargets(tracks.get('harbor')!, 'ember', 2);
    expect(targets.gold).toBeLessThan(targets.silver);
    expect(targets.silver).toBeLessThan(targets.bronze);
    expect(starsFor(fakeResult(1, targets.gold, 'timetrial'), targets)).toBe(3);
    expect(starsFor(fakeResult(1, targets.silver, 'timetrial'), targets)).toBe(2);
    expect(starsFor(fakeResult(1, targets.bronze, 'timetrial'), targets)).toBe(1);
    expect(starsFor(fakeResult(1, targets.bronze + 1, 'timetrial'), targets)).toBe(0);
  });
});

describe('career ladder', () => {
  it('uses valid content and unique event ids', () => {
    expect(new Set(CAREER_EVENTS.map((e) => e.id)).size).toBe(CAREER_EVENTS.length);
    for (const event of CAREER_EVENTS) {
      expect(getTrack(event.trackId).id).toBe(event.trackId);
      expect(getVehicle(event.rivalCar).id).toBe(event.rivalCar);
      expect(event.laps).toBeGreaterThan(0);
      expect(event.mode === 'timetrial').toBe(event.opponents === 0);
    }
  });

  it('every chapter and car gate is reachable from earlier chapters', () => {
    let available = 0;
    for (const chapter of CHAPTERS) {
      expect(chapter.requiredStars).toBeLessThanOrEqual(available);
      // Two stars per event is enough to progress: perfection is never required.
      expect(chapter.requiredStars).toBeLessThanOrEqual(Math.ceil((available * 2) / 3));
      available += chapter.events.length * 3;
    }
    expect(MAX_STARS).toBe(available);
    for (const car of VEHICLES) expect(car.unlockStars).toBeLessThanOrEqual(Math.floor(MAX_STARS * 0.75));
  });
});
