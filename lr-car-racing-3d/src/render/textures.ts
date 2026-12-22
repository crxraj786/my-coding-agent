/** All textures are painted at runtime onto canvases, so the game ships no third-party art. */
import * as THREE from 'three';
import { createRng } from '../core/math';

export function canvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const el = document.createElement('canvas');
  el.width = width;
  el.height = height;
  const ctx = el.getContext('2d');
  if (!ctx) throw new Error('2D canvas is not available');
  return [el, ctx];
}

export function texture(el: HTMLCanvasElement, repeat = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

export const css = (hex: number): string => `#${hex.toString(16).padStart(6, '0')}`;

function speckle(ctx: CanvasRenderingContext2D, w: number, h: number, count: number, colors: string[], size: number, seed: number): void {
  const rng = createRng(seed);
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[Math.floor(rng() * colors.length)]!;
    const s = size * (0.5 + rng());
    const x = rng() * w;
    const y = rng() * h;
    ctx.fillRect(x, y, s, s);
    // Wrap the edges so the texture tiles without seams.
    if (x + s > w) ctx.fillRect(x - w, y, s, s);
    if (y + s > h) ctx.fillRect(x, y - h, s, s);
  }
}

/** u spans the road width, v is 16 m of road. */
export function roadTexture(base: string, line: string, centerLine: string, seed = 1): THREE.CanvasTexture {
  const [el, ctx] = canvas(512, 512);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);
  speckle(ctx, 512, 512, 9000, ['rgba(255,255,255,0.07)', 'rgba(0,0,0,0.18)', 'rgba(255,255,255,0.03)'], 2.2, seed);
  // Darker rubbered-in driving lanes.
  for (const x of [0.3, 0.7]) {
    const g = ctx.createLinearGradient((x - 0.12) * 512, 0, (x + 0.12) * 512, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.5, 'rgba(0,0,0,0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect((x - 0.12) * 512, 0, 0.24 * 512, 512);
  }
  ctx.fillStyle = line;
  ctx.fillRect(10, 0, 9, 512);
  ctx.fillRect(512 - 19, 0, 9, 512);
  ctx.fillStyle = centerLine;
  ctx.fillRect(253, 0, 6, 200);
  return texture(el);
}

export function noiseTexture(base: string, speckles: string[], size = 2.6, seed = 2): THREE.CanvasTexture {
  const [el, ctx] = canvas(256, 256);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  speckle(ctx, 256, 256, 3200, speckles, size, seed);
  return texture(el);
}

/** v is 4 m: two 2 m blocks of alternating colour. */
export function kerbTexture(a: string, b: string): THREE.CanvasTexture {
  const [el, ctx] = canvas(64, 128);
  ctx.fillStyle = a;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = b;
  ctx.fillRect(0, 64, 64, 64);
  speckle(ctx, 64, 128, 200, ['rgba(0,0,0,0.18)', 'rgba(255,255,255,0.1)'], 2, 3);
  return texture(el);
}

/** Barrier face: u is 8 m along the wall, v is bottom to top. */
export function barrierTexture(body: string, stripe: string, accent: string): THREE.CanvasTexture {
  const [el, ctx] = canvas(256, 64);
  ctx.fillStyle = body;
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = stripe;
  ctx.fillRect(0, 6, 128, 14);
  ctx.fillStyle = accent;
  ctx.fillRect(128, 6, 128, 14);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(0, 0, 3, 64);
  ctx.fillRect(0, 56, 256, 8);
  speckle(ctx, 256, 64, 300, ['rgba(0,0,0,0.12)', 'rgba(255,255,255,0.08)'], 2, 4);
  return texture(el);
}

export function checkerTexture(columns: number, rows: number): THREE.CanvasTexture {
  const [el, ctx] = canvas(columns * 16, rows * 16);
  for (let x = 0; x < columns; x++) {
    for (let y = 0; y < rows; y++) {
      ctx.fillStyle = (x + y) % 2 ? '#101216' : '#f2f4f7';
      ctx.fillRect(x * 16, y * 16, 16, 16);
    }
  }
  const t = texture(el, false);
  t.magFilter = THREE.NearestFilter;
  return t;
}

export function bannerTexture(title: string, subtitle: string, color: string, background = '#0d1015'): THREE.CanvasTexture {
  const [el, ctx] = canvas(1024, 192);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, 1024, 192);
  ctx.strokeStyle = color;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 1008, 176);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f2f4f7';
  ctx.font = "italic 700 92px Rajdhani, 'Arial Narrow', sans-serif";
  ctx.fillText(title, 512, subtitle ? 76 : 100, 980);
  if (subtitle) {
    ctx.fillStyle = color;
    ctx.font = "600 44px Rajdhani, 'Arial Narrow', sans-serif";
    ctx.fillText(subtitle, 512, 148, 980);
  }
  return texture(el, false);
}

/** Office-block facade used for both the colour and the glow of city buildings. */
export function facadeTextures(seed: number): { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
  const rng = createRng(seed);
  const [base, a] = canvas(128, 256);
  const [glow, b] = canvas(128, 256);
  a.fillStyle = '#1a2030';
  a.fillRect(0, 0, 128, 256);
  b.fillStyle = '#000';
  b.fillRect(0, 0, 128, 256);
  const lit = ['#ffd58a', '#fff1cf', '#8fd8ff', '#ffb36b'];
  for (let y = 6; y < 250; y += 16) {
    for (let x = 6; x < 120; x += 15) {
      const on = rng() < 0.34;
      const color = lit[Math.floor(rng() * lit.length)]!;
      a.fillStyle = on ? color : '#0c111c';
      a.fillRect(x, y, 10, 10);
      if (on) {
        b.fillStyle = color;
        b.fillRect(x, y, 10, 10);
      }
    }
  }
  return { map: texture(base), emissive: texture(glow) };
}

export function radialTexture(inner: string, outer: string, size = 64): THREE.CanvasTexture {
  const [el, ctx] = canvas(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return texture(el, false);
}

/** Soft rounded rectangle used as a contact shadow under cars. */
export function blobShadowTexture(): THREE.CanvasTexture {
  const [el, ctx] = canvas(128, 256);
  ctx.filter = 'blur(14px)';
  ctx.fillStyle = 'rgba(0,0,0,0.75)';
  ctx.beginPath();
  ctx.roundRect(26, 30, 76, 196, 30);
  ctx.fill();
  return texture(el, false);
}
