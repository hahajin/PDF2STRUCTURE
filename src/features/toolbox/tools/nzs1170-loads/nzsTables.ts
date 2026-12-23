// Reference tables for the NZS 1170 loads tool, transcribed from sheet "9_Ref_Tables" of
// NZS1170_Load_Methodology.xlsm. Status codes follow the workbook: V = verified against the
// standard, S = standard / commonly used value, C = confirm against the licensed standard.

export const STATUS_NOTE =
  'Status: V verified, S standard value, C confirm against the licensed standard. See the Notes tab.';

// ---- R1  AS/NZS 1170.0 Table 3.3: annual probability of exceedance (as recurrence interval R, years) ----

export const WORKING_LIVES = [
  'Less than 6 months', '5 years', '25 years', '50 years', '100 years or more',
] as const;
export type WorkingLife = (typeof WORKING_LIVES)[number];

export interface ReturnPeriods {
  wind: number; snow: number; eq: number;
  /** SLS1 recurrence interval, null where Table 3.3 gives none (IL1). */
  sls1: number | null;
}

type Il = 1 | 2 | 3 | 4;

const RP = (wind: number, snow: number, eq: number, sls1: number | null): ReturnPeriods =>
  ({ wind, snow, eq, sls1 });

/** Rows of Table 3.3; IL4 with a working life of 100 years or more needs a special study. */
const TABLE_3_3: Record<WorkingLife, Record<Il, ReturnPeriods | null>> = {
  'Less than 6 months': { 1: RP(25, 25, 25, null), 2: RP(100, 50, 100, 25), 3: RP(250, 100, 250, 25), 4: RP(1000, 250, 1000, 25) },
  '5 years': { 1: RP(25, 25, 25, null), 2: RP(250, 50, 250, 25), 3: RP(500, 100, 500, 25), 4: RP(1000, 250, 1000, 25) },
  '25 years': { 1: RP(50, 25, 50, null), 2: RP(250, 50, 250, 25), 3: RP(500, 100, 500, 25), 4: RP(1000, 250, 1000, 25) },
  '50 years': { 1: RP(100, 50, 100, null), 2: RP(500, 150, 500, 25), 3: RP(1000, 250, 1000, 25), 4: RP(2500, 500, 2500, 25) },
  '100 years or more': { 1: RP(250, 150, 250, null), 2: RP(1000, 250, 1000, 25), 3: RP(2500, 500, 2500, 25), 4: null },
};

export const workingLifeCategory = (years: number): WorkingLife =>
  years <= 0.5 ? WORKING_LIVES[0]
    : years <= 5 ? WORKING_LIVES[1]
      : years <= 25 ? WORKING_LIVES[2]
        : years <= 50 ? WORKING_LIVES[3]
          : WORKING_LIVES[4];

export const returnPeriods = (life: WorkingLife, il: number): ReturnPeriods | null =>
  TABLE_3_3[life][il as Il] ?? null;

// ---- R2 / R3  Wind: New Zealand regions, direction and terrain/height multipliers ----
// Two editions of AS/NZS 1170.2 are offered. 2021 has its own New Zealand regions NZ1-NZ4 and NZ tables
// (3.1(B), 3.2(B)); 2011 (regions A6, A7, W) is the edition cited by B1/VM1 2nd edition.
// The climate change multiplier Mc of the 2021 edition is 1.0 in New Zealand, so it is not an input.

export type WindStandard = '2021' | '2011';
export const WIND_STANDARDS: WindStandard[] = ['2021', '2011'];

export interface WindRegion {
  id: string; v25: number; v500: number;
  /** VR = a - b * R^-k for recurrence intervals that are not tabulated. */
  a: number; b: number; k: number;
  /** Tabulated VR by recurrence interval R. */
  table: Record<number, number>;
}

const nzRegion = (id: string, a: number, b: number, speeds: number[]): WindRegion => ({
  id, a, b, k: 0.1, v25: speeds[0], v500: speeds[4],
  table: Object.fromEntries([25, 50, 100, 250, 500, 1000, 2500].map((r, i) => [r, speeds[i]])),
});

const oldRegion = (id: string, v25: number, v500: number, a: number, b: number, k: number): WindRegion =>
  ({ id, v25, v500, a, b, k, table: { 25: v25, 500: v500 } });

const TC_2011: number[][] = [
  [0.99, 0.91, 0.87, 0.83, 0.75],
  [1.05, 0.91, 0.87, 0.83, 0.75],
  [1.12, 1.0, 0.915, 0.83, 0.75],
  [1.16, 1.05, 0.97, 0.89, 0.75],
  [1.19, 1.08, 1.01, 0.94, 0.75],
  [1.22, 1.12, 1.06, 1.0, 0.8],
  [1.24, 1.16, 1.1, 1.04, 0.85],
  [1.25, 1.18, 1.125, 1.07, 0.9],
  [1.27, 1.22, 1.17, 1.12, 0.98],
  [1.29, 1.24, 1.2, 1.16, 1.03],
  [1.31, 1.27, 1.24, 1.21, 1.11],
  [1.32, 1.29, 1.265, 1.24, 1.16],
];

const TC_2021: number[][] = [
  [0.97, 0.91, 0.87, 0.83, 0.75],
  [1.01, 0.91, 0.87, 0.83, 0.75],
  [1.08, 1.0, 0.92, 0.83, 0.75],
  [1.12, 1.05, 0.97, 0.89, 0.75],
  [1.14, 1.08, 1.01, 0.94, 0.75],
  [1.18, 1.12, 1.06, 1.0, 0.8],
  [1.21, 1.16, 1.1, 1.04, 0.85],
  [1.23, 1.18, 1.13, 1.07, 0.9],
  [1.27, 1.22, 1.17, 1.12, 0.98],
  [1.31, 1.24, 1.2, 1.16, 1.03],
  [1.36, 1.27, 1.24, 1.21, 1.11],
  [1.39, 1.29, 1.27, 1.24, 1.16],
];

export const TERRAIN_CATEGORIES = ['1', '2', '2.5', '3', '4'] as const;
export const MZCAT_HEIGHTS = [3, 5, 10, 15, 20, 30, 40, 50, 75, 100, 150, 200];

export interface WindEdition {
  regions: WindRegion[];
  /** Direction multipliers Md, order N, NE, E, SE, S, SW, W, NW. */
  md: Record<string, number[]>;
  /** Mz,cat: rows follow MZCAT_HEIGHTS, columns follow TERRAIN_CATEGORIES. */
  mzcat: number[][];
  defaultRegion: string;
  note: string;
}

export const WIND_EDITIONS: Record<WindStandard, WindEdition> = {
  '2021': {
    regions: [
      nzRegion('NZ1', 61, 30, [39, 41, 42, 44, 45, 46, 47]),
      nzRegion('NZ2', 61, 30, [39, 41, 42, 44, 45, 46, 47]),
      nzRegion('NZ3', 71, 34, [46, 48, 50, 51, 53, 54, 55]),
      nzRegion('NZ4', 63, 25, [45, 46, 47, 49, 50, 50, 52]),
    ],
    md: {
      NZ1: [0.9, 0.95, 0.95, 0.95, 0.9, 1, 1, 0.95],
      NZ2: [0.95, 0.9, 0.8, 0.9, 0.95, 1, 1, 1],
      NZ3: [1, 0.75, 0.75, 0.85, 0.95, 0.95, 0.9, 1],
      NZ4: [0.95, 0.75, 0.75, 0.75, 0.85, 0.95, 1, 1],
    },
    mzcat: TC_2021,
    defaultRegion: 'NZ2',
    note: 'AS/NZS 1170.2:2021, New Zealand regions NZ1-NZ4 (Figure 3.1(B)). B1/VM1 2nd ed. cites the 2011 edition, so agree the use of 2021 with the consent authority (alternative solution). Confirm the region and Mlee (lee zones) from the NZ maps.',
  },
  '2011': {
    regions: [
      oldRegion('A6', 37, 45, 67, 41, 0.1),
      oldRegion('A7', 37, 45, 67, 41, 0.1),
      oldRegion('W', 43, 51, 104, 70, 0.045),
    ],
    md: {
      A6: [0.85, 0.95, 1, 0.95, 0.85, 0.95, 1, 0.95],
      A7: [0.9, 0.9, 0.8, 0.9, 0.9, 0.9, 1, 1],
      W: [1, 0.95, 0.8, 0.9, 1, 1, 0.9, 0.95],
    },
    mzcat: TC_2011,
    defaultRegion: 'A6',
    note: 'AS/NZS 1170.2:2011, the edition cited by B1/VM1 2nd ed. A6, A7 and W are its New Zealand regions (A6 and A7 cover most of the country, A7 is a lee zone, W is the Wellington area).',
  },
};

// ---- R4  Area reduction factor Ka ----

/** Ka: 1.0 up to 10 m2, 0.9 at 25 m2, 0.8 at 100 m2 and above, linear between. */
export function areaReduction(area: number): number {
  if (area <= 10) return 1;
  if (area <= 25) return 1 + ((0.9 - 1) * (area - 10)) / (25 - 10);
  if (area <= 100) return 0.9 + ((0.8 - 0.9) * (area - 25)) / (100 - 25);
  return 0.8;
}

// ---- R5  External pressure coefficients, enclosed rectangular building, roof pitch < 10 deg ----

export interface RoofZoneDef {
  name: string;
  /** Zone limits from the windward edge, in multiples of h (to >= 99 means "to the end"). */
  from: number; to: number;
  /** Cp,e for h/d <= 0.5 (case A, case B) and for h/d >= 1.0 (case A, case B). */
  lowA: number; lowB: number; highA: number; highB: number;
}

export const ROOF_ZONES: RoofZoneDef[] = [
  { name: 'Roof zone 1', from: 0, to: 0.5, lowA: -0.9, lowB: -0.4, highA: -1.3, highB: -0.6 },
  { name: 'Roof zone 2', from: 0.5, to: 1, lowA: -0.9, lowB: -0.4, highA: -1.3, highB: -0.6 },
  { name: 'Roof zone 3', from: 1, to: 2, lowA: -0.5, lowB: 0, highA: -0.7, highB: -0.3 },
  { name: 'Roof zone 4', from: 2, to: 3, lowA: -0.3, lowB: 0.1, highA: -0.7, highB: -0.3 },
  { name: 'Roof zone 5', from: 3, to: 99, lowA: -0.2, lowB: 0.2, highA: -0.7, highB: -0.3 },
];

export const CPE_WINDWARD = 0.8;
export const CPE_LEEWARD = { d1: -0.5, d2: -0.3, d4: -0.2 };
export const SIDE_WALL_ZONES = [
  { name: '0 - 1h', cpe: -0.65 },
  { name: '1h - 2h', cpe: -0.5 },
  { name: '2h - 3h', cpe: -0.3 },
  { name: '> 3h', cpe: -0.2 },
];

/** Leeward wall Cp,e from d/b (linear interpolation between -0.5, -0.3 and -0.2). */
export function leewardCpe(dOverB: number): number {
  if (dOverB <= 1) return CPE_LEEWARD.d1;
  if (dOverB <= 2) return CPE_LEEWARD.d1 + (CPE_LEEWARD.d2 - CPE_LEEWARD.d1) * (dOverB - 1);
  if (dOverB <= 4) return CPE_LEEWARD.d2 + ((CPE_LEEWARD.d4 - CPE_LEEWARD.d2) * (dOverB - 2)) / 2;
  return CPE_LEEWARD.d4;
}

// ---- R6  Other wind factors: defaults (user-adjustable) ----

export const WIND_DEFAULTS = {
  rho: 1.2, cdyn: 1, kceWalls: 0.9, kceRoof: 0.8, kceComp: 1, kci: 1, kp: 1,
  cpiPlus: 0.2, cpiMinus: -0.3,
};

export const KL_ZONES = [
  { name: 'None (1.0)', kl: 1 },
  { name: 'Wall edge (1.5)', kl: 1.5 },
  { name: 'Roof edge (2.0)', kl: 2 },
  { name: 'Roof corner (3.0)', kl: 3 },
];
export const KL_WALL_SMALL = 1.5;
export const KL_ROOF_EDGE = 2;
export const KL_ROOF_CORNER = 3;
export const KL_WALL_EDGE_LOW = 2; // side wall near windward edge, h/min(b,d) < 1
export const KL_WALL_EDGE_HIGH = 3;

/** Parapet reduction factor Kr (Table 5.7), h < 25 m: hp/h versus Kr. */
export const KR_TABLE: [number, number][] = [[0.07, 1], [0.1, 0.8], [0.2, 0.5]];
export function parapetKr(hpOverH: number): number {
  if (hpOverH <= KR_TABLE[0][0]) return 1;
  for (let i = 1; i < KR_TABLE.length; i++) {
    const [x0, y0] = KR_TABLE[i - 1];
    const [x1, y1] = KR_TABLE[i];
    if (hpOverH <= x1) return y0 + ((y1 - y0) * (hpOverH - x0)) / (x1 - x0);
  }
  return KR_TABLE[KR_TABLE.length - 1][1];
}

// ---- R7  Snow (AS/NZS 1170.3:2003 + Amd 1 as modified by B1/VM1) ----

export const SNOW = {
  kpUls150: 1.25, kpSls25: 0.84, minSgN4N5: 0.9, balancedOnlyBelow: 0.75, roofQ: 0.25, mu1: 0.7,
};

export interface SnowRegion { id: string; hMin: number; hMax: number; k: number; h0: number }
/** sg = kp * k * (h - h0) / 1000 for N1 to N3. N4 and N5 need sg entered by hand. */
export const SNOW_REGIONS: SnowRegion[] = [
  { id: 'N1', hMin: 400, hMax: 1200, k: 2, h0: 250 },
  { id: 'N2', hMin: 200, hMax: 900, k: 2, h0: 150 },
  { id: 'N3', hMin: 150, hMax: 900, k: 3, h0: 150 },
];
export const SNOW_REGION_OPTIONS = ['None', 'N1', 'N2', 'N3', 'N4', 'N5'];

// ---- R8  Seismic (NZS 1170.5:2004 as modified by B1/VM1 2nd ed.) ----

export const SUBSOIL_CLASSES = ['A', 'B', 'C', 'D', 'E'] as const;
export type SubsoilClass = (typeof SUBSOIL_CLASSES)[number];

/** Ch(0) at T = 0 by site subsoil class. */
export const CH0: Record<SubsoilClass, number> = { A: 1, B: 1, C: 1.33, D: 1.12, E: 1.12 };

/** Spectral shape factor Ch(T), equivalent static method (NZS 1170.5 Table 3.1 / Cl C3.1). */
export function chEsm(cls: SubsoilClass, t: number): number {
  switch (cls) {
    case 'A':
    case 'B':
      if (t < 0.4) return 1.89;
      if (t <= 1.5) return Math.min(1.89, 1.6 * (0.5 / t) ** 0.75);
      if (t <= 3) return 1.05 / t;
      return 3.15 / t ** 2;
    case 'C':
      if (t < 0.4) return 2.36;
      if (t <= 1.5) return Math.min(2.36, 2 * (0.5 / t) ** 0.75);
      if (t <= 3) return 1.32 / t;
      return 3.96 / t ** 2;
    case 'D':
      if (t < 0.56) return 3;
      if (t <= 1.5) return Math.min(3, 2.4 * (0.75 / t) ** 0.75);
      if (t <= 3) return 2.14 / t;
      return 6.42 / t ** 2;
    default:
      if (t < 1) return 3;
      if (t <= 1.5) return 3 / t ** 0.75;
      if (t <= 3) return 3.32 / t;
      return 9.96 / t ** 2;
  }
}

/** Return period factor R (Table 3.5), keyed by recurrence interval in years. */
export const RETURN_PERIOD_FACTOR: Record<number, number> = {
  20: 0.2, 25: 0.25, 50: 0.35, 100: 0.5, 250: 0.75, 500: 1, 1000: 1.3, 2500: 1.8,
};

/** Cph by part ductility mu_p (Table C8.3), linear between rows. */
export const CPH_TABLE: [number, number][] = [
  [1, 1], [1.25, 0.85], [1.5, 0.75], [1.75, 0.65], [2, 0.55], [3, 0.45], [6, 0.45],
];

export const STRUCTURE_TYPES: { name: string; kt: number }[] = [
  { name: 'Concrete moment-resisting frame', kt: 0.075 },
  { name: 'Steel moment-resisting frame', kt: 0.085 },
  { name: 'Eccentrically braced steel frame', kt: 0.06 },
  { name: 'Other structure (walls, braced frames, tilt panels)', kt: 0.05 },
];

export const SEISMIC = {
  maxZR: 0.7,
  spSls: 0.7,
  driftUls: 0.025,
  driftSls: 0.01,
  maxPartCoeff: 3.6,
  minKmuPeriod: 0.4,
  psiERoof: 0,
};

/** Hazard factor Z, verified entries only (NZS 1170.5 Table 3.3; Canterbury per B1/VM1). */
export const Z_PRESETS: { name: string; z: number }[] = [
  { name: 'Auckland', z: 0.13 },
  { name: 'Manukau / Pukekohe / Warkworth / Waiuku', z: 0.13 },
  { name: 'Waihi', z: 0.18 },
  { name: 'Putaruru', z: 0.21 },
  { name: 'Wanganui', z: 0.25 },
  { name: 'Dunedin / Oamaru / Balclutha', z: 0.13 },
  { name: 'Darfield', z: 0.3 },
  { name: 'Eastbourne - Point Howard', z: 0.4 },
  { name: 'Christchurch / Akaroa (Canterbury minimum)', z: 0.3 },
];

// ---- R9  AS/NZS 1170.0 Table 4.1 combination factors ----

export interface Psi { psiS: number; psiL: number; psiC: number; psiE: number }
export const PSI_TABLE: Record<string, Psi> = {
  'Residential and domestic': { psiS: 0.7, psiL: 0.4, psiC: 0.4, psiE: 0.3 },
  Offices: { psiS: 0.7, psiL: 0.4, psiC: 0.4, psiE: 0.3 },
  Parking: { psiS: 0.7, psiL: 0.4, psiC: 0.4, psiE: 0.3 },
  Retail: { psiS: 0.7, psiL: 0.4, psiC: 0.4, psiE: 0.3 },
  Storage: { psiS: 1, psiL: 0.6, psiC: 0.6, psiE: 0.6 },
  Other: { psiS: 1, psiL: 0.6, psiC: 0.6, psiE: 0.6 },
  'Roofs used for floor type activities (see AS/NZS 1170.1)': { psiS: 0.7, psiL: 0.4, psiC: 0.4, psiE: 0.3 },
  'All other roofs': { psiS: 0.7, psiL: 0, psiC: 0, psiE: 0 },
};
/** AS/NZS 1170.1 Table 3.1 uniformly distributed imposed floor actions (kPa), typical rows. */
export const IMPOSED_Q: Record<string, number> = {
  'Residential and domestic': 1.5, Offices: 3, Parking: 2.5, Retail: 4, Storage: 5, Other: 5,
};
/** AS/NZS 1170.1 Table 3.2 roofs (B1/VM1: 0.25 kPa for other roofs). */
export const ROOF_Q: Record<string, number> = {
  'Roofs used for floor type activities (see AS/NZS 1170.1)': 1.5, 'All other roofs': 0.25,
};

export const OCCUPANCY_OPTIONS = [
  'Residential and domestic', 'Offices', 'Parking', 'Retail', 'Storage', 'Other',
];
export const ROOF_USE_OPTIONS = [
  'Roofs used for floor type activities (see AS/NZS 1170.1)', 'All other roofs',
];

export const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
