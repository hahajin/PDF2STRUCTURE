// Page state of the NZS 1170 loads tool: every input is kept as the text the user typed, then
// converted to the numbers the calculation needs. The example is a three-level office building,
// 20 x 12 m on plan, in Auckland (IL2, 50 year life).

import { parseNumber } from '../../units.ts';
import { itemDef } from './nzsItems.ts';
import type { ItemInput } from './nzsItemCalc.ts';
import { STRUCTURE_TYPES, WIND_DEFAULTS, WIND_EDITIONS, WIND_STANDARDS, type WindStandard } from './nzsTables.ts';
import {
  type DirectionInput, type LevelInput, type NzsInput, type WindFactors, type ZoneKind,
} from './nzsCalc.ts';
import type { Point } from './nzsGeometry.ts';

export type TabId = 'summary' | 'site' | 'gravity' | 'components' | 'wind' | 'snow' | 'seismic' | 'combos' | 'notes';
export const TAB_IDS: TabId[] = ['summary', 'site', 'gravity', 'components', 'wind', 'snow', 'seismic', 'combos', 'notes'];

export interface DirRow {
  tc: string; md: string; ms: string; hillH: string; lu: string; x: string; hill: 'Upwind' | 'Downwind'; mlee: string;
}

export interface ItemRow {
  type: string; name: string; level: string; qty: string; b: string; h: string; d: string; w: string; cf: string;
  kl: string; tp: string; mup: string; rp: string; fix: string; barrier: string;
}

export interface VertexRow { x: string; y: string }

export interface ZoneRow {
  name: string; kind: ZoneKind; use: string; area: string; slabT: string; sdl: string; roofG: string;
  partition: string; q: string;
}

export interface LevelRow {
  name: string; height: string; zones: ZoneRow[]; wallLength: string; wallKpa: string; other: string;
  widthX: string; widthY: string;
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
  rhoC: string;
  // wind
  windStd: WindStandard; region: string; dirs: DirRow[]; factors: FactorTexts;
  wallArea: string; sealed: 'Sealed' | 'Not sealed'; cpiPlusOv: string; cpiMinusOv: string; parapet: string;
  // snow
  snowRegion: string; ce: string; sgUlsOv: string; sgSlsOv: string; muOv: string;
  // seismic
  subsoil: string; Z: string; dist: string; mu: string; structure: string; t1Ov: string;
  // appendages
  items: ItemRow[];
}

const dir = (tc: string, hillH = '0', lu = '500'): DirRow =>
  ({ tc, md: '', ms: '1', hillH, lu, x: '0', hill: 'Upwind', mlee: '1' });

export const floorZone = (name: string, patch: Partial<ZoneRow> = {}): ZoneRow => ({
  name, kind: 'Floor', use: 'Offices', area: '', slabT: '150', sdl: '0.6', roofG: '', partition: '0.5', q: '',
  ...patch,
});

export const roofZone = (name: string, patch: Partial<ZoneRow> = {}): ZoneRow =>
  floorZone(name, { use: '', slabT: '0', sdl: '0.25', roofG: '0.4', partition: '', ...patch });

export const floorLevel = (name: string, height = '3.2', zones: ZoneRow[] = [floorZone('Office')]): LevelRow => ({
  name, height, zones, wallLength: '', wallKpa: '0.6', other: '0', widthX: '', widthY: '',
});

const roofLevel = (): LevelRow => floorLevel('Roof', '3.2', [roofZone('Roof')]);

const voidZone = (area: string) =>
  floorZone('Stair / lift void', { kind: 'Void', use: '', area, slabT: '', sdl: '', partition: '' });

/** Levels saved before zones existed carried one set of loads each; they become a single zone. */
function toZones(level: LevelRow & Partial<ZoneRow>, isRoof: boolean): LevelRow {
  if (Array.isArray(level.zones)) return level;
  const { use, area, slabT, sdl, roofG, partition, q, ...rest } = level;
  const make = isRoof ? roofZone : floorZone;
  const old = Object.fromEntries(
    Object.entries({ use, area, slabT, sdl, roofG, partition, q }).filter(([, v]) => v !== undefined),
  );
  return { ...rest, zones: [make(isRoof ? 'Roof' : use || 'Floor', old)] };
}

/** A catalogue item with blank parameters, so the typical values apply. A blank level uses the usual position. */
export const newItem = (type: string): ItemRow => ({
  type, name: itemDef(type)?.name ?? type, level: '', qty: '1', b: '', h: '', d: '', w: '', cf: '', kl: '', tp: '',
  mup: '', rp: '', fix: '', barrier: '',
});

export const defaultState = (): State => ({
  tab: 'summary',
  project: 'Office building - example', altitude: '25', pitch: '3', roofType: 'Flat', hn: '', il: '2', life: '50',
  roofUse: 'All other roofs',
  vertices: [{ x: '0', y: '0' }, { x: '20', y: '0' }, { x: '20', y: '12' }, { x: '0', y: '12' }],
  levels: [
    floorLevel('Level 1', '3.6', [
      floorZone('Office'),
      floorZone('Storage', { use: 'Storage', area: '30' }),
      voidZone('10'),
    ]),
    floorLevel('Level 2', '3.2', [
      floorZone('Office'),
      voidZone('10'),
      floorZone('Balcony outrigger', { kind: 'Outrigger', area: '12', partition: '0', q: '4' }),
    ]),
    roofLevel(),
  ],
  minLateral: '2.5',
  rhoC: '24',
  windStd: '2021', region: 'NZ2',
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
  items: ['roofsheet', 'purlin', 'parapet', 'hvac', 'precast', 'canopy'].map(newItem),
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
      merged.levels = merged.levels.map((l, i) => toZones(l, i === merged.levels.length - 1));
      // States saved before the edition could be chosen go to the 2021 NZ regions. An NZ region already
      // chosen is kept; any other region is replaced, and the Md typed for it is dropped.
      if (!WIND_STANDARDS.includes(merged.windStd)) merged.windStd = base.windStd;
      const edition = WIND_EDITIONS[merged.windStd];
      if (!edition.regions.some((r) => r.id === merged.region)) {
        merged.region = edition.defaultRegion;
        merged.dirs = merged.dirs.map((d) => ({ ...d, md: '' }));
      }
      if (!Array.isArray(merged.items)) merged.items = base.items;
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
    s.rhoC,
    ...s.vertices.flatMap((v) => [v.x, v.y]),
    ...s.levels.flatMap(({ name: _name, zones: _zones, ...numbers }) => Object.values(numbers)),
    ...s.levels.flatMap((l) => l.zones.flatMap(({ name: _name, kind: _kind, use: _use, ...numbers }) => Object.values(numbers))),
    ...s.dirs.flatMap((d) => [d.md, d.ms, d.hillH, d.lu, d.x, d.mlee]),
    ...Object.values(s.factors),
    s.wallArea, s.cpiPlusOv, s.cpiMinusOv, s.parapet,
    s.ce, s.sgUlsOv, s.sgSlsOv, s.muOv,
    s.Z, s.dist, s.mu, s.t1Ov,
    ...s.items.flatMap(({ type: _type, name: _name, level: _level, ...numbers }) => Object.values(numbers)),
  ];
}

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
    name: l.name, height: val(l.height), wallLength: opt(l.wallLength), wallKpa: val(l.wallKpa), other: val(l.other),
    widthX: opt(l.widthX), widthY: opt(l.widthY),
    zones: l.zones.map((z) => ({
      name: z.name, kind: z.kind, use: z.use, area: opt(z.area), slabT: val(z.slabT), sdl: val(z.sdl),
      roofG: val(z.roofG), partition: val(z.partition), q: opt(z.q),
    })),
  }));
  const items: ItemInput[] = s.items.map((i) => ({
    type: i.type, name: i.name, level: i.level, qty: opt(i.qty) ?? 1, b: opt(i.b), h: opt(i.h), d: opt(i.d),
    w: opt(i.w), cf: opt(i.cf), kl: opt(i.kl), tp: opt(i.tp), mup: opt(i.mup), rp: opt(i.rp), fix: opt(i.fix),
    barrier: opt(i.barrier),
  }));

  return {
    altitude: val(s.altitude), vertices, levels, minLateral: val(s.minLateral), pitch: val(s.pitch), hn: opt(s.hn),
    il: val(s.il), life: val(s.life), roofUse: s.roofUse,
    rhoC: val(s.rhoC),
    windStd: s.windStd, region: s.region, dirs, factors,
    wallArea: val(s.wallArea), sealed: s.sealed === 'Sealed', cpiPlusOv: opt(s.cpiPlusOv), cpiMinusOv: opt(s.cpiMinusOv),
    parapet: val(s.parapet),
    snowRegion: s.snowRegion, ce: val(s.ce), sgUlsOv: opt(s.sgUlsOv), sgSlsOv: opt(s.sgSlsOv), muOv: opt(s.muOv),
    subsoil: s.subsoil as NzsInput['subsoil'], Z: val(s.Z), dist: val(s.dist), mu: val(s.mu), structure: s.structure,
    t1Ov: opt(s.t1Ov), items,
  };
}
