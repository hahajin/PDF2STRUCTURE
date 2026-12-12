// Column section properties for UB, UC, PFC, SHS, RHS, CHS, equal and unequal angles.
//
// UB, UC, PFC and EA come from the beam tool library (AS/NZS 3679.1). J and Iw are computed
// from the dimensions. SHS, RHS and CHS (AS/NZS 1163) and UA are computed from the dimensions.
// Units: mm, mm2, mm3, mm4, mm6.

import { findSteelSection, steelNames, type SteelSection } from '../beam-fea/steelSections.ts';
import { sectionNames } from '../portal-frame/portalSections.ts';

export type Family = 'UB' | 'UC' | 'PFC' | 'SHS' | 'RHS' | 'CHS' | 'EA' | 'UA';
export const FAMILIES: Family[] = ['UB', 'UC', 'SHS', 'RHS', 'CHS', 'PFC', 'EA', 'UA'];
export type Shape = 'I' | 'C' | 'BOX' | 'CHS' | 'L';

/**
 * Axis 1 is the major axis and axis 2 the minor axis: x and y for I, channel and hollow
 * sections, the principal axes u and v for angles.
 */
export interface Section {
  family: Family; shape: Shape; name: string; mass: number; A: number;
  /** overall depth, width, flange thickness, web or wall thickness (CHS: d = b = diameter) */
  d: number; b: number; tf: number; tw: number;
  /** external corner radius of hollow sections */
  ro: number;
  I1: number; I2: number; Z1: number; Z2: number; S1: number; S2: number;
  J: number; Iw: number;
  /** angle of the major principal axis from x (angles only, radians) */
  alpha: number;
  /** shear centre from the centroid, along axis 1 and axis 2 */
  e1: number; e2: number;
  /** centroid from the left face and bottom face */
  cx: number; cy: number;
  /** Ix, Iy about the geometric axes, for display */
  Ix: number; Iy: number;
}

const RHS_SIZES: [number, number, number[]][] = [
  [50, 25, [1.6, 2, 2.5, 3]],
  [65, 35, [2, 2.5, 3, 4]],
  [75, 25, [1.6, 2, 2.5]],
  [75, 50, [2, 2.5, 3, 4, 5, 6]],
  [100, 50, [2, 2.5, 3, 3.5, 4, 5, 6]],
  [125, 75, [3, 4, 5, 6]],
  [150, 50, [2, 2.5, 3, 4, 5]],
  [150, 100, [4, 5, 6, 9, 10]],
  [200, 100, [4, 5, 6, 9, 10]],
  [250, 150, [5, 6, 9, 10, 12.5, 16]],
  [300, 200, [6, 8, 10, 12.5, 16]],
  [350, 250, [8, 10, 12.5, 16]],
  [400, 200, [8, 10, 12.5, 16]],
  [400, 300, [8, 10, 12.5, 16]],
];

const rhsName = (d: number, b: number, t: number) => `${d}x${b}x${t.toFixed(1)} RHS`;

export function sectionList(family: Family): string[] {
  if (family === 'RHS') return RHS_SIZES.flatMap(([d, b, ts]) => ts.map((t) => rhsName(d, b, t)));
  if (family === 'SHS' || family === 'CHS' || family === 'UA') return sectionNames(family);
  return steelNames(family);
}

export const DEFAULT_NAME: Record<Family, string> = {
  UB: '310UB40.4', UC: '200UC46.2', PFC: '200PFC', SHS: '150x150x6.0 SHS', RHS: '200x100x6.0 RHS',
  CHS: '168.3x6.4 CHS', EA: '100x100x10 EA', UA: '150x90x10 UA',
};

const numbers = (name: string) => name.split(' ')[0].split('x').map(Number);
const massOf = (A: number) => (A * 7850) / 1e6;

/** Area, second moments and plastic moduli of a rounded rectangle, by exact corner terms. */
function roundedRect(b: number, d: number, r: number) {
  // remove the four corner spandrels from the sharp rectangle
  const a = (1 - Math.PI / 4) * r * r;
  const xbar = r > 0 ? (r * (10 - 3 * Math.PI)) / (3 * (4 - Math.PI)) : 0; // from the corner
  const own = r ** 4 * (1 - (5 * Math.PI) / 16) - a * xbar * xbar;
  const corner = (half: number) => ({ I: 4 * (own + a * (half - xbar) ** 2), S: 4 * a * (half - xbar) });
  const cx = corner(d / 2);
  const cy = corner(b / 2);
  return {
    A: b * d - 4 * a,
    Ix: (b * d ** 3) / 12 - cx.I, Iy: (d * b ** 3) / 12 - cy.I,
    Sx: (b * d * d) / 4 - cx.S, Sy: (d * b * b) / 4 - cy.S,
  };
}

const base = (family: Family, shape: Shape, name: string) => ({
  family, shape, name, ro: 0, alpha: 0, e1: 0, e2: 0, Iw: 0,
});

function box(family: Family, name: string): Section {
  const [d, b, t] = numbers(name);
  const ro = (t <= 3 ? 2 : t <= 6 ? 2.5 : 3) * t; // corner radius used for AS/NZS 1163 properties
  const out = roundedRect(b, d, ro);
  const inn = roundedRect(b - 2 * t, d - 2 * t, Math.max(ro - t, 0));
  const A = out.A - inn.A;
  const Ix = out.Ix - inn.Ix;
  const Iy = out.Iy - inn.Iy;
  const rm = Math.max(ro - t / 2, 0);
  const Ap = (b - t) * (d - t) - (4 - Math.PI) * rm * rm;
  const p = 2 * (b - t + (d - t)) - 2 * rm * (4 - Math.PI);
  return {
    ...base(family, 'BOX', name), ro, mass: massOf(A), A, d, b, tf: t, tw: t,
    I1: Ix, I2: Iy, Ix, Iy, Z1: (2 * Ix) / d, Z2: (2 * Iy) / b, S1: out.Sx - inn.Sx, S2: out.Sy - inn.Sy,
    J: (4 * Ap * Ap * t) / p + (p * t ** 3) / 3, cx: b / 2, cy: d / 2,
  };
}

function chs(name: string): Section {
  const [D, t] = numbers(name);
  const di = D - 2 * t;
  const A = (Math.PI / 4) * (D * D - di * di);
  const I = (Math.PI / 64) * (D ** 4 - di ** 4);
  const S = (D ** 3 - di ** 3) / 6;
  return {
    ...base('CHS', 'CHS', name), mass: massOf(A), A, d: D, b: D, tf: t, tw: t,
    I1: I, I2: I, Ix: I, Iy: I, Z1: (2 * I) / D, Z2: (2 * I) / D, S1: S, S2: S, J: 2 * I, cx: D / 2, cy: D / 2,
  };
}

/** UB, UC and PFC: library A, I, Z, S with J (including the root fillets) and Iw computed. */
function rolled(s: SteelSection, family: Family): Section {
  const { d, b, tf, tw } = s;
  const h = d - tf;
  let J = (2 * b * tf ** 3 + (d - 2 * tf) * tw ** 3) / 3;
  let Iw: number;
  let e1 = 0;
  const common = {
    name: s.name, mass: s.mass, A: s.A, d, b, tf, tw, I1: s.Ix, I2: s.Iy, Ix: s.Ix, Iy: s.Iy,
    Z1: s.Zx, Z2: s.Zy, S1: s.Sx, S2: s.Sy, cy: d / 2,
  };
  if (family === 'PFC') {
    const bm = b - tw / 2;
    Iw = ((tf * bm ** 3 * h * h) / 12) * ((3 * bm * tf + 2 * h * tw) / (6 * bm * tf + h * tw));
    // shear centre lies outside the back of the web, opposite the centroid
    const eWeb = (3 * bm * bm * tf) / (h * tw + 6 * bm * tf);
    e1 = -(s.c - tw / 2 + eWeb); // along x, the axis of symmetry
    return { ...base(family, 'C', s.name), ...common, J, Iw, e1, cx: s.c };
  }
  // root radius from the fillet area, then the El Darwish - Johnston junction term
  const fillets = Math.max(0, s.A - (2 * b * tf + (d - 2 * tf) * tw));
  const r = Math.sqrt(fillets / (4 - Math.PI));
  const alpha = -0.042 + (0.2204 * tw) / tf + (0.1355 * r) / tf - (0.0865 * r * tw) / tf ** 2 - (0.0725 * tw * tw) / tf ** 2;
  const D1 = ((tf + r) ** 2 + tw * (r + tw / 4)) / (2 * r + tf);
  J += 2 * alpha * D1 ** 4 - 0.42 * tf ** 4;
  Iw = (s.Iy * h * h) / 4;
  return { ...base(family, 'I', s.name), ...common, J, Iw, cx: b / 2 };
}

/** Rolled angle thicknesses that differ from the designation. */
const ACTUAL_T: Record<number, number> = { 5: 4.6, 8: 7.8, 10: 9.5 };

/** Rotate a point from the geometric axes to the principal axes. */
const toPrincipal = (x: number, y: number, a: number) => ({
  u: x * Math.cos(a) + y * Math.sin(a),
  v: -x * Math.sin(a) + y * Math.cos(a),
});

function angle(family: 'EA' | 'UA', name: string): Section | undefined {
  const [a, b, nominal] = numbers(name); // vertical leg, horizontal leg, nominal thickness
  const lib = family === 'EA' ? findSteelSection('EA', name) : undefined;
  if (family === 'EA' && !lib) return undefined;
  // actual AS/NZS 3679.1 thickness: the equal-angle table area gives it, (2b - t) t = A
  const t = lib ? Math.round((b - Math.sqrt(b * b - lib.A)) * 10) / 10 : (ACTUAL_T[nominal] ?? nominal);

  const rects = [{ x0: 0, x1: t, y0: 0, y1: a }, { x0: t, x1: b, y0: 0, y1: t }];
  const parts = rects.map((r) => ({
    A: (r.x1 - r.x0) * (r.y1 - r.y0), x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2,
    w: r.x1 - r.x0, h: r.y1 - r.y0,
  }));
  const sharpA = parts.reduce((s, p) => s + p.A, 0);
  const cxs = parts.reduce((s, p) => s + p.A * p.x, 0) / sharpA;
  const cys = parts.reduce((s, p) => s + p.A * p.y, 0) / sharpA;
  let Ix = 0;
  let Iy = 0;
  let Ixy = 0;
  parts.forEach((p) => {
    Ix += (p.w * p.h ** 3) / 12 + p.A * (p.y - cys) ** 2;
    Iy += (p.h * p.w ** 3) / 12 + p.A * (p.x - cxs) ** 2;
    Ixy += p.A * (p.x - cxs) * (p.y - cys);
  });

  const alpha = family === 'EA' ? Math.PI / 4 : 0.5 * Math.atan2(-2 * Ixy, Ix - Iy);
  // equal angle: the axis of symmetry runs from the heel at 45 degrees and is the major axis
  const cx = lib ? lib.c : cxs;
  const cy = lib ? lib.c : cys;
  const mean = (Ix + Iy) / 2;
  const R = Math.hypot((Ix - Iy) / 2, Ixy);
  const I1 = lib ? lib.Iu : mean + R;
  const I2 = lib ? lib.Iv : mean - R;
  const corners = [[0, 0], [b, 0], [b, t], [t, t], [t, a], [0, a]].map(([x, y]) => toPrincipal(x - cx, y - cy, alpha));
  const Z1 = lib ? lib.Zu : I1 / Math.max(...corners.map((c) => Math.abs(c.v)));
  const Z2 = lib ? lib.Zv : I2 / Math.max(...corners.map((c) => Math.abs(c.u)));
  const sc = toPrincipal(t / 2 - cx, t / 2 - cy, alpha);
  const A = lib ? lib.A : sharpA;
  return {
    ...base(family, 'L', name), mass: lib ? lib.mass : massOf(A), A, d: a, b, tf: t, tw: t,
    I1, I2, Ix: lib ? lib.Ix : Ix, Iy: lib ? lib.Iy : Iy, Z1, Z2, S1: 1.5 * Z1, S2: 1.5 * Z2,
    J: ((a + b - t) * t ** 3) / 3, alpha, e1: sc.u, e2: sc.v, cx, cy,
  };
}

export function findColumnSection(family: Family, name: string): Section | undefined {
  if (!sectionList(family).includes(name)) return undefined;
  if (family === 'SHS' || family === 'RHS') return box(family, name);
  if (family === 'CHS') return chs(name);
  if (family === 'EA' || family === 'UA') return angle(family, name);
  const s = findSteelSection(family, name);
  return s && rolled(s, family);
}
