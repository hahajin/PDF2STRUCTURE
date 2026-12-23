// NZS 1170 load calculations for a multi-storey building on a polygon plan with a flat or
// low-pitched roof (pitch < 10 deg), following the editions cited by the Building Code
// Verification Method B1/VM1: AS/NZS 1170.0, 1170.1, 1170.2 (2021 NZ or 2011), 1170.3 and NZS 1170.5:2004.
// Based on NZS1170_Load_Methodology.xlsm, extended with per-level gravity, wind and earthquake.
// Levels are listed bottom to top; the last level is the roof. The ground floor is taken as
// slab-on-grade and is not a level. Pure functions: numbers in, numbers out.

import {
  CH0, COMPASS, CPE_WINDWARD, CPH_TABLE, KL_ROOF_CORNER, KL_ROOF_EDGE, KL_WALL_EDGE_HIGH,
  KL_WALL_EDGE_LOW, KL_WALL_SMALL, MZCAT_HEIGHTS, PSI_TABLE, RETURN_PERIOD_FACTOR,
  IMPOSED_Q, ROOF_Q, ROOF_ZONES, SEISMIC, SIDE_WALL_ZONES, SNOW, SNOW_REGIONS, STRUCTURE_TYPES, SUBSOIL_CLASSES,
  TERRAIN_CATEGORIES, WIND_EDITIONS, areaReduction, chEsm, leewardCpe, parapetKr, returnPeriods,
  workingLifeCategory, type Psi, type ReturnPeriods, type SubsoilClass,
type WindStandard, type WindRegion, } from './nzsTables.ts';
import { computeItem, type ItemContext, type ItemInput, type ItemResult } from './nzsItemCalc.ts';
import { planProps, type PlanProps, type Point } from './nzsGeometry.ts';

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

export interface DirectionInput {
  tc: string; md: number | null; ms: number; hillH: number; lu: number; x: number; upwind: boolean; mlee: number;
}

export interface WindFactors {
  rho: number; cdyn: number; kceWalls: number; kceRoof: number; kceComp: number; kci: number; kp: number;
  cpiPlus: number; cpiMinus: number;
}

/** Floor: inside the site outline. Void: an opening in it. Outrigger: floor beyond the outline. */
export type ZoneKind = 'Floor' | 'Void' | 'Outrigger';
export const ZONE_KINDS: ZoneKind[] = ['Floor', 'Void', 'Outrigger'];

/** One part of a level with its own use and loads. */
export interface ZoneInput {
  name: string; kind: ZoneKind;
  /** Occupancy (ignored on the roof, which uses the roof use). */
  use: string;
  /** m2; null on one floor zone = the plan area left after the voids and other floor zones. */
  area: number | null;
  slabT: number; sdl: number; roofG: number; partition: number;
  /** Imposed load (kPa); null = AS/NZS 1170.1 value for the use. */
  q: number | null;
}

export interface LevelInput {
  name: string;
  /** Storey height below this level (m). */
  height: number;
  zones: ZoneInput[];
  /** null = plan outline perimeter / overall width. */
  wallLength: number | null;
  wallKpa: number; other: number;
  /** Overall width facing wind along X / along Y at this level (m); null = plan outline. */
  widthX: number | null; widthY: number | null;
}

export interface NzsInput {
  altitude: number; vertices: Point[]; levels: LevelInput[]; minLateral: number; pitch: number; hn: number | null;
  il: number; life: number; roofUse: string;
  rhoC: number;
  windStd: WindStandard; region: string; dirs: DirectionInput[]; factors: WindFactors;
  wallArea: number; sealed: boolean; cpiPlusOv: number | null; cpiMinusOv: number | null; parapet: number;
  snowRegion: string; ce: number; sgUlsOv: number | null; sgSlsOv: number | null; muOv: number | null;
  subsoil: SubsoilClass; Z: number; dist: number; mu: number; structure: string;
  t1Ov: number | null;
  items: ItemInput[];
}

// ---------------------------------------------------------------------------
// Result
// ---------------------------------------------------------------------------

export interface CriteriaResult {
  lifeCategory: string; rp: ReturnPeriods;
  windUlsText: string; windSlsText: string; snowText: string; eqText: string;
}

export interface DirectionResult {
  name: string; md: number; mzcat: number; f: number; l1: number; mh: number; mt: number;
  vUls: number; vSls: number | null;
}

export interface WallRow {
  name: string; zone: string; cpe: number; area: number; ka: number; kce: number; kl: number;
  cshp: number; pUls: number; pSls: number | null;
}

export interface RoofRow {
  name: string; range: string; applies: boolean; cpA: number; cpB: number; ka: number; kce: number;
  cshpA: number; cshpB: number;
  pUlsA: number; pUlsB: number; pSlsA: number | null; pSlsB: number | null;
}

export interface WindCase {
  title: string; b: number; d: number; hOverD: number; dOverB: number; t: number;
  walls: WallRow[]; roof: RoofRow[];
  forceUls: number; forceSls: number | null;
}

export interface CladdingRow {
  name: string; cpe: number; ka: number; kl: number; cpeKl: number;
  extUls: number; extSls: number | null;
  netUlsPlus: number; netUlsMinus: number; netSlsPlus: number | null; netSlsMinus: number | null;
  basis: string;
}

export interface InteriorRow {
  name: string; cpiSpace: number; cpiOther: number; net: number; pUls: number; pSls: number | null; basis: string;
}

export interface LocalRoofRow {
  name: string; cpe: number; area: number; ka: number; kl: number; kr: number; klEff: number;
  cpeKl: number; pUls: number; pSls: number | null; note: string;
}

export interface WindAxis {
  width: number; depth: number; cpeLee: number; pWindward: number; pLeeward: number;
  force: number; forceSls: number | null; shear: number; moment: number;
}

export interface WindLevel {
  name: string; z: number; trib: number; mzcat: number; v: number; q: number; x: WindAxis; y: WindAxis;
}

/** Base totals for wind along one axis. */
export interface WindTotals { shear: number; shearSls: number | null; moment: number }

export interface WindResult {
  region: string; vrUls: number; vrSls: number | null;
  levels: WindLevel[]; x: WindTotals; y: WindTotals; roofUpliftKn: number;
  heightUsed: number; dirs: DirectionResult[];
  vdesUls: number; vdesSls: number | null; qUls: number; qSls: number | null;
  cases: [WindCase, WindCase];
  forceUls: number; forceSls: number | null; upliftUls: number; downUls: number;
  aWall: number; aRoof: number;
  envelope: { name: string; suction: number; pressure: number }[];
  roofSuction: number; roofPressure: number; leewardGov: number;
  cladding: CladdingRow[]; interior: InteriorRow[]; localRoof: LocalRoofRow[];
  cladOut: number; cladIn: number;
}

export interface SnowResult {
  region: string; kpUls: number; kpSls: number; applicability: string;
  sgUlsRaw: number; sgUls: number; sgSls: number; mu: number; ce: number;
  sUls: number; sSls: number; totalUls: number; totalSls: number; loadCases: string; concentrated: number;
}

export interface SeismicColumn {
  R: number; ch: number; zr: number; n: number; c: number; mu: number; kmu: number; sp: number;
  cd: number; cdMin: number; cdDesign: number;
}

export interface SeismicLevel {
  name: string; z: number; G: number; psiE: number; Q: number; W: number;
  force: number; shear: number; moment: number; torsionX: number; torsionY: number;
}

export interface SeismicResult {
  ru: number; rs: number | null; subsoil: SubsoilClass; z: number; ch0: number; zRu: number; zRs: number | null;
  kt: number; t1Approx: number; t1: number; tForKmu: number;
  uls: SeismicColumn; sls: SeismicColumn | null;
  groups: { group: string; weight: number; share: number }[];
  levels: SeismicLevel[];
  baseMoment: number; wt: number; vUls: number; vSls: number | null; ft: number;
  eccX: number; eccY: number; driftUls: number; driftSls: number;
  governing: 'EARTHQUAKE' | 'WIND'; windForce: number;
  spectrum: { t: number; ch: number; c: number; cd: number }[];
  c0: number;
}

export interface GravityZone {
  name: string; kind: ZoneKind; use: string; area: number; q: number;
  slab: number; roof: number; sdl: number; partition: number; G: number; Q: number;
}

export interface GravityLevel {
  name: string; isRoof: boolean; z: number; wallLength: number; trib: number;
  zones: GravityZone[];
  /** Loaded area: floor zones plus outriggers (m2). */
  area: number; voidArea: number; outriggerArea: number;
  slabKpa: number; q: number;
  /** Q-weighted combination factors of the zones. */
  psiE: number; psiC: number;
  slab: number; roof: number; sdl: number; wall: number; partition: number; other: number;
  G: number; Q: number; uls: number; seismic: number;
  /** Totals of this level and all levels above (kN). */
  cumG: number; cumQ: number; cumUls: number;
}

export interface GravityResult {
  roofArea: number; perimeter: number;
  levels: GravityLevel[]; floorArea: number; totalG: number; totalQ: number;
  /** Lower half of the ground-storey external walls, carried straight to the ground (kN). */
  groundWall: number;
  roofGkpa: number; roofQkpa: number;
}

export interface ComboResult {
  floorUse: string; psiFloor: Psi; psiRoof: Psi;
  roof: { label: string; value: number; note?: string }[];
  roofDown: number; roofUplift: number;
}

export interface CheckRow { text: string; result: string; ok: boolean; comment: string }

export interface LateralRow {
  name: string; windX: number; windY: number; eq: number; minimum: number; governingX: string; governingY: string;
}

export interface NzsResult {
  lateral: LateralRow[];
  items: ItemResult[]; plan: PlanProps; h: number; L: number; B: number;
  hn: number; criteria: CriteriaResult;
  gravity: GravityResult; wind: WindResult; snow: SnowResult; seismic: SeismicResult;
  combos: ComboResult; checks: CheckRow[];
}

export interface NzsError { error: string }
export const isNzsError = (v: NzsResult | NzsError): v is NzsError => 'error' in v;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const apoe = (r: number | null) => (r === null ? 'n/a' : `1/${r}`);

/** Wall self-weight in kPa from panel thickness (mm) and concrete density (kN/m3). */
export const panelWeight = (tMm: number, rhoC: number) => (tMm / 1000) * rhoC;

function vrFor(region: WindRegion, r: number | null): number | null {
  if (r === null) return null;
  if (region.table[r] !== undefined) return region.table[r];
  return region.a - region.b * r ** -region.k;
}

function interpolateTable(table: [number, number][], x: number): number {
  const v = clamp(x, table[0][0], table[table.length - 1][0]);
  for (let i = 1; i < table.length; i++) {
    const [x0, y0] = table[i - 1];
    const [x1, y1] = table[i];
    if (v <= x1) return x1 === x0 ? y1 : y0 + ((y1 - y0) * (v - x0)) / (x1 - x0);
  }
  return table[table.length - 1][1];
}

/** N(T,D) near-fault factor (NZS 1170.5 Cl 3.1.6), only for R > 0.75. */
function nearFault(r: number, t: number, distKm: number): number {
  if (r <= 0.75 || distKm > 20) return 1;
  const nMax = t <= 1.5 ? 1 : t >= 5 ? 1.72 : t <= 4 ? 0.24 * t + 0.64 : 0.12 * t + 1.12;
  return distKm <= 2 ? nMax : 1 + ((nMax - 1) * (20 - distKm)) / 18;
}

function kMu(cls: SubsoilClass, mu: number, tK: number): number {
  if (cls === 'E') return tK >= 1 || mu < 1.5 ? mu : (mu - 1.5) * tK + 1.5;
  return tK >= 0.7 ? mu : ((mu - 1) * tK) / 0.7 + 1;
}

const spUls = (mu: number) => Math.max(0.7, 1.3 - 0.3 * mu);

function cdColumn(
  cls: SubsoilClass, z: number, r: number, mu: number, sp: number, t: number, dist: number, tK: number,
): SeismicColumn {
  const ch = chEsm(cls, t);
  const zr = Math.min(z * r, SEISMIC.maxZR);
  const n = nearFault(r, t, dist);
  const c = ch * zr * n;
  const kmu = kMu(cls, mu, tK);
  const cd = (c * sp) / kmu;
  const cdMin = Math.max((z / 20 + 0.02) * r, 0.03 * r);
  return { R: r, ch, zr, n, c, mu, kmu, sp, cd, cdMin, cdDesign: Math.max(cd, cdMin) };
}

// ---------------------------------------------------------------------------
// Main calculation
// ---------------------------------------------------------------------------

export function computeLoads(inp: NzsInput): NzsResult | NzsError {
  const plan = planProps(inp.vertices);
  if (typeof plan === 'string') return { error: plan };
  if (!inp.levels.length) return { error: 'Add at least one level (Site & criteria tab).' };
  if (inp.levels.some((l) => !(l.height > 0))) return { error: 'Every level needs a storey height above zero.' };
  if (inp.levels.some((l) => [l.widthX, l.widthY].some((v) => v !== null && !(v > 0)))) {
    return { error: 'Level width overrides must be above zero (or blank).' };
  }
  let z = 0;
  const elev = inp.levels.map((l) => (z += l.height));
  const h = z;
  // The wind tables take an equivalent rectangle: the overall dimensions of the outline.
  const L = Math.max(plan.dx, plan.dy);
  const B = Math.min(plan.dx, plan.dy);
  if (![1, 2, 3, 4].includes(inp.il)) return { error: 'Importance level must be 1, 2, 3 or 4.' };
  if (!(inp.life > 0)) return { error: 'Enter a design working life above zero.' };

  const lifeCat = workingLifeCategory(inp.life);
  const rp = returnPeriods(lifeCat, inp.il);
  if (!rp) return { error: 'AS/NZS 1170.0 Table 3.3: importance level 4 with a 100 year life needs a special study.' };

  const edition = WIND_EDITIONS[inp.windStd];
  const region = edition.regions.find((r) => r.id === inp.region);
  if (!region) return { error: 'Select a wind region.' };
  if (RETURN_PERIOD_FACTOR[rp.eq] === undefined) return { error: 'No NZS 1170.5 return period factor for this importance level.' };
  if (!SUBSOIL_CLASSES.includes(inp.subsoil)) return { error: 'Select a subsoil class.' };

  const hn = inp.hn ?? h;
  // Zone areas by level; a blank floor zone takes what is left of the plan outline.
  const zoneAreas: number[][] = [];
  for (const l of inp.levels) {
    if (l.zones.some((q) => q.area !== null && q.area < 0)) return { error: `${l.name}: zone areas cannot be negative.` };
    const balance = l.zones.filter((q) => q.kind === 'Floor' && q.area === null);
    if (balance.length > 1) return { error: `${l.name}: only one floor zone can have a blank area (Gravity tab).` };
    const taken = l.zones.reduce((s, q) => s + (q.kind === 'Outrigger' ? 0 : q.area ?? 0), 0);
    if (balance.length && taken > plan.area + 1e-6) {
      return { error: `${l.name}: voids and floor zones exceed the plan outline area (Gravity tab).` };
    }
    zoneAreas.push(l.zones.map((q) => q.area ?? (q.kind === 'Floor' ? Math.max(0, plan.area - taken) : 0)));
  }
  const loadedArea = (i: number) =>
    zoneAreas[i].reduce((s, a, k) => s + (inp.levels[i].zones[k].kind === 'Void' ? 0 : a), 0);
  const roofArea = loadedArea(inp.levels.length - 1);
  const perimeter = plan.perimeter;
  const fac = inp.factors;
  const floorUses = inp.levels.slice(0, -1).flatMap((l) => l.zones.filter((q) => q.kind !== 'Void').map((q) => q.use));
  // Combination factors shown for the most demanding floor use in the building.
  const floorUse = floorUses.reduce(
    (a, u) => ((PSI_TABLE[u]?.psiC ?? 0) > (PSI_TABLE[a]?.psiC ?? 0) ? u : a), floorUses[0] ?? 'Offices');
  const psiFloor = PSI_TABLE[floorUse] ?? PSI_TABLE.Offices;
  const psiRoof = PSI_TABLE[inp.roofUse] ?? PSI_TABLE['All other roofs'];

  const criteria: CriteriaResult = {
    lifeCategory: lifeCat, rp,
    windUlsText: apoe(rp.wind), windSlsText: apoe(rp.sls1), snowText: apoe(rp.snow), eqText: apoe(rp.eq),
  };

  // ---- Wind: overall --------------------------------------------------------
  const vrUls = vrFor(region, rp.wind) as number;
  const vrSls = vrFor(region, rp.sls1);

  const zH = clamp(h, 3, 200);

  const mzAt = (height: number, tc: string) => {
    const col = Math.max(0, TERRAIN_CATEGORIES.indexOf(tc as (typeof TERRAIN_CATEGORIES)[number]));
    const zz = clamp(height, 3, 200);
    let i = 0;
    MZCAT_HEIGHTS.forEach((hh, k) => { if (hh <= zz) i = k; });
    const j = Math.min(i + 1, MZCAT_HEIGHTS.length - 1);
    const t = j === i ? 0 : (zz - MZCAT_HEIGHTS[i]) / (MZCAT_HEIGHTS[j] - MZCAT_HEIGHTS[i]);
    return edition.mzcat[i][col] + t * (edition.mzcat[j][col] - edition.mzcat[i][col]);
  };
  const mdDefault = edition.md[region.id];
  const dirAt = (d: DirectionInput, i: number, height: number): DirectionResult => {
    const mz = mzAt(height, d.tc);
    const md = d.md ?? mdDefault[i];
    const f = d.lu > 0 ? d.hillH / (2 * d.lu) : 0;
    const l1 = Math.max(0.36 * d.lu, 0.4 * d.hillH);
    const l2 = (d.upwind ? 4 : 10) * l1;
    let mh = 1;
    if (!(d.hillH <= 0 || l2 <= 0 || f < 0.05)) {
      mh = f <= 0.45
        ? 1 + (d.hillH / (3.5 * (height + l1))) * Math.max(0, 1 - Math.abs(d.x) / l2)
        : 1 + 0.71 * Math.max(0, 1 - Math.abs(d.x) / l2);
    }
    // 2021 Cl 4.4.1: the product with the altitude factor applies to NZ sites above 500 m; below that the
    // larger of Mh and Mlee is used.
    const mt = inp.altitude > 500 ? mh * d.mlee * (1 + 0.00015 * inp.altitude)
      : inp.windStd === '2021' ? Math.max(mh, d.mlee) : mh * d.mlee;
    const k = mz * d.ms * mt;
    return {
      name: COMPASS[i], md, mzcat: mz, f, l1, mh, mt,
      vUls: vrUls * md * k,
      vSls: vrSls === null ? null : vrSls * md * k,
    };
  };
  const dirs: DirectionResult[] = inp.dirs.map((d, i) => dirAt(d, i, h));

  const vdesUls = Math.max(...dirs.map((d) => d.vUls));
  const vdesSls = vrSls === null ? null : Math.max(...dirs.map((d) => d.vSls as number));
  const qUls = (0.5 * fac.rho * vdesUls ** 2) / 1000;
  const qSls = vdesSls === null ? null : (0.5 * fac.rho * vdesSls ** 2) / 1000;
  const press = (q: number | null, cshp: number) => (q === null ? null : q * cshp * fac.cdyn);

  const windCase = (title: string, b: number, d: number): WindCase => {
    const hOverD = h / d;
    const dOverB = d / b;
    const t = clamp((hOverD - 0.5) / 0.5, 0, 1);

    const wallRow = (name: string, zone: string, cpe: number, area: number): WallRow => {
      const ka = name === 'Side wall' ? areaReduction(area) : 1;
      const cshp = cpe * ka * fac.kceWalls * 1 * fac.kp;
      return { name, zone, cpe, area, ka, kce: fac.kceWalls, kl: 1, cshp, pUls: qUls * cshp * fac.cdyn, pSls: press(qSls, cshp) };
    };
    const walls = [
      wallRow('Windward wall', 'general', CPE_WINDWARD, b * h),
      wallRow('Leeward wall', 'general', leewardCpe(dOverB), b * h),
      ...SIDE_WALL_ZONES.map((z) => wallRow('Side wall', z.name, z.cpe, d * h)),
    ];

    const kaRoof = areaReduction(b * d);
    const roof: RoofRow[] = ROOF_ZONES.map((z) => {
      const cpA = z.lowA + t * (z.highA - z.lowA);
      const cpB = z.lowB + t * (z.highB - z.lowB);
      const cshpA = cpA * kaRoof * fac.kceRoof;
      const cshpB = cpB * kaRoof * fac.kceRoof;
      const to = z.to >= 99 ? 'end' : Math.min(z.to * h, d).toFixed(1);
      return {
        name: z.name, range: `${(z.from * h).toFixed(1)} - ${to}`, applies: z.from * h < d,
        cpA, cpB, ka: kaRoof, kce: fac.kceRoof, cshpA, cshpB,
        pUlsA: qUls * (cshpA - fac.cpiPlus) * fac.cdyn,
        pUlsB: qUls * (cshpB - fac.cpiMinus) * fac.cdyn,
        pSlsA: qSls === null ? null : qSls * (cshpA - fac.cpiPlus) * fac.cdyn,
        pSlsB: qSls === null ? null : qSls * (cshpB - fac.cpiMinus) * fac.cdyn,
      };
    });

    const area = b * h;
    return {
      title, b, d, hOverD, dOverB, t, walls, roof,
      forceUls: (walls[0].pUls - walls[1].pUls) * area,
      forceSls: walls[0].pSls === null || walls[1].pSls === null ? null : (walls[0].pSls - walls[1].pSls) * area,
    };
  };

  const case1 = windCase('Case 1 - wind normal to the long side (b = L, d = B)', L, B);
  const case2 = windCase('Case 2 - wind normal to the short side (b = B, d = L)', B, L);
  const bothCases = [case1, case2];

  const forceUls = Math.max(case1.forceUls, case2.forceUls);
  const forceSls = case1.forceSls === null || case2.forceSls === null ? null : Math.max(case1.forceSls, case2.forceSls);
  // Like the workbook, the governing roof pressures take all five zones of both wind cases, including a
  // zone that does not exist for the building (flagged "n/a"). That is conservative for downward pressure.
  const allRoof = bothCases.flatMap((c) => c.roof);
  const upliftUls = Math.min(...allRoof.map((r) => r.pUlsA));
  const downUls = Math.max(...allRoof.map((r) => r.pUlsB));

  // ---- Wind: components --------------------------------------------------------
  const aWall = Math.min(0.2 * B, 0.2 * L, h);
  const aRoof = h / B < 0.2 && h / L < 0.2 ? 2 * h : Math.min(0.2 * B, 0.2 * L);
  const leewardGov = Math.min(case1.walls[1].cpe, case2.walls[1].cpe);

  // Roof zone envelope over both wind cases (all zones, as the workbook does).
  const envelope = ROOF_ZONES.map((z, i) => {
    const rows = bothCases.map((c) => c.roof[i]);
    return {
      name: z.name,
      suction: Math.min(...rows.map((r) => r.cpA)),
      pressure: Math.max(...rows.map((r) => r.cpB)),
    };
  });
  const roofSuction = Math.min(...envelope.map((e) => e.suction));
  const roofPressure = Math.max(...envelope.map((e) => e.pressure));
  const sideCpe = SIDE_WALL_ZONES[0].cpe;

  // Wall cladding (4A section C)
  const kaSide = areaReduction(inp.wallArea);
  // The two local-zone rows are for areas of at most 0.25a2, so they use Ka = 1.
  const clad = (name: string, cpe: number, kl: number, basis: string, ka = 1): CladdingRow => {
    const cpeKl = cpe < 0 ? Math.max(-3, cpe * kl) : cpe * kl;
    const ext = cpeKl * ka * fac.kceComp * fac.kp;
    const net = (cpi: number) => ext - cpi * fac.kci;
    return {
      name, cpe, ka, kl, cpeKl,
      extUls: qUls * ext * fac.cdyn, extSls: press(qSls, ext),
      netUlsPlus: qUls * net(fac.cpiPlus) * fac.cdyn, netUlsMinus: qUls * net(fac.cpiMinus) * fac.cdyn,
      netSlsPlus: press(qSls, net(fac.cpiPlus)), netSlsMinus: press(qSls, net(fac.cpiMinus)), basis,
    };
  };
  const ratio = h / Math.min(L, B);
  const cladding: CladdingRow[] = [
    clad('Windward wall - general', CPE_WINDWARD, 1, 'Table 5.2(A)'),
    clad('Windward wall - small areas (WA1, A <= 0.25a2)', CPE_WINDWARD, KL_WALL_SMALL, 'Table 5.6 WA1', 1),
    clad('Leeward wall (governing of both directions)', leewardGov, 1, 'Table 5.2(B)'),
    ...SIDE_WALL_ZONES.map((z) => clad(`Side wall ${z.name}`, z.cpe, 1, 'Table 5.2(C)', kaSide)),
    clad('Side wall near windward edge - local (A <= 0.25a2)', sideCpe, ratio < 1 ? KL_WALL_EDGE_LOW : KL_WALL_EDGE_HIGH, 'Table 5.6 local zone', 1),
  ];
  const cladOut = Math.min(...cladding.flatMap((r) => [r.netUlsPlus, r.netUlsMinus]));
  const cladIn = Math.max(...cladding.flatMap((r) => [r.netUlsPlus, r.netUlsMinus]));

  // Interior walls (4A section D)
  const cpiSpPlus = inp.cpiPlusOv ?? fac.cpiPlus;
  const cpiSpMinus = inp.cpiMinusOv ?? fac.cpiMinus;
  const intRow = (name: string, space: number, other: number, notSealed: number, basis: string): InteriorRow => {
    const net = inp.sealed ? space - other : notSealed;
    return { name, cpiSpace: space, cpiOther: other, net, pUls: qUls * net * fac.cdyn, pSls: press(qSls, net), basis };
  };
  const interior: InteriorRow[] = [
    intRow('Pressure case: space at Cp,i (+)', cpiSpPlus, -0.2, 0.3,
      inp.sealed ? 'Sealed wall: Cp,i(space) - (-0.2)' : 'Not sealed: +/-0.3 (Cl 5.3.4 Note 2)'),
    intRow('Suction case: space at Cp,i (-)', cpiSpMinus, 0.2, -0.3,
      inp.sealed ? 'Sealed wall: Cp,i(space) - (+0.2)' : 'Not sealed: +/-0.3 (Cl 5.3.4 Note 2)'),
  ];

  // Roof local zones (4A section E)
  const kr = parapetKr(inp.parapet / h);
  const roofLocal = (name: string, area: number, kl: number, useKr: boolean, note: string): LocalRoofRow => {
    const krUsed = useKr ? kr : 1;
    const klEff = Math.max(1, kl * krUsed);
    const cpeKl = Math.max(-3, roofSuction * klEff);
    const ka = areaReduction(area);
    const net = cpeKl * ka * fac.kceComp * fac.kp - fac.cpiPlus * fac.kci;
    return { name, cpe: roofSuction, area, ka, kl, kr: krUsed, klEff, cpeKl, pUls: qUls * net * fac.cdyn, pSls: press(qSls, net), note };
  };
  const localRoof: LocalRoofRow[] = [
    roofLocal('Roof edge strip RA1 (A <= a2, within a of the upwind edge)', aRoof ** 2, 1.5, true, 'Kl 1.5, reduced by Kr of the parapet'),
    roofLocal('Roof edge RA2 (A <= 0.25a2, within 0.5a of the upwind edge)', 0.25 * aRoof ** 2, KL_ROOF_EDGE, true, 'Kl 2.0, reduced by Kr of the parapet'),
    roofLocal('Roof corner RC1 (A <= 0.25a2, within a of two edges)', 0.25 * aRoof ** 2, KL_ROOF_CORNER, false, 'Kl 3.0, flat roofs only (no Kr)'),
  ];

  // ---- Wind: storey forces -------------------------------------------------------
  // Windward wall follows q(z) at each level; leeward suction is taken at roof height.
  const n = inp.levels.length;
  const roofWidth = (l: LevelInput) => ({ x: l.widthX ?? plan.dy, y: l.widthY ?? plan.dx });
  const windLevels: WindLevel[] = inp.levels.map((l, i) => {
    const zi = elev[i];
    const trib = l.height / 2 + (i < n - 1 ? inp.levels[i + 1].height / 2 : inp.parapet);
    const at = inp.dirs.map((d, k) => dirAt(d, k, zi));
    const v = Math.max(...at.map((a) => a.vUls));
    const q = (0.5 * fac.rho * v ** 2) / 1000;
    const mz = Math.max(...at.map((a) => a.mzcat));
    const vS = vrSls === null ? null : Math.max(...at.map((a) => a.vSls as number));
    const qS = vS === null ? null : (0.5 * fac.rho * vS ** 2) / 1000;
    const k = fac.kceWalls * fac.kp * fac.cdyn;
    const axis = (width: number, depth: number): WindAxis => {
      const cpeLee = leewardCpe(depth / width);
      const pWindward = q * CPE_WINDWARD * k;
      const pLeeward = qUls * cpeLee * k;
      return {
        width, depth, cpeLee, pWindward, pLeeward,
        force: (pWindward - pLeeward) * width * trib,
        forceSls: qS === null || qSls === null ? null : (qS * CPE_WINDWARD - qSls * cpeLee) * k * width * trib,
        shear: 0, moment: 0,
      };
    };
    const w = roofWidth(l);
    return { name: l.name, z: zi, trib, mzcat: mz, v, q, x: axis(w.x, w.y), y: axis(w.y, w.x) };
  });
  const totals = (key: 'x' | 'y'): WindTotals => {
    let shear = 0;
    let moment = 0;
    for (let i = n - 1; i >= 0; i--) {
      const a = windLevels[i][key];
      shear += a.force;
      moment += a.force * windLevels[i].z;
      a.shear = shear;
      a.moment = windLevels.slice(i).reduce((s, lv) => s + lv[key].force * (lv.z - (elev[i] - inp.levels[i].height)), 0);
    }
    const shearSls = windLevels.some((lv) => lv[key].forceSls === null)
      ? null : windLevels.reduce((s, lv) => s + (lv[key].forceSls as number), 0);
    return { shear, shearSls, moment };
  };
  const windX = totals('x');
  const windY = totals('y');
  const baseWind = Math.max(windX.shear, windY.shear);

  const wind: WindResult = {
    levels: windLevels, x: windX, y: windY, roofUpliftKn: upliftUls * roofArea,
    region: region.id, vrUls, vrSls, heightUsed: zH, dirs,
    vdesUls, vdesSls, qUls, qSls, cases: [case1, case2], forceUls, forceSls, upliftUls, downUls,
    aWall, aRoof, envelope, roofSuction, roofPressure, leewardGov, cladding, interior,
    localRoof, cladOut, cladIn,
  };

  // ---- Gravity -----------------------------------------------------------------
  const gLevels: GravityLevel[] = inp.levels.map((l, i) => {
    const isRoof = i === n - 1;
    const wallLength = l.wallLength ?? plan.perimeter;
    const trib = l.height / 2 + (isRoof ? inp.parapet : inp.levels[i + 1].height / 2);
    let psiEQ = 0;
    let psiCQ = 0;
    const zones: GravityZone[] = l.zones.map((part, k) => {
      const isVoid = part.kind === 'Void';
      const use = isRoof ? inp.roofUse : part.use;
      const area = zoneAreas[i][k];
      const q = isVoid ? 0 : part.q ?? (isRoof ? ROOF_Q[inp.roofUse] ?? 0.25 : IMPOSED_Q[part.use] ?? 3);
      const loaded = isVoid ? 0 : area;
      const slab = panelWeight(part.slabT, inp.rhoC) * loaded;
      const roof = (isRoof ? part.roofG : 0) * loaded;
      const sdl = part.sdl * loaded;
      const partition = (isRoof ? 0 : part.partition) * loaded;
      const Q = q * loaded;
      const psi = isRoof ? psiRoof : PSI_TABLE[part.use] ?? psiFloor;
      psiEQ += (isRoof ? SEISMIC.psiERoof : psi.psiE) * Q;
      psiCQ += psi.psiC * Q;
      return { name: part.name, kind: part.kind, use, area, q, slab, roof, sdl, partition, G: slab + roof + sdl + partition, Q };
    });
    const sum = (fn: (q: GravityZone) => number) => zones.reduce((s, q) => s + fn(q), 0);
    const area = loadedArea(i);
    const slab = sum((q) => q.slab);
    const roof = sum((q) => q.roof);
    const sdl = sum((q) => q.sdl);
    const partition = sum((q) => q.partition);
    const wall = l.wallKpa * wallLength * trib;
    const G = slab + roof + sdl + wall + partition + l.other;
    const Q = sum((q) => q.Q);
    return {
      name: l.name, isRoof, z: elev[i], wallLength, trib, zones, area,
      voidArea: sum((q) => (q.kind === 'Void' ? q.area : 0)),
      outriggerArea: sum((q) => (q.kind === 'Outrigger' ? q.area : 0)),
      slabKpa: area > 0 ? slab / area : 0, q: area > 0 ? Q / area : 0,
      psiE: Q > 0 ? psiEQ / Q : 0, psiC: Q > 0 ? psiCQ / Q : 0,
      slab, roof, sdl, wall, partition, other: l.other, G, Q,
      uls: Math.max(1.35 * G, 1.2 * G + 1.5 * Q), seismic: G + psiEQ, cumG: 0, cumQ: 0, cumUls: 0,
    };
  });
  let cumG = 0;
  let cumQ = 0;
  for (let i = n - 1; i >= 0; i--) {
    cumG += gLevels[i].G;
    cumQ += gLevels[i].Q;
    Object.assign(gLevels[i], { cumG, cumQ, cumUls: Math.max(1.35 * cumG, 1.2 * cumG + 1.5 * cumQ) });
  }
  const top = gLevels[n - 1];
  // Roof dead load per m2: roof build-up, any roof slab and services (walls are kept separate).
  const G = top.area > 0 ? (top.slab + top.roof + top.sdl) / top.area : 0;
  const Q = top.q;

  const gravity: GravityResult = {
    roofArea, perimeter,
    levels: gLevels, floorArea: gLevels.slice(0, -1).reduce((s, l) => s + l.area, 0),
    totalG: cumG, totalQ: cumQ,
    groundWall: inp.levels[0].wallKpa * (inp.levels[0].wallLength ?? plan.perimeter) * (inp.levels[0].height / 2),
    roofGkpa: G, roofQkpa: Q,
  };

  // ---- Snow --------------------------------------------------------------------
  const snow = computeSnow(inp, rp, roofArea);

  // ---- Seismic -----------------------------------------------------------------
  const seismic = computeSeismic(inp, {
    rp, hn, forceUls: baseWind, levels: gLevels, plan,
  });

  // ---- Combinations (AS/NZS 1170.0 Cl 4.2) ----------------------------------------
  const roofItems = [
    { label: '1.35G', value: 1.35 * G },
    { label: '1.2G + 1.5Q', value: 1.2 * G + 1.5 * Q },
    { label: '1.2G + Wu(down) + psi_c.Q', value: 1.2 * G + Math.max(downUls, 0) + psiRoof.psiC * Q },
    { label: '1.2G + Su + psi_c.Q', value: 1.2 * G + snow.sUls + psiRoof.psiC * Q },
  ];
  const roofDown = Math.max(...roofItems.map((r) => r.value));
  const roofUplift = 0.9 * G + Math.min(upliftUls, 0);
  const combos: ComboResult = {
    floorUse, psiFloor, psiRoof,
    roof: [...roofItems],
    roofDown, roofUplift,
  };
  // ---- Storey lateral forces, ULS ------------------------------------------------
  // Minimum lateral resistance (AS/NZS 1170.0 Cl 6.2.2) acts at every level on G + psi_c.Q.
  const lateral: LateralRow[] = gLevels.map((l, i) => {
    const minimum = (inp.minLateral / 100) * (l.G + l.psiC * l.Q);
    const eq = seismic.levels[i].force;
    const wx = windLevels[i].x.force;
    const wy = windLevels[i].y.force;
    const gov = (wf: number) => (eq >= wf && eq >= minimum ? 'EARTHQUAKE' : wf >= minimum ? 'WIND' : 'MINIMUM');
    return { name: l.name, windX: wx, windY: wy, eq, minimum, governingX: gov(wx), governingY: gov(wy) };
  });

  // ---- Model validity checks (Master Summary section H) ---------------------------
  const hdMax = Math.max(case1.hOverD, case2.hOverD);
  const snowKpOk = rp.snow === 150 && (rp.sls1 === 25 || rp.sls1 === null);
  const rectangularity = plan.area / (plan.dx * plan.dy);
  const esm = h < 10 || seismic.t1 <= 0.4 ? 'OK' : seismic.t1 < 2 ? 'REGULAR ONLY' : 'CHECK';
  const unclosed = inp.levels.filter((l, i) => {
    const inside = zoneAreas[i].reduce((s, a, k) => s + (l.zones[k].kind === 'Outrigger' ? 0 : a), 0);
    return Math.abs(inside - plan.area) > 0.005 * plan.area;
  }).map((l) => l.name);
  const checks: CheckRow[] = [
    { text: 'Floor zones + voids match the plan outline area', ok: !unclosed.length, result: unclosed.length ? 'CHECK' : 'OK', comment: unclosed.length ? `${unclosed.join(', ')}: check the zone areas (Gravity tab), or confirm a set-back` : 'Outriggers are additional to the outline' },
    { text: 'Plan close to a rectangle (area / bounding box >= 0.9)', ok: rectangularity >= 0.9, result: rectangularity >= 0.9 ? 'OK' : 'CHECK', comment: 'AS/NZS 1170.2 Section 5 coefficients are for rectangular enclosed buildings; the overall X and Y dimensions are used' },
    { text: 'Equivalent static method permitted (NZS 1170.5 Cl 6.1.2)', ok: esm === 'OK', result: esm, comment: 'Permitted if h < 10 m, T1 <= 0.4 s, or T1 < 2 s and the structure is regular (Cl 4.5); otherwise use modal analysis' },
    { text: 'Roof pitch < 10 deg (Cp,e tables used)', ok: inp.pitch < 10, result: inp.pitch < 10 ? 'OK' : 'CHECK', comment: 'Pitch >= 10 deg: use Tables 5.2(B), 5.3(A)/(B) directly' },
    { text: 'Building height <= 25 m (Ms table, Cdyn = 1.0)', ok: h <= 25, result: h <= 25 ? 'OK' : 'CHECK', comment: 'Taller: dynamic response / Ms limits' },
    { text: 'h/d <= 0.5 in both wind cases (no interpolation)', ok: hdMax <= 0.5, result: hdMax <= 0.5 ? 'OK' : hdMax <= 1 ? 'INTERPOLATED' : 'CHECK', comment: 'Roof Cp,e interpolated between h/d = 0.5 and 1.0; confirm values above 1.0' },
    { text: 'Site altitude <= 500 m (Mt altitude factor not applied)', ok: inp.altitude <= 500, result: inp.altitude <= 500 ? 'OK' : 'FACTOR APPLIED', comment: 'Above 500 m the factor (1 + 0.00015E) is applied' },
    { text: 'Z.Ru <= 0.7', ok: inp.Z * seismic.ru <= SEISMIC.maxZR, result: inp.Z * seismic.ru <= SEISMIC.maxZR ? 'OK' : 'CAPPED', comment: 'Cap applied automatically' },
    { text: 'Snow region applicability', ok: snow.region === 'None' || snow.applicability.startsWith('Yes'), result: snow.applicability, comment: 'See Snow tab' },
    { text: 'Snow kp tabulated for the selected APoE', ok: snowKpOk, result: snowKpOk ? 'OK' : 'NOT TABULATED', comment: 'Only 1/150 (ULS) and 1/25 (SLS1) are tabulated; otherwise enter sg by hand' },
    inp.windStd === '2011'
      ? { text: 'Wind edition cited by B1/VM1 2nd ed.', ok: true, result: 'OK', comment: 'AS/NZS 1170.2:2011 with Amendments 1-5, regions A6, A7 and W' }
      : { text: 'Wind edition cited by B1/VM1 2nd ed.', ok: false, result: 'ALTERNATIVE', comment: 'AS/NZS 1170.2:2021 (NZ1-NZ4) is used; B1/VM1 cites 2011, so agree this with the consent authority' },
  ];

  // ---- Appendages ----------------------------------------------------------------
  const qAt: ItemContext['qAt'] = (height) => {
    const at = inp.dirs.map((d, k) => dirAt(d, k, height));
    const pressureOf = (v: number) => (0.5 * fac.rho * v ** 2) / 1000;
    return {
      uls: pressureOf(Math.max(...at.map((a) => a.vUls))),
      sls: vrSls === null ? null : pressureOf(Math.max(...at.map((a) => a.vSls as number))),
    };
  };
  const ctx: ItemContext = {
    levels: gLevels, hn, c0: seismic.c0, qAt, cpiPlus: fac.cpiPlus, cpiMinus: fac.cpiMinus,
    roofSuction, roofPressure, cdyn: fac.cdyn, snowUls: snow.sUls,
  };
  const items = inp.items.flatMap((it) => computeItem(it, ctx) ?? []);

  return { items, lateral, plan, h, L, B, hn, criteria, gravity, wind, snow, seismic, combos, checks };
}

// ---------------------------------------------------------------------------
// Snow
// ---------------------------------------------------------------------------

function computeSnow(inp: NzsInput, rp: ReturnPeriods, roofArea: number): SnowResult {
  const kpUls = rp.snow === 150 ? SNOW.kpUls150 : 0;
  const kpSls = rp.sls1 === 25 ? SNOW.kpSls25 : 0;
  const reg = SNOW_REGIONS.find((r) => r.id === inp.snowRegion);
  const idx = ['N4', 'N5'].includes(inp.snowRegion) ? 4 : reg ? 1 : 0;
  const E = inp.altitude;

  let applicability = 'No snow region: sg = 0';
  if (reg) {
    applicability = E < reg.hMin ? 'Below h_min: sg = 0' : E < reg.hMax ? 'Yes - Cl 5.4.3' : 'ALPINE: use Cl 5.3';
  } else if (idx === 4) {
    applicability = 'N4/N5: enter sg (Cl 5.4.3)';
  }

  const inBand = !!reg && E >= reg.hMin && E < reg.hMax;
  const sgUlsRaw = inp.sgUlsOv !== null ? inp.sgUlsOv : inBand ? (kpUls * reg.k * (E - reg.h0)) / 1000 : 0;
  const sgUls = idx === 4 ? Math.max(sgUlsRaw, SNOW.minSgN4N5) : sgUlsRaw;
  const sgSls = inp.sgSlsOv !== null ? inp.sgSlsOv : inBand ? (kpSls * reg.k * (E - reg.h0)) / 1000 : 0;

  const a = inp.pitch;
  const mu = inp.muOv !== null ? inp.muOv : a <= 30 ? SNOW.mu1 : a < 60 ? (SNOW.mu1 * (60 - a)) / 30 : 0;
  const sUls = mu * inp.ce * sgUls;
  const sSls = mu * inp.ce * sgSls;

  return {
    region: inp.snowRegion, kpUls, kpSls, applicability, sgUlsRaw, sgUls, sgSls, mu, ce: inp.ce, sUls, sSls, totalUls: sUls * roofArea, totalSls: sSls * roofArea,
    loadCases: sgUls < SNOW.balancedOnlyBelow ? 'Balanced distributed load only' : 'Balanced + unbalanced / drift cases (Sections 6-7)',
    concentrated: 1.1,
  };
}
// ---------------------------------------------------------------------------
// Seismic
// ---------------------------------------------------------------------------

interface SeismicCtx {
  rp: ReturnPeriods; hn: number;
  forceUls: number; levels: GravityLevel[]; plan: PlanProps;
}

function computeSeismic(inp: NzsInput, ctx: SeismicCtx): SeismicResult {
  const { rp, hn } = ctx;
  const ru = RETURN_PERIOD_FACTOR[rp.eq];
  const rs = rp.sls1 === null ? null : (RETURN_PERIOD_FACTOR[rp.sls1] ?? null);
  const cls = inp.subsoil;
  const z = inp.Z;
  const ch0 = CH0[cls];
  const zRu = Math.min(z * ru, SEISMIC.maxZR);
  const zRs = rs === null ? null : Math.min(z * rs, SEISMIC.maxZR);

  const kt = (STRUCTURE_TYPES.find((s) => s.name === inp.structure) ?? STRUCTURE_TYPES[3]).kt;
  const t1Approx = 1.25 * kt * hn ** 0.75;
  const t1 = inp.t1Ov !== null && inp.t1Ov > 0 ? inp.t1Ov : t1Approx;
  const tK = Math.max(t1, SEISMIC.minKmuPeriod);

  const uls = cdColumn(cls, z, ru, inp.mu, spUls(inp.mu), t1, inp.dist, tK);
  const sls = rs === null ? null : cdColumn(cls, z, rs, Math.min(inp.mu, 1.25), SEISMIC.spSls, t1, inp.dist, tK);

  const sum = (fn: (l: GravityLevel) => number) => ctx.levels.reduce((s, l) => s + fn(l), 0);
  const wt = sum((l) => l.seismic);
  const groups = ([
    ['Slabs', sum((l) => l.slab)], ['Roof', sum((l) => l.roof)], ['Finishes / services', sum((l) => l.sdl)],
    ['External walls', sum((l) => l.wall)], ['Internal walls', sum((l) => l.partition)], ['Other', sum((l) => l.other)],
    ['Imposed psiE.Q', sum((l) => l.psiE * l.Q)],
  ] as [string, number][]).map(([group, weight]) => ({ group, weight, share: wt === 0 ? 0 : weight / wt }));

  const vUls = uls.cdDesign * wt;
  const vSls = sls === null ? null : sls.cdDesign * wt;
  // NZS 1170.5 Cl 6.2.1.3: Fi = Ft + 0.92 V Wi.hi / sum(W.h), Ft = 0.08 V at the top level only.
  const ft = 0.08 * vUls;
  const sumWh = sum((l) => l.seismic * l.z);
  const n = ctx.levels.length;
  const forces = ctx.levels.map((l, i) => (sumWh > 0 ? (0.92 * vUls * l.seismic * l.z) / sumWh : 0) + (i === n - 1 ? ft : 0));
  const eccX = 0.1 * ctx.plan.dx;
  const eccY = 0.1 * ctx.plan.dy;
  const seismicLevels: SeismicLevel[] = ctx.levels.map((l, i) => {
    const base = i === 0 ? 0 : ctx.levels[i - 1].z;
    return {
      name: l.name, z: l.z, G: l.G, psiE: l.psiE, Q: l.Q, W: l.seismic, force: forces[i],
      shear: forces.slice(i).reduce((s, v) => s + v, 0),
      moment: forces.slice(i).reduce((s, v, k) => s + v * (ctx.levels[i + k].z - base), 0),
      // Force along X is offset in Y, and force along Y is offset in X.
      torsionX: forces[i] * eccY, torsionY: forces[i] * eccX,
    };
  });

  // Design spectrum, ULS (sheet 6 section G)
  const spectrum = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.5, 2, 2.5, 3].map((t) => {
    const tt = Math.max(t, 0.001);
    const ch = chEsm(cls, tt);
    const c = ch * zRu * nearFault(ru, tt, inp.dist);
    const kmu = kMu(cls, inp.mu, Math.max(t, SEISMIC.minKmuPeriod));
    return { t, ch, c, cd: Math.max((c * uls.sp) / kmu, uls.cdMin) };
  });

  const c0 = ch0 * zRu;

  return {
    ru, rs, subsoil: cls, z, ch0, zRu, zRs, kt, t1Approx, t1, tForKmu: tK, uls, sls, groups, levels: seismicLevels, baseMoment: seismicLevels[0].moment, wt, vUls, vSls, ft, eccX, eccY,
    driftUls: SEISMIC.driftUls * Math.max(...inp.levels.map((l) => l.height)) * 1000,
    driftSls: SEISMIC.driftSls * Math.max(...inp.levels.map((l) => l.height)) * 1000,
    governing: vUls >= ctx.forceUls ? 'EARTHQUAKE' : 'WIND', windForce: ctx.forceUls, spectrum, c0,
  };
}
