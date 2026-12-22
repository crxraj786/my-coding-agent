import { describe, expect, it } from 'vitest';
import { CAREER_EVENTS, CHAPTERS } from '../src/config/career';
import { getTrack } from '../src/config/tracks';
import { UPGRADE_IDS, emptyUpgrades, upgradeCost } from '../src/config/upgrades';
import { getVehicle, type VehicleId } from '../src/config/vehicles';
import { computeReward, starsFor } from '../src/race/rewards';
import { buildRacers, careerConfig } from '../src/race/setup';
import { RaceSim, SIM_DT } from '../src/race/simulation';
import { computeTimeTargets } from '../src/race/targets';
import { defaultSave, newCarSave } from '../src/save/schema';
import { Track } from '../src/track/track';
import { neutralInput } from '../src/vehicle/physics';

/** Car and upgrade level a player would plausibly run at each event. */
const GARAGE: Record<string, [VehicleId, number]> = {
  r1: ['ember', 0], r2: ['ember', 0], r3: ['ember', 0],
  c1: ['ember', 1], c2: ['ember', 1], c3: ['shrike', 1],
  d1: ['shrike', 1], d2: ['shrike', 1], d3: ['shrike', 1],
  a1: ['sidewinder', 1], a2: ['sidewinder', 1], a3: ['sidewinder', 2],
};

/** Coins needed to move from what is already owned to the requested setup. */
function shoppingCost(owned: Map<VehicleId, number>, car: VehicleId, level: number): number {
  const config = getVehicle(car);
  let cost = owned.has(car) ? 0 : config.price;
  for (let l = owned.get(car) ?? 0; l < level; l++) cost += upgradeCost(config, l)! * UPGRADE_IDS.length;
  owned.set(car, Math.max(level, owned.get(car) ?? 0));
  return cost;
}

function runEvent(id: string, car: VehicleId, level: number) {
  const event = CAREER_EVENTS.find((e) => e.id === id)!;
  const save = defaultSave();
  save.cars[car] = newCarSave(car);
  const upgrades = emptyUpgrades();
  for (const u of UPGRADE_IDS) upgrades[u] = level;
  save.cars[car]!.upgrades = upgrades;
  save.selectedCar = car;
  const config = careerConfig(event);
  const track = new Track(getTrack(config.trackId));
  const sim = new RaceSim({
    track, mode: config.mode, laps: config.laps, difficulty: config.difficulty,
    racers: buildRacers(save, config), seed: 7, raceId: id,
  });
  sim.autopilot = true;
  const input = neutralInput();
  for (let t = 0; t < 600 && sim.director.phase !== 'complete'; t += SIM_DT) sim.step(input);
  const result = sim.result();
  const targets = config.mode === 'timetrial' ? computeTimeTargets(track, event.rivalCar, event.laps) : undefined;
  const stars = starsFor(result, targets);
  const reward = computeReward(result, { purse: event.purse, targets, firstCompletion: true, newBestLap: true });
  return { result, stars, reward };
}

describe('career balance', () => {
  it('every event can be won by a strong driver in a car their winnings can pay for', () => {
    const owned = new Map<VehicleId, number>([['ember', 0]]);
    let wallet = 0;
    let totalStars = 0;
    const rows = CAREER_EVENTS.map((event) => {
      const [car, level] = GARAGE[event.id]!;
      wallet -= shoppingCost(owned, car, level);
      const before = { wallet, stars: totalStars };
      const { result, stars, reward } = runEvent(event.id, car, level);
      wallet += reward.total;
      totalStars += stars;
      return { id: event.id, car: `${car}+${level}`, pos: `${result.player.position}/${result.entries.length}`, stars, coins: reward.total, before };
    });
    console.table(rows.map(({ before, ...row }) => ({ ...row, walletAfterShopping: before.wallet })));
    for (const row of rows) {
      const [car] = GARAGE[row.id]!;
      expect(row.stars, row.id).toBeGreaterThanOrEqual(2);
      expect(row.before.wallet, `${row.id}: cannot afford ${row.car}`).toBeGreaterThanOrEqual(0);
      expect(row.before.stars, `${row.id}: ${car} still locked`).toBeGreaterThanOrEqual(getVehicle(car).unlockStars);
      const chapter = CHAPTERS.find((c) => c.events.some((e) => e.id === row.id))!;
      expect(row.before.stars, `${row.id}: chapter locked`).toBeGreaterThanOrEqual(chapter.requiredStars);
    }
  }, 120_000);
});
