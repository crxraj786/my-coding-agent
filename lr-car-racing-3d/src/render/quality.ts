import type { Quality } from '../save/schema';

export type Tier = 'low' | 'medium' | 'high';

export interface QualityProfile {
  tier: Tier;
  maxPixelRatio: number;
  shadows: boolean;
  bloom: boolean;
  clearcoat: boolean;
  /** Fraction of optional scenery that is spawned. */
  density: number;
  particles: number;
  drawDistance: number;
}

export const PROFILES: Record<Tier, QualityProfile> = {
  low: { tier: 'low', maxPixelRatio: 1, shadows: false, bloom: false, clearcoat: false, density: 0.5, particles: 220, drawDistance: 520 },
  medium: { tier: 'medium', maxPixelRatio: 1.5, shadows: true, bloom: false, clearcoat: false, density: 0.8, particles: 450, drawDistance: 750 },
  high: { tier: 'high', maxPixelRatio: 2, shadows: true, bloom: true, clearcoat: true, density: 1, particles: 700, drawDistance: 1100 },
};

/** Picks a safe default from what the device reports about itself. */
export function detectTier(): Tier {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = nav.hardwareConcurrency ?? 4;
  const memory = nav.deviceMemory ?? 4;
  const mobile = /Android|iPhone|iPad|Mobile/i.test(nav.userAgent) || nav.maxTouchPoints > 1;
  if (memory <= 3 || cores <= 4) return mobile ? 'low' : 'medium';
  return mobile ? 'medium' : 'high';
}

export function resolveQuality(setting: Quality): QualityProfile {
  return PROFILES[setting === 'auto' ? detectTier() : setting];
}
