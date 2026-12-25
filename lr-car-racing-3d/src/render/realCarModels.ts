/**
 * The 15 real-car showroom models, built procedurally with the project's existing
 * three.js pipeline.
 *
 * Nothing in `carModel.ts` is changed: this is an additional module that uses the same
 * lofting approach and the same material types, so the renderer, engine, gameplay and
 * physics are untouched, as the 15-car PRD requires.
 *
 * Each car is built at its real manufacturer dimensions, in metres, so scale and
 * proportions are correct, with the same axis convention as the game's own cars:
 * +Z is forward, +X is the car's left, y = 0 is the ground.
 *
 * Every model carries its own wheels (separate groups, so they can rotate) and distinct
 * head/tail lamp materials, and the hologram is generated from that same geometry.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CarDimensions, RealBodyFamily, RealCarModelSpec } from '../config/realCars';
import { canvas, texture } from './textures';

/** z, floor y, belt y, top y, floor half-width, side half-width, shoulder half-width. */
type Station = [number, number, number, number, number, number, number];

/** How a body of a given family is shaped, as fractions of the car's own dimensions. */
interface FamilyShape {
  /** Under-body height, metres, before wheel arch cut-outs. */
  ride: number;
  /** Upper body line at the nose, the front axle, the waist, the rear axle and the tail. */
  nose: number;
  frontDeck: number;
  waist: number;
  rearDeck: number;
  tail: number;
  /** How far the very tip of the nose and the tail fall away. */
  noseDrop: number;
  tailDrop: number;
  /** Plan-view half-widths as fractions of half the body width. */
  wNose: number;
  wFront: number;
  wWaist: number;
  wRear: number;
  wTail: number;
  /** Where the glass house sits along the car, as fractions of length measured from the centre. */
  cabinFront: number;
  cabinRear: number;
  /** Cabin roof height as a fraction of the car's height, and its two half-widths. */
  cabinTop: number;
  cabinBaseHalfW: number;
  cabinRoofHalfW: number;
  /** Squarer sections for off-roaders, rounder for the supercars. */
  boxy: number;
  /** How much the fenders stand above the waist. */
  haunch: number;
  /** Wheel radius as a fraction of car height, and arch clearance. */
  wheelRadius: number;
}

const FAMILY_SHAPES: Record<RealBodyFamily, FamilyShape> = {
  // Very low, cab-forward, sharp nose, big rear haunches.
  hyper_wedge: {
    ride: 0.13, nose: 0.36, frontDeck: 0.5, waist: 0.5, rearDeck: 0.62, tail: 0.6, noseDrop: 0.16, tailDrop: 0.1,
    wNose: 0.74, wFront: 0.94, wWaist: 0.95, wRear: 1.0, wTail: 0.9,
    cabinFront: 0.1, cabinRear: -0.24, cabinTop: 1.0, cabinBaseHalfW: 0.78, cabinRoofHalfW: 0.5,
    boxy: 0.12, haunch: 0.1, wheelRadius: 0.34,
  },
  // Low and compact, smooth curves, cabin pushed forward.
  midengine_super: {
    ride: 0.14, nose: 0.42, frontDeck: 0.6, waist: 0.58, rearDeck: 0.68, tail: 0.66, noseDrop: 0.14, tailDrop: 0.08,
    wNose: 0.76, wFront: 0.95, wWaist: 0.94, wRear: 1.0, wTail: 0.9,
    cabinFront: 0.16, cabinRear: -0.26, cabinTop: 1.0, cabinBaseHalfW: 0.78, cabinRoofHalfW: 0.54,
    boxy: 0.1, haunch: 0.11, wheelRadius: 0.35,
  },
  // The 911 shape: rounded roof, nose dropping away in front, long sloping tail.
  rear_engine_911: {
    ride: 0.16, nose: 0.44, frontDeck: 0.62, waist: 0.64, rearDeck: 0.72, tail: 0.6, noseDrop: 0.2, tailDrop: 0.16,
    wNose: 0.72, wFront: 0.9, wWaist: 0.9, wRear: 1.0, wTail: 0.84,
    cabinFront: 0.08, cabinRear: -0.46, cabinTop: 1.0, cabinBaseHalfW: 0.76, cabinRoofHalfW: 0.56,
    boxy: 0.08, haunch: 0.13, wheelRadius: 0.34,
  },
  // Long bonnet, cabin set back, compact rear deck.
  front_engine_gt: {
    ride: 0.17, nose: 0.5, frontDeck: 0.68, waist: 0.7, rearDeck: 0.74, tail: 0.68, noseDrop: 0.14, tailDrop: 0.12,
    wNose: 0.8, wFront: 0.96, wWaist: 0.95, wRear: 1.0, wTail: 0.9,
    cabinFront: 0.04, cabinRear: -0.5, cabinTop: 1.0, cabinBaseHalfW: 0.8, cabinRoofHalfW: 0.6,
    boxy: 0.18, haunch: 0.12, wheelRadius: 0.32,
  },
  // Longest bonnet, upright glass house, broad squared shoulders.
  muscle_coupe: {
    ride: 0.18, nose: 0.54, frontDeck: 0.72, waist: 0.74, rearDeck: 0.76, tail: 0.74, noseDrop: 0.08, tailDrop: 0.06,
    wNose: 0.88, wFront: 1.0, wWaist: 0.98, wRear: 1.0, wTail: 0.96,
    cabinFront: 0.06, cabinRear: -0.52, cabinTop: 1.0, cabinBaseHalfW: 0.86, cabinRoofHalfW: 0.68,
    boxy: 0.4, haunch: 0.1, wheelRadius: 0.31,
  },
  // Compact two-seat coupe, long bonnet over a short cabin, curved haunches.
  sports_coupe: {
    ride: 0.17, nose: 0.5, frontDeck: 0.66, waist: 0.66, rearDeck: 0.72, tail: 0.68, noseDrop: 0.16, tailDrop: 0.1,
    wNose: 0.78, wFront: 0.94, wWaist: 0.92, wRear: 1.0, wTail: 0.88,
    cabinFront: 0.02, cabinRear: -0.44, cabinTop: 1.0, cabinBaseHalfW: 0.76, cabinRoofHalfW: 0.58,
    boxy: 0.12, haunch: 0.14, wheelRadius: 0.34,
  },
  // Tall, upright, squared off, high ride height, big wheels.
  offroad_suv: {
    ride: 0.32, nose: 0.66, frontDeck: 0.72, waist: 0.74, rearDeck: 0.74, tail: 0.74, noseDrop: 0.04, tailDrop: 0.02,
    wNose: 0.94, wFront: 1.0, wWaist: 1.0, wRear: 1.0, wTail: 0.98,
    cabinFront: 0.34, cabinRear: -0.48, cabinTop: 1.0, cabinBaseHalfW: 0.92, cabinRoofHalfW: 0.86,
    boxy: 0.9, haunch: 0.04, wheelRadius: 0.4,
  },
};

/** Per-car adjustments on top of its family, so every one of the fifteen is distinguishable. */
interface CarShape {
  /** Multiplies the nose/deck heights. */
  noseScale?: number;
  tailScale?: number;
  /** Moves the glass house forward (+) or back (−), as a fraction of length. */
  cabinShift?: number;
  /** Lowers or raises the roof, as a fraction of the car's height. */
  roofScale?: number;
  /** Widens or narrows the plan view. */
  widthScale?: number;
  /** Extra fender bulge at the rear, for the wide-bodied cars. */
  rearHaunch?: number;
  /** Taller glass house sides (SUVs and muscle cars are more upright). */
  upright?: number;
}

const CAR_SHAPES: Record<string, CarShape> = {
  // Widest and lowest of the hypercars, longest wheelbase of the three.
  car_revuelto: { noseScale: 0.94, tailScale: 1.0, cabinShift: 0.02, roofScale: 0.97, rearHaunch: 0.03 },
  // Rounder and shorter, very clean tail.
  car_296_gtb: { noseScale: 1.0, tailScale: 0.96, cabinShift: 0.0, roofScale: 1.0, rearHaunch: 0.02 },
  // Wide, low, with a long spine and the tallest cabin of the hypercars.
  car_tourbillon: { noseScale: 0.98, tailScale: 1.02, cabinShift: -0.02, roofScale: 1.03, widthScale: 1.02 },
  // Lowest nose of the supercars, cab-forward.
  car_750s: { noseScale: 0.92, cabinShift: 0.05, roofScale: 0.96, rearHaunch: 0.02 },
  // The 911: tall rounded cabin set well back over the rear axle.
  car_911_gt3_rs: { cabinShift: -0.04, roofScale: 1.0, rearHaunch: 0.05, noseScale: 0.96 },
  // Long bonnet, tall square kidney-grille nose.
  car_m4_csl: { noseScale: 1.02, cabinShift: -0.02, roofScale: 1.0 },
  // Longest bonnet of the GT cars, widest fenders.
  car_amg_gt_black: { cabinShift: -0.06, roofScale: 0.98, widthScale: 1.02, rearHaunch: 0.04 },
  // Squared rear shoulders, upright cabin.
  car_gtr_nismo: { tailScale: 1.04, cabinShift: -0.02, upright: 0.06, rearHaunch: 0.04 },
  // Shortest car here, big curved rear haunches, double-bubble roof.
  car_gr_supra: { cabinShift: -0.04, rearHaunch: 0.06, roofScale: 0.99 },
  // Fastback roof, broad shoulders.
  car_mustang_dark_horse: { cabinShift: -0.03, upright: 0.08, rearHaunch: 0.03, roofScale: 1.02 },
  // Wide rear haunches over a low mid-engine cabin.
  car_corvette_z06: { cabinShift: 0.04, rearHaunch: 0.05, noseScale: 0.95 },
  // The cleanest, most compact mid-engine shape, with the side blade.
  car_r8_v10: { cabinShift: 0.03, roofScale: 1.0, widthScale: 0.99 },
  // Biggest and most upright of the coupés, squared roofline.
  car_challenger_hellcat: { upright: 0.14, roofScale: 1.04, cabinShift: -0.02, noseScale: 1.02 },
  // Shorter, narrower, taller-riding off-roader with a flat upright screen.
  car_thar_roxx: { upright: 0.06, roofScale: 1.0, widthScale: 0.98 },
  // The largest vehicle in the roster, wide track, spare wheel on the back.
  car_defender_octa: { upright: 0.04, roofScale: 1.0, widthScale: 1.02, rearHaunch: 0.02 },
};

export interface RealCarModel {
  id: string;
  /** Placed on the floor at the origin; rotate this for the turntable. */
  root: THREE.Group;
  /** The shaded car. */
  body: THREE.Group;
  /** One group per wheel, so the wheels can turn. */
  wheels: THREE.Group[];
  /** Lamp materials, kept distinct so lights can be lit independently. */
  headLamp: THREE.MeshStandardMaterial;
  tailLamp: THREE.MeshStandardMaterial;
  dimensions: CarDimensions;
  /** Overall length in metres. */
  length: number;
  /** Paint material, so the colour can be changed without rebuilding the car. */
  paint: THREE.MeshStandardMaterial;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Texture u coordinate for each vertex of a body cross-section. */
const U = [0, 0.06, 0.11, 0.17, 0.24, 0.31, 0.37, 0.42, 0.46, 0.49, 0.5, 0.51, 0.54, 0.58, 0.63, 0.69, 0.76, 0.83, 0.89, 0.95, 1];

/**
 * Builds the cross-section of the body at one station: a flat floor, sills that stand
 * out around the wheels, a shoulder, and a crowned top between them.
 */
function sectionPoints(
  halfWidth: number, floorY: number, beltY: number, topY: number, shoulderHalfW: number, arch: number, boxy: number,
): Array<[number, number]> {
  const sideHalfW = halfWidth;
  const shoulderY = Math.max(topY - 0.02, beltY + (topY - beltY) * 0.82);
  // Boxier cars keep their shoulder high and their sides near-vertical.
  const vertical = lerp(0.16, 0.03, boxy);
  const half: Array<[number, number]> = [
    [0, floorY],
    [sideHalfW * 0.58, floorY],
    [sideHalfW * 0.82, Math.max(floorY + 0.01, arch)],
    [sideHalfW, Math.max(arch + 0.01, floorY + 0.1)],
    [sideHalfW, lerp(beltY, shoulderY, 0.35)],
    [sideHalfW * (1 - vertical * 0.2), beltY],
    [lerp(sideHalfW, shoulderHalfW, 0.5), lerp(beltY, shoulderY, 0.7)],
    [shoulderHalfW, shoulderY],
    [shoulderHalfW * lerp(0.74, 0.9, boxy), topY - 0.006],
    [shoulderHalfW * 0.34, topY + 0.004],
    [0, topY + 0.008],
  ];
  const points = [...half];
  for (let i = half.length - 2; i >= 0; i--) points.push([-half[i]![0], half[i]![1]]);
  return points;
}

/** Joins cross-sections into a closed shell with end caps. */
function loft(sections: Array<{ z: number; points: Array<[number, number]> }>, zMin: number, zMax: number, caps = true): THREE.BufferGeometry {
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const n = sections[0]!.points.length;
  for (const s of sections) {
    s.points.forEach(([x, y], k) => {
      position.push(x, y, s.z);
      uv.push(U[k] ?? k / (n - 1), (s.z - zMin) / Math.max(1e-6, zMax - zMin));
    });
  }
  for (let s = 0; s < sections.length - 1; s++) {
    for (let k = 0; k < n - 1; k++) {
      const a = s * n + k;
      index.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
    }
  }
  if (caps) {
    for (const [s, front] of [[0, false], [sections.length - 1, true]] as const) {
      const part = sections[s]!;
      const base = position.length / 3;
      let cy = 0;
      for (const [x, y] of part.points) {
        position.push(x, y, part.z);
        uv.push(0.4, 0.5);
        cy += y / part.points.length;
      }
      const centre = position.length / 3;
      position.push(0, cy, part.z);
      uv.push(0.4, 0.5);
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

/** Interpolates a profile value at a fraction t along the car, from nose (1) to tail (0). */
function profileAt(stops: Array<[number, number]>, t: number): number {
  if (t <= stops[0]![0]) return stops[0]![1];
  for (let i = 1; i < stops.length; i++) {
    const [t1, v1] = stops[i]!;
    const [t0, v0] = stops[i - 1]!;
    if (t <= t1) {
      const k = (t - t0) / Math.max(1e-6, t1 - t0);
      // Smooth the joins so the bodywork reads as one surface.
      const s = k * k * (3 - 2 * k);
      return lerp(v0, v1, s);
    }
  }
  return stops[stops.length - 1]![1];
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number) =>
  new THREE.BoxGeometry(w, h, d).translate(x, y, z);

const cylinder = (r1: number, r2: number, h: number, x: number, y: number, z: number, axis: 'x' | 'y' | 'z') => {
  const g = new THREE.CylinderGeometry(r1, r2, h, 16);
  if (axis === 'x') g.rotateZ(Math.PI / 2);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  return g.translate(x, y, z);
};

/** A slim bar between two points: pillars, wing struts, grille bars. */
function strut(from: THREE.Vector3, to: THREE.Vector3, thickness: number, depth = thickness): THREE.BufferGeometry {
  const direction = to.clone().sub(from);
  const geometry = new THREE.BoxGeometry(thickness, thickness, Math.max(1e-4, direction.length()));
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction.clone().normalize()));
  geometry.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
  if (depth !== thickness) geometry.scale(1, 1, 1);
  return geometry;
}

/** Body stations for one car, in metres, from its dimensions and its family shape. */
function buildStations(dim: CarDimensions, shape: FamilyShape, car: CarShape): Station[] {
  const L = dim.length;
  const H = dim.height;
  const halfW = (dim.width / 2) * (car.widthScale ?? 1);
  const ride = shape.ride;
  const noseY = shape.nose * H * (car.noseScale ?? 1);
  const frontDeckY = shape.frontDeck * H;
  const waistY = shape.waist * H;
  const rearDeckY = shape.rearDeck * H;
  const tailY = shape.tail * H * (car.tailScale ?? 1);
  const shoulder = shape.haunch + (car.rearHaunch ?? 0);
  // t runs 0 at the tail to 1 at the nose.
  const topStops: Array<[number, number]> = [
    [0, tailY - shape.tailDrop * H],
    [0.1, tailY],
    [0.28, rearDeckY],
    [0.5, waistY],
    [0.72, frontDeckY],
    [0.9, noseY],
    [1, noseY - shape.noseDrop * H],
  ];
  const widthStops: Array<[number, number]> = [
    [0, shape.wTail * 0.9],
    [0.1, shape.wTail],
    [0.28, shape.wRear],
    [0.5, shape.wWaist],
    [0.72, shape.wFront],
    [0.9, shape.wNose],
    [1, shape.wNose * 0.86],
  ];
  const stations: Station[] = [];
  const count = 15;
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const z = (t - 0.5) * L;
    const topY = profileAt(topStops, t);
    const w = profileAt(widthStops, t) * halfW;
    // Wheel arch bulge over each axle.
    const axleFront = dim.wheelbase / 2;
    const axleRear = -dim.wheelbase / 2;
    const wheelR = shape.wheelRadius * H;
    const archRadius = wheelR * 1.34;
    const distFront = Math.abs(z - axleFront);
    const distRear = Math.abs(z - axleRear);
    const near = Math.min(distFront, distRear);
    const archLift = near < archRadius ? Math.cos((near / archRadius) * Math.PI * 0.5) : 0;
    const floorY = ride + wheelR * 0.1;
    const beltY = lerp(floorY, topY, lerp(0.62, 0.78, shape.boxy));
    const sideW = w * (1 + archLift * 0.06 * (1 - shape.boxy * 0.5));
    const shoulderW = w * lerp(0.86, 0.98, shape.boxy) * (1 + (t < 0.4 ? shoulder : shoulder * 0.4));
    stations.push([z, floorY, beltY, topY, sideW * lerp(0.82, 0.96, shape.boxy), sideW, shoulderW]);
  }
  return stations;
}

/** Builds one complete car at its real size. */
export function createRealCarModel(spec: RealCarModelSpec, colourIndex = 0): RealCarModel {
  const dim = spec.dimensions;
  const shape = FAMILY_SHAPES[spec.family];
  const car = CAR_SHAPES[spec.id] ?? {};
  const colour = spec.colours[Math.max(0, Math.min(spec.colours.length - 1, colourIndex))]!;
  const L = dim.length;
  const H = dim.height;
  const halfW = (dim.width / 2) * (car.widthScale ?? 1);
  const wheelR = shape.wheelRadius * H;
  const axleFront = dim.wheelbase / 2;
  const axleRear = -dim.wheelbase / 2;
  const trackHalf = halfW * lerp(0.82, 0.86, shape.boxy);

  const root = new THREE.Group();
  root.name = spec.id;
  const body = new THREE.Group();
  root.add(body);

  // PBR materials: paint, glass, rubber, alloy, dark trim, carbon and two lamp materials.
  const paint = new THREE.MeshStandardMaterial({ color: colour.body, metalness: 0.55, roughness: 0.28 });
  const trim = new THREE.MeshStandardMaterial({ color: colour.trim, metalness: 0.35, roughness: 0.62 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0a0f18, metalness: 0.92, roughness: 0.05 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x0e0f11, roughness: 0.94, metalness: 0.02 });
  const alloy = new THREE.MeshStandardMaterial({ color: 0xbfc6cd, metalness: 0.94, roughness: 0.24 });
  const carbon = new THREE.MeshStandardMaterial({ color: 0x15181d, metalness: 0.6, roughness: 0.42 });
  const headLamp = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff, emissive: 0xdfeaff, emissiveIntensity: 0.9, metalness: 0.1, roughness: 0.16,
  });
  const tailLamp = new THREE.MeshStandardMaterial({
    color: 0x8e0d16, emissive: 0xe11326, emissiveIntensity: 1.1, metalness: 0.1, roughness: 0.22,
  });

  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, cast = true) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = cast;
    mesh.receiveShadow = false;
    body.add(mesh);
    return mesh;
  };

  // ---- Body shell -------------------------------------------------------
  const stations = buildStations(dim, shape, car);
  const zMin = stations[0]![0];
  const zMax = stations[stations.length - 1]![0];
  const shell = stations.map((s) => ({
    z: s[0],
    points: sectionPoints(s[5], s[1], s[2], s[3], s[6], s[1] + wheelR * 0.92, shape.boxy),
  }));
  add(loft(shell, zMin, zMax), paint);

  // ---- Glass house ------------------------------------------------------
  const cabinFrontZ = (shape.cabinFront + (car.cabinShift ?? 0)) * L;
  const cabinRearZ = (shape.cabinRear + (car.cabinShift ?? 0)) * L;
  const roofY = H * shape.cabinTop * (car.roofScale ?? 1);
  const beltAt = (z: number) => {
    // The body's top line under the glass house, interpolated from the stations.
    const t = clamp01((z - zMin) / (zMax - zMin));
    return profileAt(stations.map((s) => [clamp01((s[0] - zMin) / (zMax - zMin)), s[3]] as [number, number]), t);
  };
  const baseHalfW = halfW * shape.cabinBaseHalfW;
  const roofHalfW = halfW * shape.cabinRoofHalfW;
  const upright = car.upright ?? 0;

  // The glass house is itself a small loft, so it has real pillars and a roof.
  const glassSections: Array<{ z: number; points: Array<[number, number]> }> = [];
  const glassSteps = 9;
  for (let i = 0; i <= glassSteps; i++) {
    const t = i / glassSteps;
    const z = lerp(cabinRearZ, cabinFrontZ, t);
    const base = Math.min(beltAt(z) - 0.01, roofY - 0.05);
    // Roof rises quickly behind, runs level, then drops into the windscreen.
    const rise = Math.sin(Math.pow(t, lerp(0.8, 1.7, 1 - shape.boxy)) * Math.PI);
    // More upright cars hold their glass higher for longer, which is what makes a
    // Mustang or a Challenger read as a coupé rather than as a flat wedge.
    const crown = lerp(0.55 - upright * 1.2, 0.22 - upright * 0.3, shape.boxy);
    const height = lerp(base, roofY, Math.pow(clamp01(rise), Math.max(0.08, crown)));
    const taper = Math.sin(t * Math.PI);
    const wTop = lerp(baseHalfW * 0.82, roofHalfW, clamp01(taper) * lerp(0.85, 1.0, shape.boxy));
    const points: Array<[number, number]> = [
      [-baseHalfW, base], [-baseHalfW, lerp(base, height, 0.55)], [-wTop, height - 0.012],
      [-wTop * 0.55, height + 0.004], [0, height + 0.012],
      [wTop * 0.55, height + 0.004], [wTop, height - 0.012], [baseHalfW, lerp(base, height, 0.55)], [baseHalfW, base],
    ];
    glassSections.push({ z, points });
  }
  add(loft(glassSections, cabinRearZ, cabinFrontZ, false), glass, false);

  // Painted roof panel on top of the glass house.
  const roofZ0 = lerp(cabinRearZ, cabinFrontZ, 0.22);
  const roofZ1 = lerp(cabinRearZ, cabinFrontZ, lerp(0.62, 0.86, shape.boxy));
  const roofPanel: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const t0 = i / 4;
    const z = lerp(roofZ0, roofZ1, t0);
    const taper = Math.sin(lerp(0.22, lerp(0.62, 0.86, shape.boxy), t0) * Math.PI);
    const w = lerp(baseHalfW * 0.8, roofHalfW, clamp01(taper));
    roofPanel.push(box(w * 2, 0.018, (roofZ1 - roofZ0) / 4 + 0.004, 0, roofY + 0.006, z));
  }
  add(mergeGeometries(roofPanel.map((g) => g.toNonIndexed()))!, trim, false);

  // A and C pillars as slim struts, so the glass house has visible structure.
  const pillars: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    pillars.push(strut(
      new THREE.Vector3(side * baseHalfW, beltAt(cabinFrontZ) - 0.01, cabinFrontZ),
      new THREE.Vector3(side * roofHalfW, roofY - 0.02, roofZ1),
      0.035,
    ));
    pillars.push(strut(
      new THREE.Vector3(side * baseHalfW, beltAt(cabinRearZ) - 0.01, cabinRearZ),
      new THREE.Vector3(side * roofHalfW, roofY - 0.02, roofZ0),
      0.035,
    ));
    // B pillar in the middle of the glass.
    const midZ = lerp(cabinRearZ, cabinFrontZ, 0.52);
    pillars.push(strut(
      new THREE.Vector3(side * baseHalfW, beltAt(midZ) - 0.01, midZ),
      new THREE.Vector3(side * lerp(baseHalfW, roofHalfW, 0.86), roofY - 0.02, midZ),
      0.03,
    ));
  }
  add(mergeGeometries(pillars.map((g) => g.toNonIndexed()))!, trim, false);

  // ---- Wheels -----------------------------------------------------------
  const wheels: THREE.Group[] = [];
  const tyreWidth = wheelR * lerp(0.74, 1.02, shape.boxy);
  const makeWheel = (x: number, z: number, steerable: boolean) => {
    const group = new THREE.Group();
    group.position.set(x, wheelR, z);
    const spin = new THREE.Group();
    group.add(spin);
    const tyre = new THREE.Mesh(
      new THREE.CylinderGeometry(wheelR, wheelR, tyreWidth, 28, 1).rotateZ(Math.PI / 2),
      rubber,
    );
    tyre.castShadow = true;
    spin.add(tyre);
    // Rim: a dished face plus spokes that differ per car, so the wheels are distinguishable.
    const outward = Math.sign(x) || 1;
    const face = new THREE.Mesh(
      new THREE.CylinderGeometry(wheelR * 0.72, wheelR * 0.66, tyreWidth * 0.5, 24).rotateZ(Math.PI / 2)
        .translate(outward * tyreWidth * 0.28, 0, 0),
      alloy,
    );
    spin.add(face);
    const spokes: THREE.BufferGeometry[] = [];
    const spokeCount = spec.wheel === 'multi_spoke' ? 12 : spec.wheel === 'y_spoke' ? 5 : spec.wheel === 'star' ? 5 : spec.wheel === 'twin_five' ? 10 : 6;
    for (let i = 0; i < spokeCount; i++) {
      const angle = (i / spokeCount) * Math.PI * 2;
      const g = new THREE.BoxGeometry(tyreWidth * 0.22, wheelR * 1.28, wheelR * (spec.wheel === 'star' ? 0.16 : 0.11));
      g.translate(0, wheelR * 0.64, 0);
      g.rotateX(angle);
      g.translate(outward * tyreWidth * 0.34, 0, 0);
      spokes.push(g);
    }
    const spokeMesh = new THREE.Mesh(mergeGeometries(spokes.map((g) => g.toNonIndexed()))!, alloy);
    spin.add(spokeMesh);
    if (spec.wheel === 'beadlock') {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(wheelR * 0.78, wheelR * 0.07, 8, 24).rotateY(Math.PI / 2).translate(outward * tyreWidth * 0.42, 0, 0),
        trim,
      );
      spin.add(ring);
    }
    // Brake disc and caliper, visible through the spokes.
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(wheelR * 0.56, wheelR * 0.56, tyreWidth * 0.16, 20).rotateZ(Math.PI / 2).translate(outward * tyreWidth * 0.1, 0, 0),
      carbon,
    );
    spin.add(disc);
    const caliper = new THREE.Mesh(
      box(tyreWidth * 0.22, wheelR * 0.5, wheelR * 0.34, outward * tyreWidth * 0.12, wheelR * 0.1, -wheelR * 0.42),
      new THREE.MeshStandardMaterial({ color: 0xc8141f, metalness: 0.5, roughness: 0.4 }),
    );
    if (steerable) caliper.position.set(0, 0, 0);
    group.add(caliper);
    root.add(group);
    wheels.push(group);
  };
  makeWheel(trackHalf, axleFront, true);
  makeWheel(-trackHalf, axleFront, true);
  makeWheel(trackHalf, axleRear, false);
  makeWheel(-trackHalf, axleRear, false);

  // Wheel arch surrounds, so the arches read cleanly at every angle.
  const arches: THREE.BufferGeometry[] = [];
  for (const x of [trackHalf, -trackHalf]) {
    for (const z of [axleFront, axleRear]) {
      arches.push(new THREE.TorusGeometry(wheelR * 1.16, wheelR * 0.1, 6, 22, Math.PI).rotateY(Math.PI / 2).rotateX(Math.PI / 2)
        .translate(x + Math.sign(x) * tyreWidth * 0.12, wheelR, z));
    }
  }
  add(mergeGeometries(arches.map((g) => g.toNonIndexed()))!, trim, false);

  // ---- Lamps ------------------------------------------------------------
  const noseZ = L / 2;
  const tailZ = -L / 2;
  const frontTop = profileAt([[0, shape.tail * H], [1, shape.nose * H * (car.noseScale ?? 1)]], 1);
  const headY = lerp(shape.ride * 1.6, frontTop, 0.62);
  const headParts: THREE.BufferGeometry[] = [];
  const tailParts: THREE.BufferGeometry[] = [];

  addCarDetails({
    spec, dim, shape, car, halfW, L, H, wheelR, trackHalf, axleFront, axleRear,
    noseZ, tailZ, headY, frontTop, roofY, baseHalfW, cabinFrontZ, cabinRearZ,
    headParts, tailParts, add, materials: { paint, trim, glass, carbon, alloy, headLamp, tailLamp, rubber },
  });

  if (headParts.length) add(mergeGeometries(headParts.map((g) => g.toNonIndexed()))!, headLamp, false);
  if (tailParts.length) add(mergeGeometries(tailParts.map((g) => g.toNonIndexed()))!, tailLamp, false);

  // A subtle, small LR plate on the showroom car: branding as a small accent only, never
  // over the bonnet, doors, roof or windows (PRD section 3).
  const plate = plateTexture(spec.name);
  const plateMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.min(0.44, halfW * 0.5), 0.13),
    new THREE.MeshStandardMaterial({ map: plate, metalness: 0.3, roughness: 0.5 }),
  );
  plateMesh.position.set(0, lerp(shape.ride + 0.06, shape.tail * H * 0.42, 0.5), tailZ - 0.002);
  plateMesh.rotation.y = Math.PI;
  body.add(plateMesh);

  root.traverse((o) => { o.matrixAutoUpdate = true; });
  root.updateMatrixWorld(true);

  return { id: spec.id, root, body, wheels, headLamp, tailLamp, dimensions: dim, length: L, paint };
}

/** Small number-plate style texture carrying the LR mark and the model name. */
function plateTexture(name: string): THREE.Texture {
  const [el, ctx] = canvas(256, 80);
  ctx.fillStyle = '#0d1119';
  ctx.fillRect(0, 0, 256, 80);
  ctx.strokeStyle = 'rgba(201,210,222,0.5)';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 248, 72);
  ctx.fillStyle = '#e11d2e';
  ctx.fillRect(12, 14, 8, 52);
  ctx.fillStyle = '#e8edf5';
  ctx.font = '700 26px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('LR', 30, 41);
  ctx.fillStyle = '#c9d2de';
  ctx.font = '600 17px system-ui, sans-serif';
  const label = name.length > 20 ? `${name.slice(0, 19)}…` : name;
  ctx.fillText(label, 78, 41);
  return texture(el, false);
}

interface DetailContext {
  spec: RealCarModelSpec;
  dim: CarDimensions;
  shape: FamilyShape;
  car: CarShape;
  halfW: number;
  L: number;
  H: number;
  wheelR: number;
  trackHalf: number;
  axleFront: number;
  axleRear: number;
  noseZ: number;
  tailZ: number;
  headY: number;
  frontTop: number;
  roofY: number;
  baseHalfW: number;
  cabinFrontZ: number;
  cabinRearZ: number;
  headParts: THREE.BufferGeometry[];
  tailParts: THREE.BufferGeometry[];
  add: (geometry: THREE.BufferGeometry, material: THREE.Material, cast?: boolean) => THREE.Mesh;
  materials: Record<'paint' | 'trim' | 'glass' | 'carbon' | 'alloy' | 'headLamp' | 'tailLamp' | 'rubber', THREE.MeshStandardMaterial>;
}

/**
 * The details that make each of the fifteen recognisable: the lamp signature, the grille,
 * the wing, the intakes, the exhausts and the model-specific parts listed in the PRD.
 */
function addCarDetails(d: DetailContext): void {
  const { spec, shape, halfW, L, H, noseZ, tailZ, headY, frontTop, headParts, tailParts, add, materials } = d;
  const noseTop = frontTop;
  const id = spec.id;

  // ---- Common aero: splitter, sills, diffuser ---------------------------
  const splitterY = shape.ride * 0.9;
  add(box(halfW * 1.86, 0.03, L * 0.14, 0, splitterY, noseZ - L * 0.06), materials.carbon, false);
  if (shape.boxy < 0.5) {
    add(box(halfW * 1.9, 0.09, L * 0.1, 0, shape.ride + 0.06, tailZ + L * 0.05), materials.carbon, false);
    for (const side of [-1, 1]) {
      add(box(0.05, 0.07, d.dim.wheelbase * 0.86, side * halfW * 0.99, shape.ride + 0.02, 0), materials.carbon, false);
    }
  } else {
    // Off-roaders get running boards and a proper bumper instead.
    for (const side of [-1, 1]) {
      add(box(0.09, 0.06, d.dim.wheelbase * 0.8, side * halfW * 1.02, shape.ride + 0.02, 0), materials.trim, false);
    }
    add(box(halfW * 1.94, 0.16, 0.16, 0, shape.ride + 0.12, noseZ - 0.04), materials.trim, false);
    add(box(halfW * 1.94, 0.16, 0.16, 0, shape.ride + 0.12, tailZ + 0.04), materials.trim, false);
  }

  // ---- Lamp signatures, one per model ----------------------------------
  const lampY = headY;
  const lampZ = noseZ - 0.03;
  const tailLampY = lerp(shape.ride * 1.9, shape.tail * H, 0.62);
  const tailLampZ = tailZ + 0.02;
  const lampW = halfW * 0.42;

  const rectLamp = (x: number, y: number, z: number, w: number, h: number, parts: THREE.BufferGeometry[]) =>
    parts.push(box(w, h, 0.06, x, y, z));

  switch (id) {
    case 'car_revuelto': {
      // Y-shaped daytime running lights, main lamp at the upper corner.
      for (const side of [-1, 1]) {
        const x = side * halfW * 0.62;
        rectLamp(x, lampY, lampZ, lampW * 0.7, 0.05, headParts);
        headParts.push(strut(new THREE.Vector3(x, lampY, lampZ), new THREE.Vector3(x + side * 0.16, lampY - 0.14, lampZ + 0.01), 0.045));
        headParts.push(strut(new THREE.Vector3(x, lampY, lampZ), new THREE.Vector3(x - side * 0.14, lampY - 0.15, lampZ + 0.01), 0.045));
        // Matching Y in the tail lamps.
        tailParts.push(box(lampW * 0.6, 0.045, 0.05, x, tailLampY, tailLampZ));
        tailParts.push(strut(new THREE.Vector3(x, tailLampY, tailLampZ), new THREE.Vector3(x + side * 0.13, tailLampY - 0.11, tailLampZ), 0.04));
        tailParts.push(strut(new THREE.Vector3(x, tailLampY, tailLampZ), new THREE.Vector3(x - side * 0.11, tailLampY - 0.12, tailLampZ), 0.04));
      }
      // Deep side intakes and the exposed engine bay.
      for (const side of [-1, 1]) add(box(0.06, 0.2, L * 0.16, side * halfW * 0.99, H * 0.34, -L * 0.02), materials.carbon, false);
      add(box(halfW * 1.1, 0.05, L * 0.2, 0, H * 0.63, -L * 0.22), materials.glass, false);
      // Hexagonal twin exhausts set high between the tail lamps.
      for (const x of [-halfW * 0.2, halfW * 0.2]) add(cylinder(0.07, 0.07, 0.1, x, tailLampY - 0.02, tailZ + 0.03, 'z'), materials.alloy, false);
      // Geometrically profiled wing.
      add(box(halfW * 1.7, 0.035, L * 0.09, 0, H * 0.78, tailZ + L * 0.07), materials.carbon, false);
      break;
    }
    case 'car_296_gtb': {
      // Slim, wide lamps; single clean light bar at the rear.
      for (const side of [-1, 1]) rectLamp(side * halfW * 0.6, lampY, lampZ, lampW * 1.05, 0.045, headParts);
      tailParts.push(box(halfW * 1.5, 0.05, 0.05, 0, tailLampY, tailLampZ));
      for (const side of [-1, 1]) add(box(0.05, 0.16, L * 0.13, side * halfW * 0.98, H * 0.36, -L * 0.06), materials.carbon, false);
      add(box(halfW * 1.2, 0.04, L * 0.16, 0, H * 0.66, -L * 0.2), materials.carbon, false);
      for (const x of [-halfW * 0.28, halfW * 0.28]) add(cylinder(0.06, 0.06, 0.09, x, tailLampY - 0.08, tailZ + 0.04, 'z'), materials.alloy, false);
      break;
    }
    case 'car_tourbillon': {
      // The horseshoe grille, the central spine and the C-shaped side line.
      const grilleW = halfW * 0.62;
      const grilleH = H * 0.34;
      const grilleY = lerp(shape.ride + 0.08, noseTop, 0.42);
      add(box(grilleW, grilleH, 0.08, 0, grilleY, noseZ - 0.01), materials.carbon, false);
      const horseshoe: THREE.BufferGeometry[] = [];
      const arcR = grilleW * 0.5;
      horseshoe.push(new THREE.TorusGeometry(arcR, 0.035, 8, 22, Math.PI).rotateY(Math.PI).translate(0, grilleY + grilleH * 0.1, noseZ - 0.01));
      horseshoe.push(box(0.05, grilleH * 0.6, 0.07, -arcR, grilleY - grilleH * 0.18, noseZ - 0.01));
      horseshoe.push(box(0.05, grilleH * 0.6, 0.07, arcR, grilleY - grilleH * 0.18, noseZ - 0.01));
      add(mergeGeometries(horseshoe.map((g) => g.toNonIndexed()))!, materials.alloy, false);
      // Slim lamps either side of the horseshoe.
      for (const side of [-1, 1]) rectLamp(side * halfW * 0.66, lampY + 0.02, lampZ, lampW * 0.78, 0.04, headParts);
      // Central spine over the roof and engine cover.
      add(box(0.07, 0.05, L * 0.62, 0, H * 0.7, -L * 0.06), materials.carbon, false);
      // C-shaped side intake line.
      for (const side of [-1, 1]) {
        const c: THREE.BufferGeometry[] = [];
        c.push(box(0.05, H * 0.42, 0.05, side * halfW * 1.0, H * 0.4, -L * 0.14));
        c.push(box(0.05, 0.05, L * 0.2, side * halfW * 1.0, H * 0.6, -L * 0.06));
        c.push(box(0.05, 0.05, L * 0.18, side * halfW * 1.0, H * 0.2, -L * 0.05));
        add(mergeGeometries(c.map((g) => g.toNonIndexed()))!, materials.carbon, false);
      }
      // Continuous rear light signature, four exhausts, huge diffuser.
      tailParts.push(box(halfW * 1.66, 0.045, 0.05, 0, tailLampY, tailLampZ));
      for (const x of [-halfW * 0.42, -halfW * 0.16, halfW * 0.16, halfW * 0.42]) {
        add(cylinder(0.055, 0.055, 0.1, x, tailLampY - 0.12, tailZ + 0.04, 'z'), materials.alloy, false);
      }
      add(box(halfW * 1.8, 0.16, L * 0.08, 0, shape.ride + 0.04, tailZ + 0.04), materials.carbon, false);
      break;
    }
    case 'car_750s': {
      // Narrow headlight apertures, big side intakes, active rear spoiler.
      for (const side of [-1, 1]) {
        rectLamp(side * halfW * 0.72, lampY + 0.03, lampZ - 0.01, lampW * 0.5, 0.035, headParts);
        add(box(0.06, H * 0.3, L * 0.17, side * halfW * 0.99, H * 0.4, -L * 0.1), materials.carbon, false);
      }
      for (const side of [-1, 1]) tailParts.push(box(lampW * 0.8, 0.05, 0.05, side * halfW * 0.6, tailLampY, tailLampZ));
      add(box(halfW * 1.5, 0.035, L * 0.08, 0, H * 0.74, tailZ + L * 0.06), materials.carbon, false);
      for (const x of [-halfW * 0.22, halfW * 0.22]) add(cylinder(0.06, 0.06, 0.09, x, tailLampY - 0.1, tailZ + 0.04, 'z'), materials.alloy, false);
      break;
    }
    case 'car_911_gt3_rs': {
      // Round lamps on raised front fenders, full-width rear bar, swan-neck wing above the roof.
      for (const side of [-1, 1]) {
        headParts.push(cylinder(0.13, 0.13, 0.06, side * halfW * 0.66, lampY + 0.1, lampZ - 0.02, 'z'));
        // Louvred front fender tops.
        for (let i = 0; i < 3; i++) add(box(halfW * 0.3, 0.02, 0.05, side * halfW * 0.66, H * 0.6 + i * 0.012, noseZ - L * 0.22 + i * 0.09), materials.carbon, false);
      }
      tailParts.push(box(halfW * 1.62, 0.055, 0.05, 0, tailLampY + 0.02, tailLampZ));
      // Swan-neck rear wing: the blade sits above the roofline, hung from struts on its top surface.
      const wingY = H * 1.02;
      add(box(halfW * 1.7, 0.04, L * 0.13, 0, wingY, tailZ + L * 0.04), materials.carbon, false);
      for (const side of [-1, 1]) {
        add(strut(
          new THREE.Vector3(side * halfW * 0.4, wingY + 0.02, tailZ + L * 0.02),
          new THREE.Vector3(side * halfW * 0.4, wingY + 0.02, tailZ + L * 0.1),
          0.035,
        ), materials.carbon, false);
        add(strut(
          new THREE.Vector3(side * halfW * 0.4, wingY + 0.02, tailZ + L * 0.02),
          new THREE.Vector3(side * halfW * 0.4, H * 0.72, tailZ + L * 0.02),
          0.035,
        ), materials.carbon, false);
      }
      // Front aero vents.
      add(box(halfW * 1.5, 0.02, L * 0.06, 0, H * 0.42, noseZ - L * 0.06), materials.carbon, false);
      break;
    }
    case 'car_m4_csl': {
      // The tall vertical kidney grille is the defining feature of the G82.
      const kidneyW = halfW * 0.42;
      const kidneyH = H * 0.42;
      for (const side of [-1, 1]) {
        add(box(kidneyW, kidneyH, 0.07, side * kidneyW * 0.56, lerp(shape.ride + 0.06, noseTop, 0.44), noseZ - 0.01), materials.carbon, false);
        for (let i = 0; i < 5; i++) {
          add(box(0.02, kidneyH * 0.9, 0.03, side * kidneyW * 0.56 - kidneyW * 0.36 + i * (kidneyW * 0.18), lerp(shape.ride + 0.06, noseTop, 0.44), noseZ + 0.02), materials.trim, false);
        }
        rectLamp(side * halfW * 0.72, lampY + 0.04, lampZ, lampW * 0.72, 0.05, headParts);
      }
      for (const side of [-1, 1]) tailParts.push(box(lampW * 0.8, 0.05, 0.05, side * halfW * 0.62, tailLampY, tailLampZ));
      add(box(halfW * 1.5, 0.03, L * 0.07, 0, H * 0.76, tailZ + L * 0.05), materials.carbon, false);
      break;
    }
    case 'car_amg_gt_black': {
      // Panamericana grille with vertical slats, long bonnet, two-piece wing.
      const grilleW = halfW * 1.3;
      const grilleH = H * 0.3;
      const grilleY = lerp(shape.ride + 0.08, noseTop, 0.46);
      add(box(grilleW, grilleH, 0.06, 0, grilleY, noseZ - 0.01), materials.carbon, false);
      for (let i = 0; i < 9; i++) {
        add(box(0.026, grilleH * 0.92, 0.03, -grilleW * 0.44 + i * (grilleW * 0.11), grilleY, noseZ + 0.02), materials.alloy, false);
      }
      for (const side of [-1, 1]) rectLamp(side * halfW * 0.74, lampY + 0.02, lampZ, lampW * 0.66, 0.05, headParts);
      for (const side of [-1, 1]) {
        tailParts.push(box(lampW * 0.86, 0.05, 0.05, side * halfW * 0.6, tailLampY, tailLampZ));
        add(box(0.05, 0.16, L * 0.1, side * halfW * 0.5, H * 0.86, tailZ + L * 0.07), materials.carbon, false);
      }
      // Two-piece rear wing.
      add(box(halfW * 1.72, 0.04, L * 0.11, 0, H * 0.95, tailZ + L * 0.06), materials.carbon, false);
      add(box(halfW * 1.5, 0.035, L * 0.05, 0, H * 0.99, tailZ + L * 0.04), materials.carbon, false);
      break;
    }
    case 'car_gtr_nismo': {
      // Four round tail lamps, squared shoulders, NISMO red aero.
      for (const side of [-1, 1]) {
        rectLamp(side * halfW * 0.68, lampY + 0.02, lampZ, lampW * 0.72, 0.07, headParts);
        for (const dx of [0.34, 0.78]) {
          tailParts.push(cylinder(0.1, 0.1, 0.06, side * halfW * dx, tailLampY, tailLampZ, 'z'));
        }
        add(cylinder(0.065, 0.065, 0.1, side * halfW * 0.5, tailLampY - 0.16, tailZ + 0.05, 'z'), materials.alloy, false);
        add(cylinder(0.065, 0.065, 0.1, side * halfW * 0.68, tailLampY - 0.16, tailZ + 0.05, 'z'), materials.alloy, false);
      }
      add(box(halfW * 1.74, 0.04, L * 0.1, 0, H * 0.88, tailZ + L * 0.05), materials.carbon, false);
      // NISMO red sill and splitter accents.
      add(box(halfW * 1.88, 0.025, L * 0.13, 0, shape.ride * 0.86, noseZ - L * 0.06), materials.trim, false);
      break;
    }
    case 'car_gr_supra': {
      // Slim six-lens style lamps, double-bubble roof, ducktail, round twin exhausts.
      for (const side of [-1, 1]) {
        const x = side * halfW * 0.7;
        rectLamp(x, lampY + 0.03, lampZ, lampW * 0.6, 0.04, headParts);
        rectLamp(x + side * 0.02, lampY - 0.02, lampZ + 0.01, lampW * 0.42, 0.03, headParts);
        add(cylinder(0.07, 0.07, 0.1, side * halfW * 0.3, tailLampY - 0.14, tailZ + 0.04, 'z'), materials.alloy, false);
      }
      // Double bubble: two shallow domes on the roof.
      for (const side of [-1, 1]) add(box(d.baseHalfW * 0.5, 0.03, Math.abs(d.cabinFrontZ - d.cabinRearZ) * 0.42, side * d.baseHalfW * 0.34, d.roofY + 0.026, lerp(d.cabinRearZ, d.cabinFrontZ, 0.42)), materials.paint, false);
      // Ducktail.
      add(box(halfW * 1.5, 0.05, L * 0.07, 0, H * 0.73, tailZ + L * 0.04), materials.paint, false);
      for (const side of [-1, 1]) tailParts.push(box(lampW * 0.92, 0.055, 0.05, side * halfW * 0.6, tailLampY, tailLampZ));
      break;
    }
    case 'car_mustang_dark_horse': {
      // Tri-bar rear lamps, aggressive two-part grille, fixed wing.
      for (const side of [-1, 1]) {
        rectLamp(side * halfW * 0.72, lampY + 0.04, lampZ, lampW * 0.6, 0.06, headParts);
        for (let i = 0; i < 3; i++) {
          tailParts.push(box(lampW * 0.2, 0.11, 0.05, side * (halfW * 0.34 + i * lampW * 0.24), tailLampY, tailLampZ));
        }
        add(cylinder(0.075, 0.075, 0.1, side * halfW * 0.44, tailLampY - 0.16, tailZ + 0.04, 'z'), materials.alloy, false);
      }
      add(box(halfW * 1.5, H * 0.16, 0.06, 0, lerp(shape.ride + 0.1, noseTop, 0.62), noseZ - 0.01), materials.carbon, false);
      add(box(halfW * 1.7, H * 0.1, 0.06, 0, lerp(shape.ride + 0.04, noseTop, 0.3), noseZ - 0.01), materials.carbon, false);
      add(box(halfW * 1.6, 0.04, L * 0.09, 0, H * 0.84, tailZ + L * 0.05), materials.carbon, false);
      break;
    }
    case 'car_corvette_z06': {
      // Angular front with a wide centre intake, big side intakes, quad centre exhaust.
      add(box(halfW * 1.2, H * 0.22, 0.06, 0, lerp(shape.ride + 0.06, noseTop, 0.4), noseZ - 0.01), materials.carbon, false);
      for (const side of [-1, 1]) {
        rectLamp(side * halfW * 0.7, lampY + 0.03, lampZ, lampW * 0.72, 0.05, headParts);
        add(box(0.06, H * 0.3, L * 0.18, side * halfW * 0.99, H * 0.38, -L * 0.08), materials.carbon, false);
        tailParts.push(box(lampW * 0.86, 0.06, 0.05, side * halfW * 0.6, tailLampY, tailLampZ));
      }
      for (const x of [-0.24, -0.08, 0.08, 0.24]) add(cylinder(0.06, 0.06, 0.1, x, tailLampY - 0.16, tailZ + 0.04, 'z'), materials.alloy, false);
      add(box(halfW * 1.64, 0.04, L * 0.1, 0, H * 0.82, tailZ + L * 0.05), materials.carbon, false);
      break;
    }
    case 'car_r8_v10': {
      // The side blade is the R8's signature; angular LEDs and a rear grille.
      for (const side of [-1, 1]) {
        add(box(0.045, H * 0.4, L * 0.14, side * halfW * 1.0, H * 0.42, -L * 0.06), materials.carbon, false);
        rectLamp(side * halfW * 0.68, lampY + 0.02, lampZ, lampW * 0.8, 0.05, headParts);
        tailParts.push(box(lampW * 0.9, 0.05, 0.05, side * halfW * 0.6, tailLampY, tailLampZ));
        add(cylinder(0.07, 0.07, 0.1, side * halfW * 0.62, tailLampY - 0.14, tailZ + 0.04, 'z'), materials.alloy, false);
      }
      add(box(halfW * 1.5, H * 0.2, 0.05, 0, tailLampY - 0.02, tailZ + 0.03), materials.carbon, false);
      add(box(halfW * 1.1, H * 0.24, 0.06, 0, lerp(shape.ride + 0.06, noseTop, 0.4), noseZ - 0.01), materials.carbon, false);
      break;
    }
    case 'car_challenger_hellcat': {
      // Full-width grille with round quad headlamps, full-width tail panel, bonnet scoop.
      add(box(halfW * 1.72, H * 0.2, 0.06, 0, lerp(shape.ride + 0.1, noseTop, 0.56), noseZ - 0.01), materials.carbon, false);
      for (const side of [-1, 1]) {
        headParts.push(cylinder(0.11, 0.11, 0.06, side * halfW * 0.46, lampY + 0.05, lampZ - 0.01, 'z'));
        headParts.push(cylinder(0.09, 0.09, 0.06, side * halfW * 0.74, lampY + 0.05, lampZ - 0.01, 'z'));
        add(cylinder(0.08, 0.08, 0.11, side * halfW * 0.6, tailLampY - 0.2, tailZ + 0.04, 'z'), materials.alloy, false);
      }
      // Bonnet power bulge and scoop.
      add(box(halfW * 0.9, 0.07, L * 0.24, 0, noseTop + 0.02, noseZ - L * 0.22), materials.carbon, false);
      // Full-width tail lamp panel.
      tailParts.push(box(halfW * 1.66, 0.1, 0.05, 0, tailLampY, tailLampZ));
      add(box(halfW * 1.4, 0.04, L * 0.06, 0, H * 0.78, tailZ + L * 0.04), materials.carbon, false);
      break;
    }
    case 'car_thar_roxx': {
      // Round headlamps in a squared grille, upright screen, side-hinged rear door.
      add(box(halfW * 1.5, H * 0.24, 0.07, 0, lerp(shape.ride + 0.1, noseTop, 0.6), noseZ - 0.01), materials.carbon, false);
      for (const side of [-1, 1]) {
        headParts.push(cylinder(0.16, 0.16, 0.08, side * halfW * 0.62, lampY + 0.12, lampZ - 0.02, 'z'));
        tailParts.push(box(lampW * 0.5, 0.16, 0.06, side * halfW * 0.72, tailLampY + 0.02, tailLampZ));
      }
      // Grille bars.
      for (let i = 0; i < 5; i++) {
        add(box(0.05, H * 0.2, 0.04, -halfW * 0.6 + i * (halfW * 0.3), lerp(shape.ride + 0.1, noseTop, 0.6), noseZ + 0.02), materials.trim, false);
      }
      // Side-hinged rear door line and a spare wheel on the back.
      add(box(0.05, H * 0.5, 0.05, halfW * 0.2, H * 0.5, tailZ + 0.01), materials.trim, false);
      add(cylinder(d.wheelR * 0.92, d.wheelR * 0.92, 0.24, -halfW * 0.14, H * 0.46, tailZ - 0.14, 'z'), materials.rubber, false);
      add(cylinder(d.wheelR * 0.5, d.wheelR * 0.5, 0.26, -halfW * 0.14, H * 0.46, tailZ - 0.14, 'z'), materials.alloy, false);
      // Roof rails, as the five-door ROXX carries.
      for (const side of [-1, 1]) add(box(0.05, 0.05, L * 0.5, side * d.baseHalfW * 0.92, d.roofY + 0.05, 0), materials.trim, false);
      break;
    }
    case 'car_defender_octa': {
      // Squared body, signature rear spare wheel, contrast roof, flared arches.
      for (const side of [-1, 1]) {
        headParts.push(cylinder(0.15, 0.15, 0.07, side * halfW * 0.62, lampY + 0.1, lampZ - 0.02, 'z'));
        tailParts.push(box(lampW * 0.42, 0.2, 0.06, side * halfW * 0.74, tailLampY + 0.04, tailLampZ));
      }
      add(box(halfW * 1.6, H * 0.18, 0.07, 0, lerp(shape.ride + 0.1, noseTop, 0.52), noseZ - 0.01), materials.carbon, false);
      // Contrast roof panel.
      add(box(d.baseHalfW * 1.9, 0.05, Math.abs(d.cabinFrontZ - d.cabinRearZ) * 1.04, 0, d.roofY + 0.02, lerp(d.cabinRearZ, d.cabinFrontZ, 0.5)), materials.trim, false);
      // The spare wheel on the side-hinged rear door.
      add(cylinder(d.wheelR * 1.0, d.wheelR * 1.0, 0.3, 0, H * 0.5, tailZ - 0.18, 'z'), materials.rubber, false);
      add(cylinder(d.wheelR * 0.55, d.wheelR * 0.55, 0.32, 0, H * 0.5, tailZ - 0.18, 'z'), materials.alloy, false);
      // Roof-mounted light bar and the OCTA's wider arch flares.
      add(box(halfW * 1.1, 0.05, 0.08, 0, d.roofY + 0.07, d.cabinFrontZ - 0.06), materials.carbon, false);
      break;
    }
    default:
      break;
  }

  // Mirrors, on every car.
  for (const side of [-1, 1]) {
    const my = lerp(shape.ride * 2, d.roofY, 0.62);
    const mz = d.cabinFrontZ - 0.06;
    add(box(0.12, 0.07, 0.16, side * (d.baseHalfW + 0.12), my, mz), materials.trim, false);
    add(box(0.1, 0.03, 0.05, side * (d.baseHalfW + 0.04), my - 0.01, mz), materials.trim, false);
  }
}

/**
 * The hologram of a finished car, generated from that car's own geometry.
 *
 * The PRD is explicit that the hologram must not be a different car or a different
 * silhouette, so every mesh of the shaded model is reused here: the same geometry is
 * drawn as cyan wireframe lines with a faint translucent fill, under a scanning sweep.
 */
export interface Hologram {
  group: THREE.Group;
  /** Advance the scanning sweep; seconds. */
  update(dt: number): void;
  dispose(): void;
}

export function createHologram(model: RealCarModel, colour = 0x4fd8ff): Hologram {
  const group = new THREE.Group();
  group.name = `${model.id}_hologram`;
  const line = new THREE.LineBasicMaterial({ color: colour, transparent: true, opacity: 0.72, depthWrite: false });
  const fill = new THREE.MeshBasicMaterial({
    color: colour, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const geometries: THREE.BufferGeometry[] = [];
  model.root.updateMatrixWorld(true);
  // Walk the shaded model and reuse each mesh's own geometry and world transform.
  model.root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    if ((mesh as THREE.Mesh & { userData?: { hologram?: boolean } }).userData?.hologram) return;
    const wire = new THREE.WireframeGeometry(mesh.geometry);
    geometries.push(wire);
    const lines = new THREE.LineSegments(wire, line);
    lines.applyMatrix4(mesh.matrixWorld);
    group.add(lines);
    const ghost = new THREE.Mesh(mesh.geometry, fill);
    ghost.applyMatrix4(mesh.matrixWorld);
    ghost.renderOrder = 1;
    group.add(ghost);
  });

  // The scanning sweep: a bright band that travels up the car, plus the platform ring.
  const dim = model.dimensions;
  const sweepMaterial = new THREE.MeshBasicMaterial({
    color: 0xbdefff, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const sweep = new THREE.Mesh(new THREE.PlaneGeometry(dim.width * 2.1, 0.1).rotateX(-Math.PI / 2), sweepMaterial);
  sweep.position.y = 0.02;
  sweep.renderOrder = 2;
  group.add(sweep);
  const sweepGlow = new THREE.Mesh(new THREE.PlaneGeometry(dim.width * 2.1, 0.34).rotateX(-Math.PI / 2), sweepMaterial);
  sweepGlow.position.y = 0.02;
  sweepGlow.renderOrder = 2;
  group.add(sweepGlow);

  const top = dim.height * 1.25;
  let t = 0;
  return {
    group,
    update(dt: number) {
      t = (t + dt * 0.42) % 1;
      const y = 0.02 + t * top;
      sweep.position.y = y;
      sweepGlow.position.y = y;
    },
    dispose() {
      line.dispose();
      fill.dispose();
      sweepMaterial.dispose();
      sweep.geometry.dispose();
      sweepGlow.geometry.dispose();
      for (const g of geometries) g.dispose();
    },
  };
}

/** Frees every geometry and material a show car owns. */
export function disposeRealCarModel(model: RealCarModel): void {
  const seenGeometry = new Set<THREE.BufferGeometry>();
  const seenMaterial = new Set<THREE.Material>();
  model.root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh && !(object as THREE.LineSegments).isLineSegments) return;
    const geometry = (mesh as THREE.Mesh).geometry;
    if (geometry && !seenGeometry.has(geometry)) {
      seenGeometry.add(geometry);
      geometry.dispose();
    }
    const material = (mesh as THREE.Mesh).material;
    for (const m of Array.isArray(material) ? material : material ? [material] : []) {
      if (!seenMaterial.has(m)) {
        seenMaterial.add(m);
        const map = (m as THREE.MeshStandardMaterial).map;
        if (map) map.dispose();
        m.dispose();
      }
    }
  });
}
