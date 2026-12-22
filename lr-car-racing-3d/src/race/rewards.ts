import { DIFFICULTIES } from '../config/difficulty';
import type { RaceResult } from './simulation';

export interface RewardLine {
  label: string;
  amount: number;
}

export interface Reward {
  lines: RewardLine[];
  total: number;
  /** Career stars earned by this result (0-3). */
  stars: number;
}

export interface TimeTargets {
  gold: number;
  silver: number;
  bronze: number;
}

export interface RewardContext {
  /** Career purse, or undefined for quick races. */
  purse?: number;
  targets?: TimeTargets;
  /** Career event not yet completed before this race. */
  firstCompletion: boolean;
  newBestLap: boolean;
}

const POSITION_SHARE = [1, 0.7, 0.52, 0.38, 0.28, 0.22, 0.18, 0.15];
const TRIAL_SHARE = [0, 0.55, 0.78, 1];

export function starsFor(result: RaceResult, targets?: TimeTargets): number {
  const player = result.player;
  if (player.time === null || result.mode === 'free') return 0;
  if (result.mode === 'timetrial') {
    if (!targets) return 0;
    if (player.time <= targets.gold) return 3;
    if (player.time <= targets.silver) return 2;
    return player.time <= targets.bronze ? 1 : 0;
  }
  if (result.entries.length < 2) return 0;
  return player.position <= 3 ? 4 - player.position : 0;
}

/** Pure reward calculation; unfinished races and Free Drive earn nothing. */
export function computeReward(result: RaceResult, context: RewardContext): Reward {
  const lines: RewardLine[] = [];
  const stars = starsFor(result, context.targets);
  const player = result.player;
  if (player.time === null || result.mode === 'free') return { lines, total: 0, stars: 0 };

  const difficulty = DIFFICULTIES[result.difficulty];
  const quickPurse = Math.round((450 * (result.laps / 3) * difficulty.rewardMultiplier + 150) / 10) * 10;
  const purse = context.purse ?? quickPurse;

  if (result.mode === 'timetrial') {
    lines.push({ label: 'Time trial completed', amount: Math.round(purse * 0.15) });
    if (stars > 0) {
      const medal = ['', 'Bronze', 'Silver', 'Gold'][stars]!;
      lines.push({ label: `${medal} medal`, amount: Math.round(purse * TRIAL_SHARE[stars]!) });
    }
    if (context.newBestLap) lines.push({ label: 'New best lap', amount: 120 });
  } else {
    const share = POSITION_SHARE[Math.min(player.position, POSITION_SHARE.length) - 1]!;
    lines.push({ label: `Race finish (P${player.position})`, amount: Math.round(purse * share) });
  }
  if (context.firstCompletion && stars > 0 && context.purse) {
    lines.push({ label: 'First-time event bonus', amount: Math.round(purse * 0.5) });
  }
  if (result.wallHits === 0) lines.push({ label: 'Clean driving', amount: Math.round(purse * 0.1) });
  const drift = Math.min(300, Math.floor(result.driftScore / 20));
  if (drift > 0) lines.push({ label: 'Drift bonus', amount: drift });

  return { lines, total: lines.reduce((sum, l) => sum + l.amount, 0), stars };
}
