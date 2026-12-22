export type DifficultyId = 'easy' | 'normal' | 'hard';

export interface DifficultyProfile {
  id: DifficultyId;
  name: string;
  description: string;
  cornerFactor: number;
  brakeFactor: number;
  throttle: number;
  /** Chance of a small mistake at each corner. */
  errorRate: number;
  errorSize: number;
  /** How early the AI pulls out to pass (metres). */
  overtakeRange: number;
  /** Subtle pace adjustment based on the gap to the player (fraction). */
  rubberBand: number;
  useNitro: boolean;
  rewardMultiplier: number;
}

export const DIFFICULTIES: Record<DifficultyId, DifficultyProfile> = {
  easy: {
    id: 'easy', name: 'Easy', description: 'Relaxed pace, early braking, fewer overtakes.',
    cornerFactor: 0.7, brakeFactor: 0.5, throttle: 0.82, errorRate: 0.22, errorSize: 1.6,
    overtakeRange: 12, rubberBand: 0.04, useNitro: false, rewardMultiplier: 0.8,
  },
  normal: {
    id: 'normal', name: 'Normal', description: 'Balanced pace with the occasional mistake.',
    cornerFactor: 0.8, brakeFactor: 0.62, throttle: 0.93, errorRate: 0.1, errorSize: 1.1,
    overtakeRange: 17, rubberBand: 0.03, useNitro: true, rewardMultiplier: 1,
  },
  hard: {
    id: 'hard', name: 'Hard', description: 'Later braking, tighter lines, confident passing.',
    cornerFactor: 0.91, brakeFactor: 0.74, throttle: 1, errorRate: 0.03, errorSize: 0.8,
    overtakeRange: 22, rubberBand: 0.015, useNitro: true, rewardMultiplier: 1.35,
  },
};

export const DIFFICULTY_IDS: readonly DifficultyId[] = ['easy', 'normal', 'hard'];
