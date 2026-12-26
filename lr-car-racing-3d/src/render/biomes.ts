/**
 * Biome zones for the mixed track. The Frontier Loop is a single lap, so each
 * part of the map is assigned a biome by its bearing from the centre of the
 * bounds. Pure functions only, so terrain, colours and scenery agree.
 */
export type Biome = 'desert' | 'mountain' | 'forest' | 'plain';

interface Centre {
  cx: number;
  cz: number;
}

export function mixedBiome(centre: Centre, x: number, z: number): Biome {
  const tau = Math.PI * 2;
  const angle = ((Math.atan2(z - centre.cz, x - centre.cx) % tau) + tau) % tau;
  if (angle < Math.PI / 4 || angle >= (7 * Math.PI) / 4) return 'desert';
  if (angle < (3 * Math.PI) / 4) return 'mountain';
  if (angle < (5 * Math.PI) / 4) return 'forest';
  return 'plain';
}
