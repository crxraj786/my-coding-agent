/**
 * The 15 real-car model roster — model metadata only.
 *
 * This file deliberately holds **no** gameplay tuning. There is no mass, top speed,
 * acceleration, grip, price, unlock or upgrade value here, because the 15-car PRD
 * ("model look upgrade only") forbids changing physics, economy, progression or save
 * data. The cars in this roster are shown in the model showroom; the six playable cars
 * of the game live in `config/vehicles.ts` and are untouched.
 *
 * Dimensions are real manufacturer figures, used only so each model is built at the
 * correct scale and in the correct proportions. Generation, trim and the official
 * source page used for each car are recorded on every entry, as section 6.2 and
 * section 9 of the PRD require.
 *
 * Local axes, matching the game's existing car models: +Z is forward, +X is the car's left.
 */

/** Stable asset ids, as the PRD requires (`car_revuelto`, `car_296_gtb`, ...). */
export type RealCarId =
  | 'car_revuelto'
  | 'car_296_gtb'
  | 'car_tourbillon'
  | 'car_750s'
  | 'car_911_gt3_rs'
  | 'car_m4_csl'
  | 'car_amg_gt_black'
  | 'car_gtr_nismo'
  | 'car_gr_supra'
  | 'car_mustang_dark_horse'
  | 'car_corvette_z06'
  | 'car_r8_v10'
  | 'car_challenger_hellcat'
  | 'car_thar_roxx'
  | 'car_defender_octa';

/** The seven body families these fifteen cars fall into, so proportions are shared sensibly. */
export type RealBodyFamily =
  | 'hyper_wedge'
  | 'midengine_super'
  | 'rear_engine_911'
  | 'front_engine_gt'
  | 'muscle_coupe'
  | 'sports_coupe'
  | 'offroad_suv';

/** Overall size in metres, for correct scale and proportions. */
export interface CarDimensions {
  length: number;
  /** Body width, mirrors excluded. */
  width: number;
  height: number;
  wheelbase: number;
}

/** One colour from the palette the PRD suggests for this car. */
export interface CarColour {
  name: string;
  /** Body paint. */
  body: number;
  /** Secondary tone used for sills, splitter, diffuser and roof where the model calls for it. */
  trim: number;
}

export interface RealCarModelSpec {
  id: RealCarId;
  /** Display name exactly as the PRD's authoritative roster gives it. */
  name: string;
  manufacturer: string;
  /** Class as written in the PRD roster. */
  modelClass: string;
  /** The exact generation and trim that this model is built to. PRD section 6.2. */
  generation: string;
  family: RealBodyFamily;
  dimensions: CarDimensions;
  /** Visual cues taken from the PRD roster and confirmed against the manufacturer source. */
  cues: string[];
  /** Suggested game palette from the PRD roster, first entry is the default. */
  colours: CarColour[];
  /** Which factory wheels the model is shown with. */
  wheel: 'y_spoke' | 'star' | 'multi_spoke' | 'twin_five' | 'forged' | 'beadlock';
  /** Recorded official/reference source used for the generation and dimensions. PRD section 9. */
  source: string;
  /** True when the dimensions above were confirmed online during this pass. */
  sourceVerified: boolean;
}

/**
 * The exact roster from section 1 of the PRD, in its order. Nothing is substituted or merged.
 */
export const REAL_CARS: readonly RealCarModelSpec[] = [
  {
    id: 'car_revuelto',
    name: 'Lamborghini Revuelto',
    manufacturer: 'Lamborghini',
    modelClass: 'Hypercar',
    generation: 'Revuelto (LB744), 2023 launch, 6.5 V12 HPEV, 2-door coupé',
    family: 'hyper_wedge',
    dimensions: { length: 4.947, width: 2.033, height: 1.16, wheelbase: 2.779 },
    cues: [
      'Sharp wedge nose with a low, wide stance',
      'Y-shaped daytime running lights, main lamps at their upper corners',
      'Deep side intakes behind the scissor doors',
      'Exposed rear engine bay under a low deck',
      'Y-shaped tail lamps with twin hexagonal exhausts between them',
      'Geometrically profiled active rear wing',
    ],
    colours: [
      { name: 'Arancio', body: 0xe8590a, trim: 0x14161b },
      { name: 'Pearl white', body: 0xeef1f4, trim: 0x1a1d23 },
      { name: 'Matte black', body: 0x1c1f26, trim: 0x0e1014 },
    ],
    wheel: 'y_spoke',
    source: 'lamborghini.com Revuelto model page and digital brochure 2026; dimensions from Lamborghini press material',
    sourceVerified: true,
  },
  {
    id: 'car_296_gtb',
    name: 'Ferrari 296 GTB',
    manufacturer: 'Ferrari',
    modelClass: 'Hybrid supercar',
    generation: '296 GTB, 2021–2025, mid-rear V6 plug-in hybrid berlinetta',
    family: 'midengine_super',
    dimensions: { length: 4.565, width: 1.958, height: 1.187, wheelbase: 2.6 },
    cues: [
      'Compact mid-engine berlinetta proportions',
      'Flowing curved surfaces rather than sharp creases',
      'Sculpted side intake ahead of the rear wheel',
      'Slim, wide lamp units at the front',
      'Clean, uncluttered rear treatment with a single light bar',
    ],
    colours: [
      { name: 'Rosso red', body: 0xd81423, trim: 0x16181d },
      { name: 'Silver', body: 0xb9c0c8, trim: 0x1a1d23 },
      { name: 'Deep metallic blue', body: 0x14335e, trim: 0x101319 },
    ],
    wheel: 'star',
    source: 'ferrari.com 296 GTB press release and technical specification (CS_296_GTB, official Ferrari press document)',
    sourceVerified: true,
  },
  {
    id: 'car_tourbillon',
    name: 'Bugatti Tourbillon',
    manufacturer: 'Bugatti',
    modelClass: 'Luxury hypercar',
    generation: 'Tourbillon, revealed June 2024, V16 hybrid hypercar',
    family: 'hyper_wedge',
    dimensions: { length: 4.671, width: 2.051, height: 1.189, wheelbase: 2.74 },
    cues: [
      'Low, very wide stance',
      'Signature horseshoe grille that every line originates from',
      'Central spine running from the nose over the roof',
      'C-shaped side profile framing the side intake',
      'Elegant continuous rear light signature, huge diffuser, four exhausts',
    ],
    colours: [
      { name: 'Deep blue', body: 0x12305c, trim: 0x0f1218 },
      { name: 'Silver', body: 0xc2c8ce, trim: 0x1b1f26 },
      { name: 'Black', body: 0x14171d, trim: 0x2a2118 },
    ],
    wheel: 'multi_spoke',
    source: 'newsroom.bugatti.com Tourbillon press release and technical specification, June 2024',
    sourceVerified: true,
  },
  {
    id: 'car_750s',
    name: 'McLaren 750S',
    manufacturer: 'McLaren',
    modelClass: 'Supercar',
    generation: '750S, 2023 launch, 4.0 twin-turbo V8, 2-door coupé',
    family: 'midengine_super',
    dimensions: { length: 4.569, width: 1.93, height: 1.196, wheelbase: 2.67 },
    cues: [
      'Cab-forward teardrop cabin',
      'Narrow headlight apertures set into the front fenders',
      'Large functional side intakes behind the doors',
      'Low nose with a deep front splitter',
      'Active rear spoiler between the tail lamps',
    ],
    colours: [
      { name: 'Papaya orange', body: 0xf26a12, trim: 0x15181e },
      { name: 'Silver', body: 0xbfc6cd, trim: 0x191d24 },
      { name: 'Dark graphite', body: 0x2b3138, trim: 0x101317 },
    ],
    wheel: 'forged',
    source: 'mclaren.com 750S model page; published 750S coupé specification 4569 x 1930 x 1196 mm, wheelbase 2670 mm',
    sourceVerified: true,
  },
  {
    id: 'car_911_gt3_rs',
    name: 'Porsche 911 GT3 RS',
    manufacturer: 'Porsche',
    modelClass: 'Track-focused sports car',
    generation: '911 GT3 RS, type 992, from 2022, 4.0 naturally aspirated flat six',
    family: 'rear_engine_911',
    dimensions: { length: 4.572, width: 1.9, height: 1.322, wheelbase: 2.457 },
    cues: [
      '911 roofline and rear-engine silhouette',
      'Very wide arches over a narrow cabin',
      'Large swan-neck rear wing, its upper edge above the roofline',
      'Front aero vents and louvred front fender tops',
      'Full-width rear light bar',
    ],
    colours: [
      { name: 'White', body: 0xf2f4f6, trim: 0xd0182a },
      { name: 'Racing green', body: 0x1c6b3a, trim: 0x111418 },
      { name: 'Grey', body: 0x7d848c, trim: 0xd0182a },
    ],
    wheel: 'forged',
    source: 'newsroom.porsche.com 911 GT3 RS (992) press kit and technical data; Porsche configurator technical data page',
    sourceVerified: true,
  },
  {
    id: 'car_m4_csl',
    name: 'BMW M4 CSL',
    manufacturer: 'BMW',
    modelClass: 'Performance coupe',
    generation: 'M4 CSL, G82, 2022–2024, limited production lightweight coupe',
    family: 'front_engine_gt',
    dimensions: { length: 4.794, width: 1.921, height: 1.386, wheelbase: 2.857 },
    cues: [
      'G82 coupe proportions with a long bonnet and compact rear deck',
      'Tall vertical BMW kidney grille',
      'Slim angular headlamps',
      'CSL lightweight aero: front splitter, small boot spoiler',
      'Rear lamps with a thin light signature',
    ],
    colours: [
      { name: 'Frozen grey', body: 0x6f757d, trim: 0xb02128 },
      { name: 'Black', body: 0x16191f, trim: 0xb02128 },
      { name: 'White', body: 0xeceff2, trim: 0xb02128 },
    ],
    wheel: 'twin_five',
    source: 'press.bmwgroup.com BMW M4 CSL media information 05/2022 (official BMW Group PressClub document T0386533EN)',
    sourceVerified: true,
  },
  {
    id: 'car_amg_gt_black',
    name: 'Mercedes-AMG GT Black Series',
    manufacturer: 'Mercedes-AMG',
    modelClass: 'Track supercar',
    generation: 'AMG GT Black Series, C190, 2021, flat-plane-crank V8 coupe',
    family: 'front_engine_gt',
    dimensions: { length: 4.551, width: 2.007, height: 1.284, wheelbase: 2.63 },
    cues: [
      'Long bonnet with the cabin set far back',
      'Very wide Panamericana grille with vertical slats',
      'Low roof and very wide fenders',
      'Adjustable front splitter',
      'Large two-piece rear wing',
    ],
    colours: [
      { name: 'Silver', body: 0xc4cad1, trim: 0x14171c },
      { name: 'Black', body: 0x13161b, trim: 0x14171c },
      { name: 'AMG yellow', body: 0xe8b40c, trim: 0x14171c },
    ],
    wheel: 'multi_spoke',
    source: 'media.mbusa.com 2021 Mercedes-AMG GT Black Series specifications (official Mercedes-Benz media release)',
    sourceVerified: true,
  },
  {
    id: 'car_gtr_nismo',
    name: 'Nissan GT-R NISMO',
    manufacturer: 'Nissan',
    modelClass: 'Street/track performance',
    generation: 'GT-R NISMO, R35, 2020–2024 final generation',
    family: 'front_engine_gt',
    dimensions: { length: 4.69, width: 1.895, height: 1.37, wheelbase: 2.78 },
    cues: [
      'Recognisable GT-R coupe shape with a muscular front',
      'Squared rear shoulders',
      'Signature round rear lamps, four of them',
      'NISMO red-accented aero: splitter, sills, rear wing',
      'Twin pipes on each side',
    ],
    colours: [
      { name: 'Gunmetal', body: 0x4a5058, trim: 0xc81820 },
      { name: 'White', body: 0xf0f2f4, trim: 0xc81820 },
      { name: 'Red', body: 0xc01820, trim: 0x1a1d22 },
    ],
    wheel: 'forged',
    source: 'global.nissannews.com 2020 Nissan GT-R NISMO release (official Nissan newsroom): 4690 x 1895 x 1370 mm, wheelbase 2780 mm',
    sourceVerified: true,
  },
  {
    id: 'car_gr_supra',
    name: 'Toyota GR Supra',
    manufacturer: 'Toyota',
    modelClass: 'Sports coupe',
    generation: 'GR Supra RZ (3.0 litre), A90 / J29, 2019–2026, 3-door liftback coupe',
    family: 'sports_coupe',
    dimensions: { length: 4.38, width: 1.865, height: 1.295, wheelbase: 2.47 },
    cues: [
      'Long bonnet with a compact cabin set rearwards',
      'Double-bubble roof',
      'Curved rear haunches over the rear wheels',
      'Distinctive slim front lamp shapes with six-lens clusters',
      'Integrated ducktail rear spoiler and round twin exhausts',
    ],
    colours: [
      { name: 'Electric blue', body: 0x1155c8, trim: 0x14171c },
      { name: 'White', body: 0xf1f3f5, trim: 0x14171c },
      { name: 'Yellow', body: 0xf2c40d, trim: 0x14171c },
      { name: 'Red', body: 0xcc1620, trim: 0x14171c },
    ],
    wheel: 'twin_five',
    source: 'global.toyota newsroom, new Supra premiere 2019 and TGR Supra releases 2024-2025 (official Toyota): 4380 x 1865 x 1295 mm (RZ), wheelbase 2470 mm',
    sourceVerified: true,
  },
  {
    id: 'car_mustang_dark_horse',
    name: 'Ford Mustang Dark Horse',
    manufacturer: 'Ford',
    modelClass: 'Muscle coupe',
    generation: 'Mustang Dark Horse, S650 seventh generation, 2024–, 5.0 V8 coupe',
    family: 'muscle_coupe',
    dimensions: { length: 4.82, width: 1.92, height: 1.4, wheelbase: 2.72 },
    cues: [
      'Long bonnet and fastback roofline',
      'Broad shoulders over the rear wheels',
      'Tri-bar rear lamps',
      'Aggressive front grille with large upper and lower openings',
      'Fixed rear wing on the Dark Horse',
    ],
    colours: [
      { name: 'Dark blue', body: 0x16305e, trim: 0xa9b2bd },
      { name: 'Black', body: 0x15181d, trim: 0xa9b2bd },
      { name: 'Racing red', body: 0xc4141f, trim: 0xa9b2bd },
    ],
    wheel: 'twin_five',
    source: 'Ford 2024 Mustang technical specifications brochure (S650, Dark Horse line); published S650 figures 189.8 x 75.6 x 55.1 in, wheelbase 107.1 in',
    sourceVerified: true,
  },
  {
    id: 'car_corvette_z06',
    name: 'Chevrolet Corvette Z06',
    manufacturer: 'Chevrolet',
    modelClass: 'Mid-engine sports car',
    generation: 'Corvette Z06, C8, 2023–, 5.5 flat-plane-crank V8, mid-engine',
    family: 'midengine_super',
    dimensions: { length: 4.688, width: 2.025, height: 1.235, wheelbase: 2.722 },
    cues: [
      'Low mid-engine proportions with the cabin pushed forward',
      'Angular front with a wide centre intake',
      'Large side cooling intakes behind the doors',
      'Wide rear haunches',
      'Quad centre exhaust and a rear wing',
    ],
    colours: [
      { name: 'Torch red', body: 0xd01a1f, trim: 0x16191e },
      { name: 'Pearl white', body: 0xf0f2f4, trim: 0x16191e },
      { name: 'Metallic grey', body: 0x70777f, trim: 0x16191e },
    ],
    wheel: 'star',
    source: 'news.chevrolet.com 2023 Corvette Z06 press release (official Chevrolet newsroom), exterior dimensions section',
    sourceVerified: true,
  },
  {
    id: 'car_r8_v10',
    name: 'Audi R8 V10 Performance',
    manufacturer: 'Audi',
    modelClass: 'Mid-engine supercar',
    generation: 'R8 V10 performance quattro Coupé (620 PS), type 4S facelift, 2019–2023',
    family: 'midengine_super',
    dimensions: { length: 4.429, width: 1.94, height: 1.236, wheelbase: 2.65 },
    cues: [
      'Low Audi R8 cabin with the signature side blade behind the door',
      'Wide rear stance',
      'Angular LED lighting front and rear',
      'Clean mid-engine proportions with a short front overhang',
      'Rear grille and diffuser with oval exhausts',
    ],
    colours: [
      { name: 'Nardo grey', body: 0x8f959c, trim: 0x1b1f25 },
      { name: 'Red', body: 0xc41a22, trim: 0x1b1f25 },
      { name: 'Blue', body: 0x1b4a86, trim: 0x1b1f25 },
    ],
    wheel: 'forged',
    source: 'press.audi.co.uk Audi R8 Coupé V10 performance quattro technical data (official Audi UK press document): 4429 x 1940 x 1236 mm, wheelbase 2650 mm',
    sourceVerified: true,
  },
  {
    id: 'car_challenger_hellcat',
    name: 'Dodge Challenger SRT Hellcat',
    manufacturer: 'Dodge',
    modelClass: 'Muscle car',
    generation: 'Challenger SRT Hellcat, LA facelift, 2015–2023, 6.2 supercharged V8',
    family: 'muscle_coupe',
    dimensions: { length: 5.018, width: 1.923, height: 1.416, wheelbase: 2.951 },
    cues: [
      'Wide retro-inspired coupe with a squared roofline',
      'Long bonnet with a power bulge and scoop',
      'Broad full-width grille with round quad headlamps',
      'Muscular rear with a full-width tail lamp panel',
      'Dual exhausts and a small boot spoiler',
    ],
    colours: [
      { name: 'Plum', body: 0x5b1f4e, trim: 0x16181d },
      { name: 'Black', body: 0x14171c, trim: 0x16181d },
      { name: 'Red', body: 0xc1161f, trim: 0x16181d },
      { name: 'Dark green', body: 0x1d3a2a, trim: 0x16181d },
    ],
    wheel: 'twin_five',
    source: 'media.fcanorthamerica.com 2015 Dodge Challenger SRT specifications (official FCA US media document): 197.5 in (5018) x 75.7 in (1923) x 55.7 in (1416) mm, wheelbase 116.17 in (2951) mm',
    sourceVerified: true,
  },
  {
    id: 'car_thar_roxx',
    name: 'Mahindra Thar ROXX',
    manufacturer: 'Mahindra',
    modelClass: 'Off-road SUV',
    generation: 'Thar ROXX, 5-door, from August 2024',
    family: 'offroad_suv',
    dimensions: { length: 4.428, width: 1.87, height: 1.923, wheelbase: 2.85 },
    cues: [
      'Five-door boxy SUV proportions',
      'Upright, near-vertical windshield',
      'Round headlamps in a squared grille',
      'Squared wheel arches and a high ride height',
      'Rugged tyres and a side-hinged rear door',
    ],
    colours: [
      { name: 'Red', body: 0xb31c22, trim: 0x17191e },
      { name: 'Deep green', body: 0x1d4128, trim: 0x17191e },
      { name: 'Black', body: 0x14171c, trim: 0x17191e },
      { name: 'White', body: 0xeef1f4, trim: 0x17191e },
    ],
    wheel: 'beadlock',
    source: 'auto.mahindra.com THAR ROXX brochure (official Mahindra document): 4428 x 1870 x 1923 mm, wheelbase 2850 mm',
    sourceVerified: true,
  },
  {
    id: 'car_defender_octa',
    name: 'Land Rover Defender OCTA',
    manufacturer: 'Land Rover',
    modelClass: 'Luxury off-road SUV',
    generation: 'Defender 110 OCTA (P635), 2025, 4.4 twin-turbo V8',
    family: 'offroad_suv',
    dimensions: { length: 5.003, width: 2.064, height: 1.995, wheelbase: 3.023 },
    cues: [
      'Upright Defender silhouette with a squared body',
      'Short overhangs and high ground clearance',
      'Flared arches over a wider track than the standard Defender',
      'Signature spare wheel mounted on the side-hinged rear door',
      'Robust stance with a contrast roof',
    ],
    colours: [
      { name: 'OCTA green', body: 0x4a5240, trim: 0x14171c },
      { name: 'Black', body: 0x15181d, trim: 0x14171c },
      { name: 'Silver', body: 0xb6bcc3, trim: 0x14171c },
      { name: 'Sand', body: 0xb9a583, trim: 0x14171c },
    ],
    wheel: 'beadlock',
    source: 'landrover.com Defender 110 OCTA (P635) manufacturer specification: 5003 x 2064 x 1995 mm, wheelbase 3023 mm',
    sourceVerified: true,
  },
];

export const REAL_CAR_IDS: readonly RealCarId[] = REAL_CARS.map((c) => c.id);

export function getRealCar(id: RealCarId): RealCarModelSpec {
  const found = REAL_CARS.find((c) => c.id === id);
  if (!found) throw new Error(`Unknown show car: ${id}`);
  return found;
}
