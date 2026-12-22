/**
 * Track definitions. Each track is a closed spline; the first point is the
 * start/finish line and the direction of travel follows point order.
 * Points are [x, height, z] in metres.
 */
export type TrackId = 'harbor' | 'coast' | 'dunes' | 'frost';
export type ThemeId = 'city' | 'coastal' | 'desert' | 'alpine';
export type RunoffSurface = 'concrete' | 'grass' | 'sand' | 'dirt';

export interface TrackConfig {
  id: TrackId;
  name: string;
  theme: ThemeId;
  environment: string;
  difficulty: 1 | 2 | 3;
  description: string;
  halfWidth: number;
  /** Distance from the road edge to the barrier. */
  runoff: number;
  runoffSurface: RunoffSurface;
  defaultLaps: number;
  points: ReadonlyArray<readonly [number, number, number]>;
  /** Lap fractions that are wet (reduced grip). */
  wetSections?: ReadonlyArray<readonly [number, number]>;
  /** Lap fractions covered by a tunnel. */
  tunnel?: readonly [number, number];
}

export const TRACKS: readonly TrackConfig[] = [
  {
    id: 'harbor', name: 'Neon Harbor', theme: 'city', environment: 'City Circuit • Dusk', difficulty: 1,
    description: 'Wide downtown streets, a lit tunnel and flowing corners. Great for learning.',
    halfWidth: 7.5, runoff: 3, runoffSurface: 'concrete', defaultLaps: 3,
    tunnel: [0.56, 0.64],
    points: [
      [0, 0, -140], [0, 0, -20], [0, 0, 110], [-12, 0, 205], [-70, 0.5, 265], [-160, 2, 280],
      [-235, 3, 255], [-272, 3, 185], [-255, 2, 120], [-200, 1, 75], [-178, 0, 15], [-205, 0, -45],
      [-280, 0, -90], [-305, 0, -165], [-280, 0, -240], [-205, 0, -285], [-110, 0, -288],
      [-40, 0, -262], [-8, 0, -215],
    ],
  },
  {
    id: 'coast', name: 'Sunset Coast', theme: 'coastal', environment: 'Coastal Track • Golden Hour', difficulty: 2,
    description: 'Sea cliffs, palm-lined straights and a climbing esses section.',
    halfWidth: 7, runoff: 4.5, runoffSurface: 'grass', defaultLaps: 3,
    points: [
      [0, 2, -100], [0, 2, 40], [0, 3, 175], [15, 5, 270], [75, 8, 330], [170, 11, 340],
      [245, 12, 300], [262, 11, 225], [300, 10, 165], [372, 9, 150], [430, 8, 95], [438, 6, 10],
      [395, 5, -45], [322, 5, -75], [288, 4, -135], [308, 3, -215], [285, 2, -285], [210, 2, -325],
      [115, 2, -305], [40, 2, -235],
    ],
  },
  {
    id: 'dunes', name: 'Mirage Dunes', theme: 'desert', environment: 'Desert Route • Midday Heat', difficulty: 2,
    description: 'Long flat-out straights, broad sweepers and deep sand runoff.',
    halfWidth: 8, runoff: 8, runoffSurface: 'sand', defaultLaps: 3,
    points: [
      [0, 0, -200], [0, 0, 0], [0, 1, 230], [28, 2, 340], [120, 4, 395], [260, 6, 405],
      [410, 4, 395], [505, 2, 345], [525, 1, 255], [470, 1, 180], [380, 2, 120], [345, 3, 30],
      [375, 3, -60], [465, 2, -130], [510, 1, -225], [480, 0, -320], [390, 0, -368], [250, 0, -372],
      [120, 0, -368], [35, 0, -330],
    ],
  },
  {
    id: 'frost', name: 'Frost Pass', theme: 'alpine', environment: 'Mountain Pass • Cold Evening', difficulty: 3,
    description: 'Climb through hairpins and elevation changes. Watch the damp patches.',
    halfWidth: 6.5, runoff: 3, runoffSurface: 'dirt', defaultLaps: 3,
    wetSections: [[0.3, 0.4], [0.68, 0.76]],
    points: [
      [0, 0, -90], [0, 0, 40], [-2, 2, 140], [-35, 5, 205], [-110, 8, 232], [-172, 11, 205],
      [-186, 14, 140], [-145, 15, 95], [-118, 16, 42], [-152, 18, -5], [-230, 20, -5],
      [-300, 22, 35], [-325, 24, 110], [-352, 26, 185], [-420, 27, 222], [-478, 27, 180],
      [-478, 24, 105], [-432, 21, 40], [-430, 18, -40], [-460, 15, -115], [-420, 13, -185],
      [-340, 11, -192], [-270, 9, -148], [-200, 8, -162], [-165, 6, -232], [-100, 4, -268],
      [-32, 1, -228], [-6, 0, -170],
    ],
  },
];

export function getTrack(id: string): TrackConfig {
  return TRACKS.find((t) => t.id === id) ?? TRACKS[0]!;
}
