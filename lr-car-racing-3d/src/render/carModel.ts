/**
 * Original car designs built procedurally: a lofted body, glass house, wheels,
 * lights and add-on parts. Local +Z is forward, +X is the car's left.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getPaint } from '../config/cosmetics';
import type { BodyStyle } from '../config/vehicles';
import { lerp } from '../core/math';
import { blobShadowTexture, canvas, css, radialTexture, texture } from './textures';

export const WHEEL_RADIUS = 0.37;
const FRONT_AXLE = 1.33;
const REAR_AXLE = -1.32;
const WHEEL_X = 0.83;
const ARCH_RADIUS = 0.47;

export interface CarAppearance {
  body: BodyStyle;
  paint: string;
  decal: string;
  wheel: string;
  spoiler: string;
  number: number;
}

export interface CarModelOptions {
  clearcoat: boolean;
  shadows: boolean;
  headlights: boolean;
}

export interface CarModel {
  /** Placed on the road; yaw and slope are applied here. */
  root: THREE.Group;
  /** Rolls and pitches on the suspension. */
  chassis: THREE.Group;
  wheels: Array<{ steer: THREE.Group; spin: THREE.Group; front: boolean }>;
  tail: THREE.MeshStandardMaterial;
  reverse: THREE.MeshStandardMaterial;
  flames: THREE.Mesh[];
  /** Local positions of the rear tyre contact patches. */
  rearContacts: THREE.Vector3[];
  length: number;
}

/** z, floor, belt line, top, floor half-width, side half-width, shoulder half-width */
type Station = [number, number, number, number, number, number, number];

interface Style {
  stations: Station[];
  /** rear base z/y, roof rear z, roof front z, front base z/y, roof height, base and roof half-widths */
  cabin: { rear: [number, number]; roofRear: number; roofFront: number; front: [number, number]; height: number; base: number; top: number };
}

const STYLES: Record<BodyStyle, Style> = {
  sport: {
    stations: [
      [-2.2, 0.4, 0.66, 0.8, 0.7, 0.86, 0.76], [-2.02, 0.28, 0.73, 0.93, 0.84, 0.95, 0.84],
      [-1.3, 0.22, 0.76, 0.94, 0.9, 0.99, 0.86], [-0.5, 0.22, 0.74, 0.9, 0.88, 0.94, 0.81],
      [0.6, 0.22, 0.72, 0.88, 0.88, 0.94, 0.8], [1.35, 0.22, 0.7, 0.82, 0.9, 0.98, 0.8],
      [1.9, 0.24, 0.6, 0.71, 0.86, 0.95, 0.76], [2.2, 0.32, 0.47, 0.55, 0.68, 0.8, 0.62],
    ],
    cabin: { rear: [-1.5, 0.9], roofRear: -0.75, roofFront: 0.02, front: [0.8, 0.85], height: 1.32, base: 0.8, top: 0.6 },
  },
  hatch: {
    stations: [
      [-2.05, 0.38, 0.78, 0.98, 0.76, 0.88, 0.78], [-1.9, 0.26, 0.82, 1.02, 0.86, 0.96, 0.86],
      [-1.3, 0.22, 0.82, 0.99, 0.9, 0.98, 0.86], [-0.4, 0.22, 0.76, 0.93, 0.87, 0.93, 0.81],
      [0.7, 0.22, 0.74, 0.91, 0.87, 0.93, 0.8], [1.4, 0.22, 0.72, 0.84, 0.89, 0.97, 0.78],
      [1.92, 0.25, 0.62, 0.72, 0.84, 0.92, 0.74], [2.08, 0.34, 0.5, 0.58, 0.7, 0.8, 0.62],
    ],
    cabin: { rear: [-1.98, 0.98], roofRear: -1.55, roofFront: 0.18, front: [0.92, 0.9], height: 1.46, base: 0.82, top: 0.63 },
  },
  muscle: {
    stations: [
      [-2.2, 0.4, 0.74, 0.9, 0.8, 0.92, 0.84], [-2.05, 0.28, 0.8, 1.0, 0.9, 0.98, 0.9],
      [-1.3, 0.24, 0.82, 1.02, 0.92, 1.0, 0.92], [-0.3, 0.24, 0.77, 0.94, 0.89, 0.95, 0.85],
      [0.7, 0.24, 0.77, 0.95, 0.89, 0.95, 0.86], [1.4, 0.24, 0.78, 0.96, 0.92, 0.99, 0.89],
      [2.05, 0.26, 0.7, 0.9, 0.9, 0.97, 0.88], [2.2, 0.36, 0.6, 0.8, 0.82, 0.92, 0.82],
    ],
    cabin: { rear: [-1.65, 0.98], roofRear: -1.05, roofFront: -0.35, front: [0.35, 0.91], height: 1.38, base: 0.82, top: 0.64 },
  },
  drift: {
    stations: [
      [-2.2, 0.38, 0.64, 0.82, 0.78, 0.92, 0.82], [-2.0, 0.24, 0.7, 0.9, 0.9, 0.98, 0.86],
      [-1.3, 0.2, 0.75, 0.91, 0.94, 1.02, 0.86], [-0.5, 0.2, 0.7, 0.86, 0.9, 0.95, 0.8],
      [0.7, 0.2, 0.68, 0.83, 0.9, 0.95, 0.78], [1.35, 0.2, 0.68, 0.78, 0.93, 1.01, 0.8],
      [1.95, 0.22, 0.54, 0.64, 0.9, 0.97, 0.76], [2.2, 0.28, 0.42, 0.5, 0.76, 0.86, 0.66],
    ],
    cabin: { rear: [-1.42, 0.86], roofRear: -0.72, roofFront: -0.02, front: [0.82, 0.8], height: 1.25, base: 0.79, top: 0.58 },
  },
  super: {
    stations: [
      [-2.2, 0.36, 0.7, 0.84, 0.86, 0.96, 0.86], [-2.0, 0.24, 0.74, 0.92, 0.92, 1.0, 0.88],
      [-1.3, 0.2, 0.77, 0.93, 0.94, 1.02, 0.88], [-0.4, 0.2, 0.7, 0.87, 0.9, 0.95, 0.8],
      [0.8, 0.2, 0.61, 0.7, 0.9, 0.95, 0.76], [1.35, 0.2, 0.65, 0.7, 0.93, 1.0, 0.8],
      [1.9, 0.2, 0.48, 0.54, 0.88, 0.95, 0.74], [2.2, 0.23, 0.34, 0.4, 0.72, 0.84, 0.64],
    ],
    cabin: { rear: [-1.25, 0.88], roofRear: -0.4, roofFront: 0.18, front: [1.12, 0.66], height: 1.16, base: 0.77, top: 0.54 },
  },
  prototype: {
    stations: [
      [-2.2, 0.3, 0.6, 0.68, 0.9, 0.98, 0.9], [-1.95, 0.2, 0.74, 0.82, 0.93, 1.01, 0.9],
      [-1.3, 0.18, 0.78, 0.84, 0.95, 1.02, 0.9], [-0.55, 0.18, 0.58, 0.68, 0.9, 0.96, 0.7],
      [0.65, 0.18, 0.5, 0.58, 0.9, 0.96, 0.68], [1.35, 0.18, 0.75, 0.79, 0.94, 1.0, 0.86],
      [1.9, 0.18, 0.46, 0.5, 0.9, 0.97, 0.84], [2.2, 0.18, 0.28, 0.33, 0.84, 0.92, 0.8],
    ],
    cabin: { rear: [-1.35, 0.68], roofRear: -0.45, roofFront: 0.12, front: [1.0, 0.56], height: 1.08, base: 0.64, top: 0.44 },
  },
};

/** Texture u coordinate for each vertex of the body cross-section. */
const U = [0, 0.07, 0.12, 0.18, 0.28, 0.35, 0.4, 0.44, 0.46, 0.48, 0.5, 0.52, 0.54, 0.56, 0.6, 0.65, 0.72, 0.82, 0.88, 0.93, 1];

function catmull(stations: Station[], z: number, field: number): number {
  let i = 0;
  while (i < stations.length - 2 && z > stations[i + 1]![0]) i++;
  const p1 = stations[i]!;
  const p2 = stations[i + 1]!;
  const p0 = stations[Math.max(0, i - 1)]!;
  const p3 = stations[Math.min(stations.length - 1, i + 2)]!;
  const span = p2[0] - p1[0];
  const t = Math.max(0, Math.min(1, (z - p1[0]) / span));
  const m1 = ((p2[field]! - p0[field]!) / Math.max(0.01, p2[0] - p0[0])) * span;
  const m2 = ((p3[field]! - p1[field]!) / Math.max(0.01, p3[0] - p1[0])) * span;
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p1[field]! + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[field]! + (t3 - t2) * m2;
}

interface Section {
  z: number;
  points: Array<[number, number]>;
  top: number;
  belt: number;
}

/** A maximum with a rounded transition, so fenders blend into the body. */
const softMax = (a: number, b: number, k = 0.07) => Math.max(a, b) + Math.max(0, k - Math.abs(a - b)) ** 2 / (4 * k);

function section(style: Style, z: number): Section {
  const v = (f: number) => catmull(style.stations, z, f);
  const floor = v(1);
  const belt = v(2);
  const top = v(3);
  const wFloor = v(4);
  const wSide = v(5);
  const wTop = v(6);
  let arch = floor;
  for (const axle of [FRONT_AXLE, REAR_AXLE]) {
    const dz = z - axle;
    if (Math.abs(dz) < ARCH_RADIUS) arch = Math.max(arch, WHEEL_RADIUS + Math.sqrt(ARCH_RADIUS ** 2 - dz * dz));
  }
  // Only the fenders rise over the wheels; the bonnet between them stays low.
  const fender = softMax(belt, arch + 0.04);
  const fenderTop = Math.max(top, fender + 0.03);
  const stripeOuter = Math.min(0.26, wTop * 0.42);
  const half: Array<[number, number]> = [
    [0, floor], [wSide * 0.56, floor], [wFloor, arch], [wSide, Math.max(arch + 0.005, floor + 0.12)],
    [wSide, fender], [wTop + (wSide - wTop) * 0.25, lerp(fender, fenderTop, 0.68)], [wTop * 0.9, fenderTop - 0.012],
    [Math.max(stripeOuter + 0.05, wTop * 0.6), lerp(top, fenderTop, 0.35)], [stripeOuter, top + 0.006], [0.09, top + 0.01], [0, top + 0.012],
  ];
  const points = [...half];
  for (let i = half.length - 2; i >= 0; i--) points.push([-half[i]![0], half[i]![1]]);
  return { z, points, top, belt };
}

/** Joins cross-sections into a closed shell with end caps. */
function loft(sections: Array<{ z: number; points: Array<[number, number]> }>, u: number[], zMin: number, zMax: number, caps = true): THREE.BufferGeometry {
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const n = sections[0]!.points.length;
  for (const s of sections) {
    s.points.forEach(([x, y], k) => {
      position.push(x, y, s.z);
      uv.push(u[k]!, (s.z - zMin) / (zMax - zMin));
    });
  }
  for (let s = 0; s < sections.length - 1; s++) {
    for (let k = 0; k < n - 1; k++) {
      const a = s * n + k;
      const b = a + 1;
      const c = a + n;
      const d = c + 1;
      index.push(a, b, c, b, d, c);
    }
  }
  if (caps) {
    for (const [s, front] of [[0, false], [sections.length - 1, true]] as const) {
      const part = sections[s]!;
      const base = position.length / 3;
      let cy = 0;
      for (const [x, y] of part.points) {
        position.push(x, y, part.z);
        uv.push(0.34, 0.5);
        cy += y / part.points.length;
      }
      const centre = position.length / 3;
      position.push(0, cy, part.z);
      uv.push(0.34, 0.5);
      for (let k = 0; k < n - 1; k++) {
        if (front) index.push(centre, base + k, base + k + 1);
        else index.push(centre, base + k + 1, base + k);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Paint plus decal, drawn in the body's texture space. */
function liveryTexture(paint: string, decal: string, number: number): THREE.CanvasTexture {
  const W = 512;
  const H = 1024;
  const colors = getPaint(paint);
  const [el, ctx] = canvas(W, H);
  ctx.fillStyle = css(colors.color);
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = css(colors.accent);
  const band = (u0: number, u1: number, v0 = 0, v1 = 1) => ctx.fillRect(u0 * W, (1 - v1) * H, (u1 - u0) * W, (v1 - v0) * H);
  const shape = (points: Array<[number, number]>) => {
    ctx.beginPath();
    points.forEach(([u, v], i) => (i ? ctx.lineTo(u * W, (1 - v) * H) : ctx.moveTo(u * W, (1 - v) * H)));
    ctx.closePath();
    ctx.fill();
  };
  if (decal === 'twin') {
    band(0.462, 0.48);
    band(0.52, 0.538);
  } else if (decal === 'side') {
    for (const mirror of [false, true]) {
      const u = (x: number) => (mirror ? 1 - x : x);
      shape([[u(0.19), 0.16], [u(0.205), 0.12], [u(0.262), 0.72], [u(0.262), 0.9], [u(0.236), 0.72]]);
    }
  } else if (decal === 'chevron') {
    for (const v of [0.74, 0.8, 0.86]) {
      shape([[0.44, v], [0.5, v + 0.05], [0.56, v], [0.56, v + 0.022], [0.5, v + 0.072], [0.44, v + 0.022]]);
    }
  } else if (decal === 'number') {
    // Roundels are squashed to compensate for the uneven texture mapping.
    const roundel = (u: number, v: number, angle: number, sx: number, sy: number) => {
      ctx.save();
      ctx.translate(u * W, (1 - v) * H);
      ctx.rotate(angle);
      ctx.scale(sx, sy);
      ctx.fillStyle = '#f4f6f8';
      ctx.beginPath();
      ctx.arc(0, 0, 70, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#101216';
      ctx.font = "italic 700 100px Rajdhani, 'Arial Narrow', sans-serif";
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(number), 0, 6);
      ctx.restore();
    };
    roundel(0.5, 0.82, 0, 0.4, 1.2);
    roundel(0.232, 0.5, Math.PI / 2, 0.85, 0.46);
    roundel(0.768, 0.5, -Math.PI / 2, 0.85, 0.46);
  }
  // Shade the sills and underside so the body reads as sculpted.
  const shade = ctx.createLinearGradient(0, 0, W, 0);
  shade.addColorStop(0, 'rgba(0,0,0,0.85)');
  shade.addColorStop(0.13, 'rgba(0,0,0,0.55)');
  shade.addColorStop(0.2, 'rgba(0,0,0,0)');
  shade.addColorStop(0.8, 'rgba(0,0,0,0)');
  shade.addColorStop(0.87, 'rgba(0,0,0,0.55)');
  shade.addColorStop(1, 'rgba(0,0,0,0.85)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);
  return texture(el, false);
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number) =>
  new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/** A slim bar between two points (roof pillars, wing struts). */
function strut(from: THREE.Vector3, to: THREE.Vector3, thickness: number): THREE.BufferGeometry {
  const direction = to.clone().sub(from);
  const geometry = new THREE.BoxGeometry(thickness, thickness, direction.length());
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction.normalize()));
  geometry.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
  return geometry;
}

function rimGeometry(design: string): THREE.BufferGeometry {
  // Built facing +X and mirrored for the other side.
  const parts: THREE.BufferGeometry[] = [];
  const ring = new THREE.TorusGeometry(0.225, 0.026, 8, 24).rotateY(Math.PI / 2).translate(0.13, 0, 0);
  parts.push(ring);
  parts.push(new THREE.CylinderGeometry(0.062, 0.062, 0.07, 12).rotateZ(Math.PI / 2).translate(0.14, 0, 0));
  const spoke = (angle: number, width: number, skew = 0) => {
    const g = new THREE.BoxGeometry(0.035, 0.21, width);
    g.translate(0, 0.12, 0);
    g.rotateX(angle);
    if (skew) g.rotateX(skew);
    g.translate(0.13, 0, 0);
    parts.push(g);
  };
  if (design === 'mesh') for (let i = 0; i < 14; i++) spoke((i / 14) * Math.PI * 2, 0.022);
  else if (design === 'blade') {
    for (let i = 0; i < 6; i++) {
      spoke((i / 6) * Math.PI * 2, 0.04);
      spoke((i / 6) * Math.PI * 2 + 0.28, 0.026);
    }
  } else if (design === 'aero') {
    parts.push(new THREE.CylinderGeometry(0.21, 0.21, 0.025, 28).rotateZ(Math.PI / 2).translate(0.125, 0, 0));
    for (let i = 0; i < 4; i++) spoke((i / 4) * Math.PI * 2 + 0.4, 0.05);
  } else for (let i = 0; i < 5; i++) spoke((i / 5) * Math.PI * 2, 0.065);
  return mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
}

export function createCar(look: CarAppearance, options: CarModelOptions): CarModel {
  const style = STYLES[look.body];
  const zMin = style.stations[0]![0];
  const zMax = style.stations[style.stations.length - 1]![0];
  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);

  const paintProps = { map: liveryTexture(look.paint, look.decal, look.number), metalness: 0.5, roughness: 0.32 };
  const paint = options.clearcoat
    ? new THREE.MeshPhysicalMaterial({ ...paintProps, clearcoat: 1, clearcoatRoughness: 0.06 })
    : new THREE.MeshStandardMaterial(paintProps);
  const solidPaint = new THREE.MeshStandardMaterial({ color: getPaint(look.paint).color, metalness: 0.5, roughness: 0.32 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0b111b, metalness: 0.9, roughness: 0.06, envMapIntensity: 1.5 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x14161b, metalness: 0.4, roughness: 0.6 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x101113, roughness: 0.92 });
  const alloy = new THREE.MeshStandardMaterial({
    color: look.wheel === 'aero' || look.wheel === 'blade' ? 0x8d96a3 : 0xd6dbe2, metalness: 0.92, roughness: 0.26,
  });

  const addMesh = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, shadow = true) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = shadow && options.shadows;
    parent.add(mesh);
    return mesh;
  };

  // Body shell.
  const count = 72;
  const sections: Section[] = [];
  for (let i = 0; i <= count; i++) sections.push(section(style, lerp(zMin, zMax, i / count)));
  addMesh(chassis, loft(sections, U, zMin, zMax), paint);

  // Glass house with a painted roof and pillars.
  const c = style.cabin;
  const beltAt = (z: number) => section(style, z).top;
  const cabinZ = [c.rear[0], lerp(c.rear[0], c.roofRear, 0.5), c.roofRear, lerp(c.roofRear, c.roofFront, 0.5), c.roofFront, lerp(c.roofFront, c.front[0], 0.5), c.front[0]];
  const cabinTop = [c.rear[1] + 0.02, lerp(c.rear[1], c.height, 0.62), c.height - 0.01, c.height + 0.015, c.height - 0.01, lerp(c.front[1], c.height, 0.56), c.front[1] + 0.02];
  const cabin = cabinZ.map((z, i) => {
    const y = cabinTop[i]!;
    const floor = Math.min(beltAt(z) - 0.06, y - 0.05);
    const wTop = i === 0 || i === cabinZ.length - 1 ? c.base * 0.9 : c.top;
    const half: Array<[number, number]> = [[c.base, floor], [lerp(c.base, wTop, 0.25), lerp(floor, y, 0.35)], [wTop, y - 0.06], [wTop * 0.78, y - 0.008], [0, y]];
    const points = [...half];
    for (let k = half.length - 2; k >= 0; k--) points.push([-half[k]![0], half[k]![1]]);
    return { z, points };
  });
  addMesh(chassis, loft(cabin, [0, 0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 1], zMin, zMax, false), glass);

  const roof = cabin.slice(2, 5).map((s) => ({
    z: s.z,
    points: s.points.slice(2, 7).map(([x, y]) => [x * 1.015, y + 0.014] as [number, number]),
  }));
  addMesh(chassis, loft(roof, [0.3, 0.3, 0.3, 0.3, 0.3], zMin, zMax, false), solidPaint);

  // Pillars are painted strips laid just outside the glass, following its surface.
  const cabinAt = (z: number, at: number): [number, number] => {
    let i = 0;
    while (i < cabin.length - 2 && z > cabin[i + 1]!.z) i++;
    const from = cabin[i]!;
    const to = cabin[i + 1]!;
    const t = Math.max(0, Math.min(1, (z - from.z) / (to.z - from.z)));
    const k = Math.min(Math.floor(at), from.points.length - 2);
    const blend = (axis: 0 | 1) => lerp(
      lerp(from.points[k]![axis], from.points[k + 1]![axis], at - k),
      lerp(to.points[k]![axis], to.points[k + 1]![axis], at - k),
      t,
    );
    return [blend(0) * 1.02, blend(1) + 0.008];
  };
  /** `from`/`to` count along the cross-section: 0 is the left sill, 4 the roof centre, 8 the right sill. */
  const pillar = (zs: number[], from: number, to: number) => {
    for (const [start, end] of [[from, to], [8 - to, 8 - from]] as const) {
      const at = [start, ...[1, 2, 3, 5, 6, 7].filter((k) => k > start && k < end), end];
      // Every strip has the same vertex count so that they can share a loft.
      while (at.length < 4) at.splice(1, 0, (at[0]! + at[1]!) / 2);
      const strip = zs.map((z) => ({ z, points: at.map((k) => cabinAt(z, k)) }));
      addMesh(chassis, loft(strip, at.map(() => 0.3), zMin, zMax, false), solidPaint, false);
    }
  };
  const bPillar = lerp(c.roofRear, c.roofFront, 0.3);
  const rearPillarEnd = c.roofRear + 0.08;
  pillar([c.rear[0], lerp(c.rear[0], c.roofRear, 0.5), c.roofRear, rearPillarEnd], 0, 2.35);
  // Only long glass houses have a rear quarter window behind a middle pillar.
  if (bPillar - rearPillarEnd > 0.25) pillar([bPillar - 0.035, bPillar + 0.035], 0, 2.2);
  pillar([c.roofFront, lerp(c.roofFront, c.front[0], 0.5), c.front[0]], 1.75, 2.45);

  // Trim: splitter, diffuser, skirts, grille, mirrors and exhausts.
  const front = section(style, zMax);
  const rear = section(style, zMin);
  const nose = style.stations[style.stations.length - 1]!;
  // The grille and headlights must stay on the nose face, which is very low on some bodies.
  const grilleHeight = Math.max(0.05, (front.top - 0.36) * 0.45);
  const grilleY = Math.min(0.4, front.top - grilleHeight / 2 - 0.04);
  const trim: THREE.BufferGeometry[] = [
    box(1.66, 0.07, 0.34, 0, nose[1] - 0.05, zMax - 0.1),
    box(1.5, 0.14, 0.26, 0, style.stations[0]![1] - 0.05, zMin + 0.1),
    box(0.86, grilleHeight, 0.04, 0, grilleY, zMax + 0.005),
  ];
  for (const side of [-1, 1]) {
    trim.push(box(0.1, 0.11, 1.55, side * 0.92, style.stations[2]![1] + 0.03, 0));
    const mirrorZ = c.front[0] - 0.18;
    trim.push(box(0.2, 0.11, 0.14, side * (c.base + 0.22), beltAt(mirrorZ) + 0.09, mirrorZ));
    trim.push(box(0.24, 0.045, 0.07, side * (c.base + 0.05), beltAt(mirrorZ) + 0.05, mirrorZ));
    trim.push(new THREE.CylinderGeometry(0.085, 0.085, 0.16, 10).rotateX(Math.PI / 2).translate(side * 0.46, 0.36, zMin - 0.03));
  }
  addMesh(chassis, mergeGeometries(trim)!, dark, false);

  // Lights.
  const head = new THREE.MeshBasicMaterial({ color: 0xeaf6ff, toneMapped: false });
  const tail = new THREE.MeshStandardMaterial({ color: 0x5a0508, emissive: 0xff1a24, emissiveIntensity: 0.9, roughness: 0.4 });
  const reverse = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.4 });
  const headHeight = Math.min(0.09, (front.top - nose[1]) * 0.45);
  const headY = Math.min(Math.max(0.42, front.belt - 0.04), front.top - headHeight / 2 - 0.015);
  const tailY = rear.belt + 0.03;
  addMesh(chassis, mergeGeometries([
    box(0.34, headHeight, 0.07, 0.5, headY, zMax - 0.005), box(0.34, headHeight, 0.07, -0.5, headY, zMax - 0.005),
  ])!, head, false);
  addMesh(chassis, mergeGeometries([
    box(0.46, 0.085, 0.05, 0.5, tailY, zMin - 0.008), box(0.46, 0.085, 0.05, -0.5, tailY, zMin - 0.008),
    box(0.6, 0.03, 0.04, 0, tailY + 0.01, zMin - 0.006),
  ])!, tail, false);
  addMesh(chassis, mergeGeometries([
    box(0.12, 0.06, 0.05, 0.2, tailY - 0.13, zMin - 0.008), box(0.12, 0.06, 0.05, -0.2, tailY - 0.13, zMin - 0.008),
  ])!, reverse, false);

  addSpoiler(chassis, look, style, addMesh, dark, solidPaint);

  // Wheels and brake calipers.
  const tyre = new THREE.LatheGeometry(
    [[0.235, -0.14], [0.33, -0.155], [0.37, -0.11], [0.37, 0.11], [0.33, 0.155], [0.235, 0.14]].map(([r, a]) => new THREE.Vector2(r, a)), 24,
  ).rotateZ(Math.PI / 2);
  const inner = new THREE.CylinderGeometry(0.24, 0.24, 0.2, 18).rotateZ(Math.PI / 2);
  const rim = rimGeometry(look.wheel);
  const rimMirrored = rim.clone().rotateY(Math.PI);
  const caliper = new THREE.MeshStandardMaterial({ color: 0xd61f2c, metalness: 0.5, roughness: 0.4 });
  const wheels: CarModel['wheels'] = [];
  for (const [z, isFront] of [[FRONT_AXLE, true], [REAR_AXLE, false]] as const) {
    for (const side of [1, -1]) {
      const steer = new THREE.Group();
      steer.position.set(side * WHEEL_X, WHEEL_RADIUS, z);
      const spin = new THREE.Group();
      steer.add(spin);
      addMesh(spin, tyre, rubber);
      addMesh(spin, inner, dark, false);
      addMesh(spin, side > 0 ? rim : rimMirrored, alloy, false);
      addMesh(steer, box(0.05, 0.12, 0.17, side * 0.1, 0.13, -0.05), caliper, false);
      root.add(steer);
      wheels.push({ steer, spin, front: isFront });
    }
  }

  // Nitro flames at the exhausts.
  const flameMaterial = new THREE.MeshBasicMaterial({
    color: 0x6fc8ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const flameShape = new THREE.ConeGeometry(0.11, 1, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
  const flames = [-1, 1].map((side) => {
    const flame = new THREE.Mesh(flameShape, flameMaterial);
    flame.position.set(side * 0.46, 0.36, zMin - 0.1);
    flame.visible = false;
    chassis.add(flame);
    return flame;
  });

  if (options.headlights) {
    const beam = new THREE.Mesh(
      new THREE.PlaneGeometry(5.5, 11).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: radialTexture('rgba(210,230,255,0.34)', 'rgba(210,230,255,0)', 128),
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      }),
    );
    beam.position.set(0, 0.06, zMax + 4.8);
    root.add(beam);
  }

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.7, (zMax - zMin) * 1.28).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: blobShadowTexture(), transparent: true, depthWrite: false, opacity: options.shadows ? 0.45 : 0.85 }),
  );
  shadow.position.y = 0.035;
  shadow.renderOrder = 1;
  root.add(shadow);

  return {
    root, chassis, wheels, tail, reverse, flames,
    rearContacts: [new THREE.Vector3(WHEEL_X, 0, REAR_AXLE), new THREE.Vector3(-WHEEL_X, 0, REAR_AXLE)],
    length: zMax - zMin,
  };
}

function addSpoiler(
  chassis: THREE.Group,
  look: CarAppearance,
  style: Style,
  addMesh: (parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, shadow?: boolean) => THREE.Mesh,
  dark: THREE.Material,
  painted: THREE.Material,
): void {
  const zMin = style.stations[0]![0];
  const deckZ = zMin + 0.22;
  const deck = section(style, deckZ).top;
  const lip = () => {
    const g = new THREE.BoxGeometry(1.56, 0.05, 0.28);
    g.rotateX(0.42);
    g.translate(0, deck + 0.07, deckZ - 0.08);
    addMesh(chassis, g, painted);
  };
  const wing = (height: number, width: number, chord: number) => {
    const blade = new THREE.BoxGeometry(width, 0.045, chord);
    blade.rotateX(0.12);
    blade.translate(0, deck + height, deckZ - 0.06);
    addMesh(chassis, blade, dark);
    const supports: THREE.BufferGeometry[] = [];
    const plates: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1]) {
      supports.push(strut(new THREE.Vector3(side * 0.5, deck - 0.05, deckZ + 0.1), new THREE.Vector3(side * 0.5, deck + height, deckZ - 0.04), 0.055));
      plates.push(box(0.035, 0.17, chord + 0.08, side * (width / 2), deck + height, deckZ - 0.06));
    }
    addMesh(chassis, mergeGeometries(supports)!, dark, false);
    addMesh(chassis, mergeGeometries(plates)!, painted, false);
  };

  if (look.spoiler === 'lip') lip();
  else if (look.spoiler === 'gt') wing(0.44, 1.84, 0.42);
  else if (look.body === 'hatch') {
    const c = style.cabin;
    const g = new THREE.BoxGeometry(c.top * 1.8, 0.05, 0.34);
    g.rotateX(-0.12);
    g.translate(0, c.height + 0.01, c.roofRear - 0.1);
    addMesh(chassis, g, painted);
  } else if (look.body === 'drift') wing(0.3, 1.7, 0.34);
  else if (look.body === 'prototype') wing(0.42, 1.94, 0.44);
  else if (look.body === 'super') wing(0.14, 1.66, 0.3);
  else lip();
}
