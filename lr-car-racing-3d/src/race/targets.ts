import type { VehicleId } from '../config/vehicles';
import { computeRacingLine, computeSpeedProfile } from '../track/racingLine';
import type { Track } from '../track/track';
import { buildSpec } from '../vehicle/spec';
import type { TimeTargets } from './rewards';

/** Deterministic time-trial medal targets derived from the rival car's ideal lap. */
export function computeTimeTargets(track: Track, rivalCar: VehicleId, laps: number): TimeTargets {
  const profile = computeSpeedProfile(track, computeRacingLine(track), buildSpec(rivalCar), 0.9, 0.75);
  const base = profile.lapTime * laps + 3;
  const round = (t: number) => Math.round(t * 2) / 2;
  return { gold: round(base * 1.04), silver: round(base * 1.11), bronze: round(base * 1.22) };
}
