// Page state of the NZS 1170 loads tool: every input is kept as the text the user typed, then
// converted to the numbers the calculation needs. The example is a three-level office building,
// 20 x 12 m on plan, in Auckland (IL2, 50 year life).

import { parseNumber } from '../../units.ts';
import { KL_ZONES, STRUCTURE_TYPES, WIND_DEFAULTS } from './nzsTables.ts';
import {
  type ComponentInput, type DirectionInput, type LevelInput, type NzsInput, type WindFactors,
} from './nzsCalc.ts';
import type { Point } from './nzsGeometry.ts';

export type TabId = 'summary' | 'site' | 'gravity' | 'wind' | 'snow' | 'seismic' | 'combos' | 'notes';
export const TAB_IDS: TabId[] = ['summary', 'site', 'gravity', 'wind', 'snow', 'seismic', 'combos', 'notes'];

export interface DirRow {
  tc: string; md: string; ms: string; hillH: string; lu: string; x: string; hill: 'Upwind' | 'Downwind'; mlee: string;
}

export interface CompRow {
  name: string; surface: 'Wall' | 'Roof'; area: string; weight: string; tp: string; mup: string; rp: string;
  hi: string; kl: string; wind: 'Y' | 'N'; seismic: 'Y' | 'N'; spacing: string;
}

export interface VertexRow { x: string; y: string }

export interface LevelRow {
  name: string; height: string; use: string; area: string; wallLength: string; slabT: string; sdl: string;
  roofG: string; wallKpa: string; partition: string; other: string; q: string; widthX: string; widthY: string;
}

export type LevelKey = keyof LevelRow;

export interface FactorTexts {
  rho: string; cdyn: string; kceWalls: string; kceRoof: string; kceComp: string; kci: string; kp: string;
  cpiPlus: string; cpiMinus: string;
}

export interface State {
  tab: TabId;
  // site and criteria
  project: string; altitude: string; pitch: string; roofType: string;
  hn: string; il: string; life: string; roofUse: string;
  vertices: VertexRow[];
  /** Bottom to top; the last level is the roof. */
  levels: LevelRow[];
  minLateral: string;
  // gravity
  rhoC: string; tPanel: string; hPanel: string; lPanel: string;
  // wind
  region: string; dirs: DirRow[]; factors: FactorTexts;
  wallArea: string; sealed: 'Sealed' | 'Not sealed'; cpiPlusOv: string; cpiMinusOv: string; parapet: string;
  // snow
  snowRegion: string; ce: string; sgUlsOv: string; sgSlsOv: string; muOv: string;
  // seismic
  subsoil: string; Z: string; dist: string; mu: string; structure: string; t1Ov: string;
  // component register
  comps: CompRow[];
}

const dir = (tc: string, hillH = '0', lu = '500'): DirRow =>
  ({ tc, md: '', ms: '1', hillH, lu, x: '0', hill: 'Upwind', mlee: '1' });

export const floorLevel = (name: string, height = '3.2'): LevelRow => ({
  name, height, use: 'Offices', area: '', wallLength: '', slabT: '150', sdl: '0.6', roofG: '', wallKpa: '0.6',
  partition: '0.5', other: '0', q: '', widthX: '', widthY: '',
});

const roofLevel = (): LevelRow => ({
  ...floorLevel('Roof'), use: '', slabT: '0', sdl: '0.25', roofG: '0.4', partition: '',
});

const comp = (
  name: string, surface: 'Wall' | 'Roof', area: string, weight: string, mup: string, kl: string,
  wind: 'Y' | 'N', spacing = '',
): CompRow => ({ name, surface, area, weight, tp: '0.3', mup, rp: '1', hi: '', kl, wind, seismic: 'Y', spacing });

export const defaultState = (): State => ({
  tab: 'summary',
  project: 'Office building - example', altitude: '25', pitch: '3', roofType: 'Flat', hn: '', il: '2', life: '50',
  roofUse: 'All other roofs',
  vertices: [{ x: '0', y: '0' }, { x: '20', y: '0' }, { x: '20', y: '12' }, { x: '0', y: '12' }],
  levels: [floorLevel('Level 1', '3.6'), floorLevel('Level 2'), roofLevel()],
  minLateral: '2.5',
  rhoC: '24', tPanel: '150', hPanel: '3.2', lPanel: '3.5',
  region: 'A6',
  dirs: [
    dir('3'), dir('3'), dir('3'), dir('3'), dir('3'), dir('3'), dir('3'), dir('3'),
  ],
  factors: {
    rho: String(WIND_DEFAULTS.rho), cdyn: String(WIND_DEFAULTS.cdyn), kceWalls: String(WIND_DEFAULTS.kceWalls),
    kceRoof: String(WIND_DEFAULTS.kceRoof), kceComp: String(WIND_DEFAULTS.kceComp), kci: String(WIND_DEFAULTS.kci),
    kp: String(WIND_DEFAULTS.kp), cpiPlus: String(WIND_DEFAULTS.cpiPlus), cpiMinus: String(WIND_DEFAULTS.cpiMinus),
  },
  wallArea: '10', sealed: 'Sealed', cpiPlusOv: '', cpiMinusOv: '', parapet: '0.9',
  snowRegion: 'None', ce: '1', sgUlsOv: '', sgSlsOv: '', muOv: '',
  subsoil: 'C', Z: '0.13', dist: '99', mu: '1.25', structure: STRUCTURE_TYPES[3].name, t1Ov: '',
  comps: [
    comp('Concrete wall panel (out-of-plane)', 'Wall', '', '', '1', KL_ZONES[0].name, 'Y'),
    comp('Panel fixings / cast-in connections', 'Wall', '5', '', '1', KL_ZONES[1].name, 'Y'),
    comp('Wall girt / steel cladding', 'Wall', '9', '0.15', '1.25', KL_ZONES[1].name, 'Y', '1.5'),
    comp('Roof sheeting fixing', 'Roof', '0.5', '0.1', '1.25', KL_ZONES[3].name, 'Y'),
    comp('Roof purlin', 'Roof', '7.2', '0.15', '1.25', KL_ZONES[2].name, 'Y', '1.2'),
    comp('Suspended ceiling and services', 'Roof', '1', '0.3', '1', KL_ZONES[0].name, 'N'),
    comp('Rooftop plant item (example)', 'Roof', '1', '5', '1', KL_ZONES[0].name, 'N'),
  ],
});

export function loadState(storageKey: string): State {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<State>;
      const base = defaultState();
      const merged: State = { ...base, ...saved, factors: { ...base.factors, ...(saved.factors ?? {}) } };
      if (!TAB_IDS.includes(merged.tab)) merged.tab = base.tab;
      if (!Array.isArray(merged.dirs) || merged.dirs.length !== base.dirs.length) merged.dirs = base.dirs;
      if (!Array.isArray(merged.vertices)) merged.vertices = base.vertices;
      if (!Array.isArray(merged.levels) || !merged.levels.length) merged.levels = base.levels;
      // States saved by the earlier single-storey version used the 2021 regions and typed-in Md.
      if (!['A6', 'A7', 'W'].includes(merged.region)) {
        merged.region = base.region;
        merged.dirs = merged.dirs.map((d) => ({ ...d, md: '' }));
      }
      if (!Array.isArray(merged.comps) || merged.comps.length !== base.comps.length) merged.comps = base.comps;
      return merged;
    }
  } catch {
    // Fall through to the defaults.
  }
  return defaultState();
}

// ---------------------------------------------------------------------------
// State -> calculation input
// ---------------------------------------------------------------------------

/** A number, or 0 when the cell is empty or not a number. */
export const val = (text: string) => {
  const v = parseNumber(text);
  return Number.isFinite(v) ? v : 0;
};

/** A number, or null when the cell is empty (so the default the workbook links to is used). */
export const opt = (text: string) => {
  const v = parseNumber(text);
  return Number.isFinite(v) ? v : null;
};

/** Every text that has to be a number (optional ones may also be empty). */
export function numericStrings(s: State): string[] {
  return [
    s.altitude, s.pitch, s.hn, s.il, s.life, s.minLateral,
    s.rhoC, s.tPanel, s.hPanel, s.lPanel,
    ...s.vertices.flatMap((v) => [v.x, v.y]),
    ...s.levels.flatMap(({ name: _name, use: _use, ...numbers }) => Object.values(numbers)),
    ...s.dirs.flatMap((d) => [d.md, d.ms, d.hillH, d.lu, d.x, d.mlee]),
    ...Object.values(s.factors),
    s.wallArea, s.cpiPlusOv, s.cpiMinusOv, s.parapet,
    s.ce, s.sgUlsOv, s.sgSlsOv, s.muOv,
    s.Z, s.dist, s.mu, s.t1Ov,
    ...s.comps.flatMap((c) => [c.area, c.weight, c.tp, c.mup, c.rp, c.hi, c.spacing]),
  ];
}

const klOf = (name: string) => KL_ZONES.find((z) => z.name === name)?.kl ?? 1;

export function buildInput(s: State): NzsInput {
  const factors: WindFactors = {
    rho: val(s.factors.rho), cdyn: val(s.factors.cdyn), kceWalls: val(s.factors.kceWalls),
    kceRoof: val(s.factors.kceRoof), kceComp: val(s.factors.kceComp), kci: val(s.factors.kci), kp: val(s.factors.kp),
    cpiPlus: val(s.factors.cpiPlus), cpiMinus: val(s.factors.cpiMinus),
  };
  const dirs: DirectionInput[] = s.dirs.map((d) => ({
    tc: d.tc, md: opt(d.md), ms: val(d.ms), hillH: val(d.hillH), lu: val(d.lu), x: val(d.x),
    upwind: d.hill === 'Upwind', mlee: val(d.mlee),
  }));
  // A vertex counts once both coordinates are typed.
  const vertices: Point[] = s.vertices.flatMap((v) => {
    const x = opt(v.x);
    const y = opt(v.y);
    return x === null || y === null ? [] : [{ x, y }];
  });
  const levels: LevelInput[] = s.levels.map((l) => ({
    name: l.name, height: val(l.height), use: l.use, area: opt(l.area), wallLength: opt(l.wallLength),
    slabT: val(l.slabT), sdl: val(l.sdl), roofG: val(l.roofG), wallKpa: val(l.wallKpa), partition: val(l.partition),
    other: val(l.other), q: opt(l.q), widthX: opt(l.widthX), widthY: opt(l.widthY),
  }));
  const comps: ComponentInput[] = s.comps.map((c) => ({
    name: c.name, surface: c.surface, area: opt(c.area), weight: opt(c.weight), tp: val(c.tp), mup: val(c.mup),
    rp: val(c.rp), hi: opt(c.hi), kl: klOf(c.kl), wind: c.wind === 'Y', seismic: c.seismic === 'Y', spacing: opt(c.spacing),
  }));

  return {
    altitude: val(s.altitude), vertices, levels, minLateral: val(s.minLateral), pitch: val(s.pitch), hn: opt(s.hn),
    il: val(s.il), life: val(s.life), roofUse: s.roofUse,
    rhoC: val(s.rhoC), tPanel: val(s.tPanel), hPanel: val(s.hPanel), lPanel: val(s.lPanel),
    region: s.region, dirs, factors,
    wallArea: val(s.wallArea), sealed: s.sealed === 'Sealed', cpiPlusOv: opt(s.cpiPlusOv), cpiMinusOv: opt(s.cpiMinusOv),
    parapet: val(s.parapet),
    snowRegion: s.snowRegion, ce: val(s.ce), sgUlsOv: opt(s.sgUlsOv), sgSlsOv: opt(s.sgSlsOv), muOv: opt(s.muOv),
    subsoil: s.subsoil as NzsInput['subsoil'], Z: val(s.Z), dist: val(s.dist), mu: val(s.mu), structure: s.structure,
    t1Ov: opt(s.t1Ov), comps,
  };
}
