/**
 * Track definitions. Each track is a closed spline; the first point is the
 * start/finish line and the direction of travel follows point order.
 * Points are [x, height, z] in metres.
 */
export type TrackId = 'harbor' | 'coast' | 'dunes' | 'frost' | 'frontier' | 'airport';
export type ThemeId = 'city' | 'coastal' | 'desert' | 'alpine' | 'mixed' | 'airport';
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
      [0, 0, -140], [-2.2, 0, -20.4], [-11.9, 0, 89.8], [-38.8, 0, 178.1], [-88.5, 0.5, 233.3], [-152.1, 2, 249.5],
      [-208.5, 3, 229.1], [-237.5, 3, 183.4], [-234.7, 2, 127.4], [-216.7, 1, 70.8], [-209.7, 0, 14.8], [-227.1, 0, -42],
      [-256.3, 0, -101.7], [-269.5, 0, -164.1], [-247.4, 0, -220.7], [-192.3, 0, -257.6], [-123.6, 0, -265.6], [-63.6, 0, -244.4],
      [-24, 0, -199.2]
    ],
  },
  {
    id: 'coast', name: 'Sunset Coast', theme: 'coastal', environment: 'Coastal Track • Golden Hour', difficulty: 2,
    description: 'Sea cliffs, palm-lined straights and a climbing esses section.',
    halfWidth: 7, runoff: 4.5, runoffSurface: 'grass', defaultLaps: 3,
    points: [
      [0, 2, -100], [2.6, 2, 32.2], [13.2, 3, 150.5], [42, 5, 241.5], [93.9, 8, 294.8], [158.8, 11, 305.6],
      [219, 12, 279.1], [268.3, 11, 231.9], [315.1, 10, 182], [363, 9, 133.8], [398.5, 8, 80.8], [404.5, 6, 22.3],
      [379.5, 5, -34.1], [341.8, 5, -87.8], [311.5, 4, -146], [288.4, 3, -208.6], [253.9, 2, -261.7], [196.5, 2, -285.7],
      [125.4, 2, -265.5], [58, 2, -198.4]
    ],
  },
  {
    id: 'dunes', name: 'Mirage Dunes', theme: 'desert', environment: 'Desert Route • Midday Heat', difficulty: 2,
    description: 'Long flat-out straights, broad sweepers and deep sand runoff.',
    halfWidth: 8, runoff: 8, runoffSurface: 'sand', defaultLaps: 3,
    points: [
      [0, 0, -200], [4.5, 0, -2.3], [21.9, 1, 169.9], [67.7, 2, 293.8], [151.3, 4, 362], [263.6, 6, 383.5],
      [375.7, 4, 368.3], [453.2, 2, 323], [476.1, 1, 257.8], [450.9, 1, 184.5], [409.3, 2, 108.4], [388.6, 3, 28.6],
      [405.3, 3, -54.2], [442.1, 2, -138.5], [461.9, 1, -221.2], [435.7, 0, -292.7], [359.8, 0, -340], [253.9, 0, -356.3],
      [147.8, 0, -338.9], [63.4, 0, -283.9]
    ],
  },
  {
    id: 'frost', name: 'Frost Pass', theme: 'alpine', environment: 'Mountain Pass • Cold Evening', difficulty: 3,
    description: 'Climb through hairpins and elevation changes. Watch the damp patches.',
    halfWidth: 6.5, runoff: 3, runoffSurface: 'dirt', defaultLaps: 3,
    wetSections: [[0.3, 0.4], [0.68, 0.76]],
    points: [
      [0, 0, -90], [-2.7, 0, 26.6], [-16.4, 2, 122.6], [-51.9, 5, 185.2], [-104.7, 8, 207], [-149.7, 11, 188.6],
      [-163.2, 14, 144.6], [-150.6, 15, 93.6], [-144.5, 16, 46.7], [-171.8, 18, 15.5], [-226.9, 20, 15.1], [-282.7, 22, 50.6],
      [-325.5, 24, 109.8], [-366.9, 26, 165.8], [-415.2, 27, 187.9], [-452.7, 27, 163.3], [-459.9, 24, 105.8], [-447.6, 21, 35.3],
      [-440.4, 18, -38.7], [-433.2, 15, -108.9], [-401.2, 13, -157.9], [-341.2, 11, -172.6], [-272.8, 9, -170.1], [-211.2, 8, -184.5],
      [-155.7, 6, -218], [-99.6, 4, -236.2], [-48.8, 1, -215.1], [-16.1, 0, -160.6]
    ],
  },
  {
    id: 'frontier', name: 'Frontier Loop', theme: 'mixed', environment: 'Mixed Terrain • Golden Afternoon', difficulty: 2,
    description: 'One lap through desert dunes, a mountain climb and a shaded forest. Every biome flows into the next.',
    halfWidth: 8, runoff: 5, runoffSurface: 'grass', defaultLaps: 3,
    points: [
      [849, 3, 0],
      [864, 3, 221],
      [737, 3.2, 412],
      [526, 4.6, 527],
      [300, 9.9, 572],
      [95, 17.6, 572],
      [-90, 17.6, 544],
      [-256, 9.9, 487],
      [-396, 4.6, 397],
      [-510, 3.2, 285],
      [-613, 3, 156],
      [-711, 3, 0],
      [-777, 3, -198],
      [-753, 3, -421],
      [-602, 3, -604],
      [-355, 3, -677],
      [-103, 3, -621],
      [82, 3, -495],
      [201, 3, -382],
      [320, 3, -321],
      [493, 3, -276],
      [699, 3, -179],
    ],
  },
  {
    id: 'airport', name: 'Runway Circuit', theme: 'airport', environment: 'Airport Runway • Clear Day', difficulty: 1,
    description: 'A dedicated airfield circuit: a long runway straight, a taxiway return and wide hangar-side turns.',
    halfWidth: 12, runoff: 8, runoffSurface: 'concrete', defaultLaps: 2,
    points: [
      [-700, 0, -260],
      [-525, 0, -260],
      [-350, 0, -260],
      [-175, 0, -260],
      [0, 0, -260],
      [175, 0, -260],
      [350, 0, -260],
      [525, 0, -260],
      [700, 0, -260],
      [799, 0, -240],
      [884, 0, -184],
      [940, 0, -99],
      [960, 0, 0],
      [940, 0, 99],
      [884, 0, 184],
      [799, 0, 240],
      [700, 0, 260],
      [525, 0, 260],
      [350, 0, 260],
      [175, 0, 260],
      [0, 0, 260],
      [-175, 0, 260],
      [-350, 0, 260],
      [-525, 0, 260],
      [-700, 0, 260],
      [-799, 0, 240],
      [-884, 0, 184],
      [-940, 0, 99],
      [-960, 0, 0],
      [-940, 0, -99],
      [-884, 0, -184],
      [-799, 0, -240],
    ],
  },
];

export function getTrack(id: string): TrackConfig {
  return TRACKS.find((t) => t.id === id) ?? TRACKS[0]!;
}
