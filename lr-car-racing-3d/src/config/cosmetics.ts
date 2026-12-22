/** Paint, wheels, spoilers and decals. All designs are original. */
export type CosmeticSlot = 'paint' | 'wheel' | 'spoiler' | 'decal';

export interface Cosmetic {
  id: string;
  name: string;
  price: number;
}

export interface Paint extends Cosmetic {
  color: number;
  accent: number;
}

export const PAINTS: readonly Paint[] = [
  { id: 'crimson', name: 'Racing Red', price: 600, color: 0xc4121f, accent: 0xf4f6f8 },
  { id: 'graphite', name: 'Dark Graphite', price: 600, color: 0x2b2f36, accent: 0xe0222f },
  { id: 'silver', name: 'Liquid Silver', price: 600, color: 0xaeb6c0, accent: 0x15181d },
  { id: 'electric', name: 'Neon Blue', price: 600, color: 0x0c7ae6, accent: 0xf4f6f8 },
  { id: 'sunburst', name: 'Sunburst', price: 600, color: 0xf2a900, accent: 0x15181d },
  { id: 'pearl', name: 'Pearl White', price: 700, color: 0xeef0f2, accent: 0x0c7ae6 },
  { id: 'midnight', name: 'Midnight', price: 700, color: 0x0d1220, accent: 0x38d6ff },
  { id: 'emerald', name: 'Emerald', price: 800, color: 0x0f7a55, accent: 0xf2e6c2 },
  { id: 'violet', name: 'Ultraviolet', price: 800, color: 0x5a2bbf, accent: 0x38d6ff },
  { id: 'ember', name: 'Lava Orange', price: 800, color: 0xe4520c, accent: 0x15181d },
];

export const WHEELS: readonly Cosmetic[] = [
  { id: 'stock', name: 'Five Spoke', price: 0 },
  { id: 'mesh', name: 'Mesh', price: 900 },
  { id: 'blade', name: 'Twin Blade', price: 1300 },
  { id: 'aero', name: 'Aero Disc', price: 1600 },
];

export const SPOILERS: readonly Cosmetic[] = [
  { id: 'stock', name: 'Factory', price: 0 },
  { id: 'lip', name: 'Ducktail', price: 800 },
  { id: 'gt', name: 'GT Wing', price: 1500 },
];

export const DECALS: readonly Cosmetic[] = [
  { id: 'none', name: 'Clean', price: 0 },
  { id: 'twin', name: 'Twin Stripes', price: 500 },
  { id: 'side', name: 'Side Flash', price: 500 },
  { id: 'number', name: 'Race Number', price: 700 },
  { id: 'chevron', name: 'Chevrons', price: 900 },
];

export const COSMETICS: Record<CosmeticSlot, readonly Cosmetic[]> = {
  paint: PAINTS, wheel: WHEELS, spoiler: SPOILERS, decal: DECALS,
};

export function getPaint(id: string): Paint {
  return PAINTS.find((p) => p.id === id) ?? PAINTS[0]!;
}
