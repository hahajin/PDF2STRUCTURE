// Self-weight, wind, snow and earthquake actions on one appendage (values per single item, ULS unless
// noted). Wind: AS/NZS 1170.2 (edition chosen on the Wind tab). Earthquake: NZS 1170.5 Section 8. Combinations: AS/NZS 1170.0.

import { CPE_WINDWARD, CPH_TABLE, SEISMIC, SIDE_WALL_ZONES, areaReduction } from './nzsTables.ts';
import { itemDef, type ItemDef } from './nzsItems.ts';

export interface ItemInput {
  type: string; name: string; level: string; qty: number;
  b: number | null; h: number | null; d: number | null; w: number | null; cf: number | null;
  kl: number | null; tp: number | null; mup: number | null; rp: number | null; fix: number | null;
  barrier: number | null;
}

export interface ItemContext {
  levels: { name: string; z: number }[];
  hn: number; c0: number;
  qAt: (z: number) => { uls: number; sls: number | null };
  cpiPlus: number; cpiMinus: number; roofSuction: number; roofPressure: number; cdyn: number;
  snowUls: number;
}

export interface ItemResult {
  def: ItemDef; name: string; qty: number; levelName: string;
  b: number; h: number; d: number; w: number; kl: number; tp: number; mup: number; rp: number; fix: number; barrier: number;
  zBase: number; zWind: number; q: number; cf: number; cfUp: number; windArea: number;
  G: number;
  /** Horizontal wind, wind uplift (positive = up) and downward wind, kN. */
  wh: number; wUp: number; wDown: number; whSls: number | null; snow: number;
  chi: number; ci: number; cph: number; cp: number; hi: number; eh: number; ev: number;
  /** Design horizontal force, its source and the moment at the base / support. */
  H: number; governs: 'WIND' | 'EARTHQUAKE' | 'BARRIER' | '-';
  Mh: number; vDown: number; vUp: number; Mv: number;
  /** Per fixing: shear and tension (kN). */
  shear: number; tension: number;
}

function interp(table: [number, number][], x: number): number {
  if (x <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    const [x0, y0] = table[i - 1];
    const [x1, y1] = table[i];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return table[table.length - 1][1];
}

/** Appendix E Figure E2: along-wind drag of a rectangular prism by depth / breadth. */
const PRISM_CD: [number, number][] = [[0.1, 2.2], [0.65, 3], [1, 2.2], [2, 1.6], [4, 1.3], [10, 1.1]];

/** Table D2(A): net pressure on a free-standing wall, wind normal; c = panel height, hTop = height of its top. */
export function freeWallCpn(b: number, c: number, hTop: number): number {
  const ch = Math.min(1, Math.max(0.2, c / hTop));
  const bc = b / c;
  return bc > 5 ? 1.7 - 0.5 * ch : 1.3 + 0.5 * (0.3 + Math.log10(Math.max(0.5, bc))) * (0.8 - ch);
}

export function computeItem(it: ItemInput, ctx: ItemContext): ItemResult | null {
  const def = itemDef(it.type);
  if (!def) return null;
  const b = it.b ?? def.b;
  const h = it.h ?? def.h;
  const d = it.d ?? def.d;
  const w = it.w ?? def.w;
  if (!(b > 0 && h > 0 && d > 0)) return null;
  const kl = it.kl ?? def.kl ?? 1;
  const tp = it.tp ?? def.tp;
  const mup = it.mup ?? def.mup;
  const rp = it.rp ?? 1;
  const fix = Math.max(1, it.fix ?? 4);
  const barrier = it.barrier ?? def.barrier ?? 0;
  const top = ctx.levels[ctx.levels.length - 1];
  const fallback = def.at === 'ground' ? undefined : def.at === 'level' ? ctx.levels[0] : top;
  const level = it.level === 'Ground' ? undefined : ctx.levels.find((l) => l.name === it.level) ?? fallback;
  const zBase = level?.z ?? 0;

  const G = w * (def.per === 'bh' ? b * h : def.per === 'bd' ? b * d : def.per === 'b' ? b : 1);

  // ---- wind -------------------------------------------------------------------
  // Height of the wind speed: the level for flat elements, the top of anything that stands up.
  const stands = def.wind === 'wall' || def.wind === 'prism' || def.wind === 'cylinder';
  const zWind = zBase + (stands ? h : 0);
  const qq = ctx.qAt(zWind);
  let cf = 0;
  let cfUp = 0;
  let windArea = 0;
  let wh = 0;
  let wUp = 0;
  let wDown = 0;
  const force = (c: number, a: number) => qq.uls * c * a * ctx.cdyn;
  if (def.wind === 'face') {
    windArea = b * h;
    const ka = areaReduction(windArea);
    const out = Math.abs(SIDE_WALL_ZONES[0].cpe) * ka * kl + Math.max(ctx.cpiPlus, 0);
    const inward = CPE_WINDWARD * kl + Math.abs(Math.min(ctx.cpiMinus, 0));
    cf = it.cf ?? Math.max(out, inward);
    wh = force(cf, windArea);
  } else if (def.wind === 'roof') {
    windArea = b * d;
    const ka = areaReduction(windArea);
    cfUp = it.cf ?? Math.abs(ctx.roofSuction) * kl * ka + Math.max(ctx.cpiPlus, 0);
    cf = Math.max(ctx.roofPressure, 0) * kl * ka + Math.abs(Math.min(ctx.cpiMinus, 0));
    wUp = force(cfUp, windArea);
    wDown = force(cf, windArea);
  } else if (def.wind === 'wall') {
    windArea = b * h;
    cf = it.cf ?? def.cf ?? freeWallCpn(b, h, Math.max(zWind, h));
    wh = force(cf, windArea);
  } else if (def.wind === 'prism' || def.wind === 'cylinder') {
    windArea = b * h;
    cf = it.cf ?? def.cf ?? (def.wind === 'cylinder' ? 1.2 : interp(PRISM_CD, d / b));
    wh = force(cf, windArea);
    // Uplift on the top face of a box or tank on the roof (assumed net coefficient 0.9).
    if (def.at === 'roof') {
      cfUp = 0.9;
      wUp = force(cfUp, def.wind === 'cylinder' ? (Math.PI * b ** 2) / 4 : b * d);
    }
  } else if (def.wind === 'canopy') {
    windArea = b * d;
    cf = it.cf ?? def.cf ?? 1.2;
    cfUp = cf;
    wUp = force(cf, windArea);
    wDown = wUp;
  }
  const whSls = qq.sls === null || qq.uls === 0 ? null : (wh * qq.sls) / qq.uls;
  const snow = def.wind === 'roof' || def.wind === 'canopy' ? ctx.snowUls * b * d : 0;

  // ---- earthquake (parts) -----------------------------------------------------
  const hi = zBase + (stands || def.wind === 'none' || def.wind === 'face' ? h / 2 : 0);
  const chi = hi < 12 || hi < 0.2 * ctx.hn ? Math.min(1 + hi / 6, 1 + (10 * hi) / ctx.hn) : 3;
  const ci = tp <= 0.75 ? 2 : tp >= 1.5 ? 0.5 : 2 * (1.75 - tp);
  const cph = interp(CPH_TABLE, mup);
  const cp = ctx.c0 * chi * ci;
  const eh = Math.min(SEISMIC.maxPartCoeff, cp * cph * rp) * G;
  // Vertical earthquake on horizontal cantilevers: assumed 0.7 of the horizontal part force.
  const ev = def.cantilever ? 0.7 * eh : 0;

  // ---- design actions ---------------------------------------------------------
  const bar = barrier * b;
  const H = Math.max(wh, eh, bar);
  const governs = H === 0 ? '-' : H === wh ? 'WIND' : H === eh ? 'EARTHQUAKE' : 'BARRIER';
  const Mh = Math.max((wh * h) / 2, (eh * h) / 2, bar * h);
  const vDown = Math.max(1.35 * G, 1.2 * G + wDown, 1.2 * G + snow, G + ev);
  const vUp = Math.max(0, wUp - 0.9 * G, ev - 0.9 * G);
  const Mv = def.cantilever ? (vDown * d) / 2 : 0;
  // Fixings in two rows: one row resists the overturning couple over the lever arm.
  const lever = def.cantilever ? Math.max(Math.min(h, d), 0.1) : Math.max(d, 0.1);
  const restoring = def.cantilever ? 0 : (0.9 * G * d) / 2;
  const couple = def.wind === 'face' || def.wind === 'roof' ? 0 : Math.max(0, (def.cantilever ? Mv : Mh) - restoring) / lever;
  const outward = def.wind === 'face' ? H : 0;
  const tension = (couple + vUp / 2 + outward / 2) / Math.ceil(fix / 2);
  const shear = (def.cantilever ? Math.hypot(H, vDown) : def.wind === 'face' ? Math.hypot(H, G) : H) / fix;

  return {
    def, name: it.name.trim() || def.name, qty: it.qty, levelName: level?.name ?? 'Ground',
    b, h, d, w, kl, tp, mup, rp, fix, barrier, zBase, zWind, q: qq.uls, cf, cfUp, windArea,
    G, wh, wUp, wDown, whSls, snow, chi, ci, cph, cp, hi, eh, ev, H, governs, Mh, vDown, vUp, Mv, shear, tension,
  };
}
