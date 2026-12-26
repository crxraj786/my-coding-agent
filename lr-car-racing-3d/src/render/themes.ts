import type { ThemeId } from '../config/tracks';

export interface ThemeStyle {
  accent: number;
  sky: { top: number; horizon: number; below: number; sun: number; glow: number; stars: number };
  /** Direction toward the sun. */
  sunDirection: [number, number, number];
  sunIntensity: number;
  hemisphere: { sky: number; ground: number; intensity: number };
  fog: { color: number; near: number; far: number };
  ground: { base: number; alternate: number; far: number };
  road: { base: string; line: string; center: string };
  runoff: { base: string; speckles: string[] };
  wall: { body: string; stripe: string; accent: string; glow: number };
  exposure: number;
  headlights: boolean;
}

export const THEMES: Record<ThemeId, ThemeStyle> = {
  city: {
    accent: 0x38b6ff,
    sky: { top: 0x070b24, horizon: 0x7a4a7e, below: 0x1a1426, sun: 0xffb27a, glow: 0xff6a4d, stars: 0.6 },
    sunDirection: [-0.75, 0.22, 0.35],
    sunIntensity: 1.5,
    hemisphere: { sky: 0x93a6ff, ground: 0x3a2c34, intensity: 1.25 },
    fog: { color: 0x41305a, near: 90, far: 620 },
    ground: { base: 0x20242d, alternate: 0x2a2f3a, far: 0x191c26 },
    road: { base: '#33363e', line: '#e9ecf2', center: '#f2c230' },
    runoff: { base: '#4b4f58', speckles: ['#41454d', '#585d67', '#3a3d45'] },
    wall: { body: '#6b7280', stripe: '#38b6ff', accent: '#ff3b4d', glow: 0.55 },
    exposure: 1.1,
    headlights: true,
  },
  coastal: {
    accent: 0xff7a3d,
    sky: { top: 0x2a63b0, horizon: 0xffd2a0, below: 0x6f8fa8, sun: 0xfff0d0, glow: 0xffa352, stars: 0 },
    sunDirection: [-0.7, 0.3, -0.4],
    sunIntensity: 2.7,
    hemisphere: { sky: 0xb8d6ff, ground: 0x8a7048, intensity: 0.95 },
    fog: { color: 0xeec6a0, near: 160, far: 950 },
    ground: { base: 0x6f8a3c, alternate: 0x93964a, far: 0x7a8a55 },
    road: { base: '#45474d', line: '#f4f4ee', center: '#f4f4ee' },
    runoff: { base: '#718c3d', speckles: ['#5f7a32', '#86a04a', '#9a9a55'] },
    wall: { body: '#d8d4c8', stripe: '#c4121f', accent: '#eef0f3', glow: 0 },
    exposure: 1.02,
    headlights: false,
  },
  desert: {
    accent: 0xffb020,
    sky: { top: 0x2f72c8, horizon: 0xf0dcb0, below: 0xc9a46a, sun: 0xffffff, glow: 0xffe6a8, stars: 0 },
    sunDirection: [0.35, 0.75, -0.3],
    sunIntensity: 2.9,
    hemisphere: { sky: 0xcfe2ff, ground: 0xb98a52, intensity: 0.9 },
    fog: { color: 0xe7cfa2, near: 180, far: 1050 },
    ground: { base: 0xd2a866, alternate: 0xe3c184, far: 0xc99a5c },
    road: { base: '#4c4a49', line: '#f2ead8', center: '#f2c230' },
    runoff: { base: '#cfa463', speckles: ['#bd9050', '#dfb877', '#e9c98c'] },
    wall: { body: '#b4854f', stripe: '#1f2430', accent: '#ffb020', glow: 0 },
    exposure: 0.98,
    headlights: false,
  },
  alpine: {
    accent: 0x7fd4ff,
    sky: { top: 0x2b3b57, horizon: 0xb7c3d4, below: 0x7d8da3, sun: 0xf2f4ff, glow: 0xc9d8f0, stars: 0.15 },
    sunDirection: [0.55, 0.38, 0.55],
    sunIntensity: 1.7,
    hemisphere: { sky: 0xc4d6f4, ground: 0x6d727e, intensity: 1.2 },
    fog: { color: 0xa6b4c8, near: 80, far: 620 },
    ground: { base: 0xdfe7ef, alternate: 0xb9c4d2, far: 0x97a5b8 },
    road: { base: '#3a3d45', line: '#f0f3f8', center: '#f2c230' },
    runoff: { base: '#6d6258', speckles: ['#5a5048', '#8a8078', '#e4eaf2'] },
    wall: { body: '#8a93a0', stripe: '#c4121f', accent: '#eef0f3', glow: 0 },
    exposure: 1.0,
    headlights: true,
  },
  mixed: {
    accent: 0xffb020,
    sky: { top: 0x2c6fc4, horizon: 0xf2dcb4, below: 0xb9a07a, sun: 0xffffff, glow: 0xffe6a8, stars: 0 },
    sunDirection: [0.35, 0.72, -0.3],
    sunIntensity: 2.7,
    hemisphere: { sky: 0xcfe2ff, ground: 0x8a7a4a, intensity: 0.95 },
    fog: { color: 0xdcc9a0, near: 200, far: 1100 },
    ground: { base: 0xb49a5a, alternate: 0x8e9a52, far: 0x7e8a58 },
    road: { base: '#4c4a49', line: '#f2ead8', center: '#f2c230' },
    runoff: { base: '#a7875a', speckles: ['#8d7048', '#c0a06c', '#7e8a4c'] },
    wall: { body: '#a88a5a', stripe: '#1f2430', accent: '#ffb020', glow: 0 },
    exposure: 1.0,
    headlights: false,
  },
  airport: {
    accent: 0x38b6ff,
    sky: { top: 0x3f7fd0, horizon: 0xdfe8f2, below: 0x9aa6b4, sun: 0xffffff, glow: 0xfff4e0, stars: 0 },
    sunDirection: [0.5, 0.6, 0.2],
    sunIntensity: 2.6,
    hemisphere: { sky: 0xd8e8ff, ground: 0x7a7f88, intensity: 1.0 },
    fog: { color: 0xd6dee8, near: 260, far: 1400 },
    ground: { base: 0x80858c, alternate: 0x8a9097, far: 0x6f747b },
    road: { base: '#3d4046', line: '#f4f4f0', center: '#f4f4f0' },
    runoff: { base: '#8a9096', speckles: ['#7b8187', '#9aa0a6', '#6e747b'] },
    wall: { body: '#c9ced6', stripe: '#e0222f', accent: '#38b6ff', glow: 0 },
    exposure: 1.0,
    headlights: false,
  },
};
