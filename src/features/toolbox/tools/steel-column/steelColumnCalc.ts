// Steel column check to NZS 3404:1997: section slenderness, tension, compression, bending
// about both axes with lateral buckling, shear in both directions and combined actions.
// Units: kN, kNm, m for actions and lengths; mm and MPa for sections.
//
// Sign convention: compression positive. End moments of the same sign put the same face in
// tension at the top and the bottom (single curvature); opposite signs give double curvature.

import type { Section } from './steelColumnSections.ts';

export const PHI = 0.9;
const E = 200000;
const G = 80000;

export type SteelGrade = 'G300' | 'G350' | 'C250' | 'C350' | 'C450';

export const gradesFor = (s: Section): SteelGrade[] =>
  s.shape === 'BOX' || s.shape === 'CHS' ? ['C350', 'C450', 'C250'] : ['G300', 'G350'];

/** Yield and tensile strength. Rolled sections (AS/NZS 3679.1) vary with flange thickness. */
export function strength(grade: SteelGrade, t: number): { fy: number; fu: number } {
  switch (grade) {
    case 'G300': return { fy: t < 11 ? 320 : t <= 17 ? 300 : 280, fu: 440 };
    case 'G350': return { fy: t <= 11 ? 360 : 340, fu: 480 };
    case 'C250': return { fy: 250, fu: 320 };
    case 'C350': return { fy: 350, fu: 430 };
    default: return { fy: 450, fu: 500 };
  }
}

export interface Ends { top: number; bot: number; mid: number | null }

export interface ColumnInput {
  section: Section;
  grade: SteelGrade;
  /** column height (m) */
  L: number;
  /** effective length factors for buckling about axis 1 (x) and axis 2 (y), and twisting */
  kex: number; key: number; kez: number;
  /** effective length for lateral buckling in bending, as a factor on L (kt kl kr) */
  klb: number;
  /** axial force, compression positive (kN) */
  N: number;
  mx: Ends; my: Ends;
  /** design shears; null takes (Mtop - Mbot) / L */
  vx: number | null; vy: number | null;
  /** moment modification factor; null works it out from the moment shape */
  alphaM: number | null;
  /** sway amplification factor */
  dsx: number; dsy: number;
  /** net to gross area ratio and tension correction factor */
  anRatio: number; kt: number;
}

export type Status = 'OK' | 'NG' | '';
export interface CalcRow {
  ref: string; label: string; symbol: string; eq: string; sub: string;
  value: number | null; unit: string; status: Status;
}
export interface CheckRow {
  no: number; label: string; clause: string; demand: number; capacity: number; unit: string;
  util: number; status: Status; where: string;
}
export interface CurvePoint { m: number; n: number }
export interface Curve { axis: string; section: CurvePoint[]; member: CurvePoint[]; demand: CurvePoint }

export interface ColumnResult {
  summary: CheckRow[];
  stepSection: CalcRow[]; stepAxial: CalcRow[]; stepBending: CalcRow[]; stepShear: CalcRow[]; stepCombined: CalcRow[];
  curves: Curve[];
  warnings: string[];
  allOk: boolean; overall: string;
  fy: number;
  /** axis labels: x, y, or u, v for angles */
  ax: [string, string];
  /** design (amplified) moments and shears about the section axes */
  M1: number; M2: number; V1: number; V2: number;
  Ne: [number, number];
}

export type Outcome = ColumnResult | { error: string };
export const isColumnError = (o: Outcome): o is { error: string } => 'error' in o;

const r = (v: number, n = 3) => String(Number(v.toPrecision(n + 1)));

/** Cl 6.3.3 member slenderness reduction factor. */
export function alphaC(lambdaN: number, alphaB: number): number {
  const aa = (2100 * (lambdaN - 13.5)) / (lambdaN ** 2 - 15.3 * lambdaN + 2050);
  const l = lambdaN + aa * alphaB;
  const eta = Math.max(0, 0.00326 * (l - 13.5));
  if (l <= 0) return 1;
  const k = (l / 90) ** 2;
  const xi = (k + 1 + eta) / (2 * k);
  return Math.min(1, xi * (1 - Math.sqrt(Math.max(0, 1 - (90 / (xi * l)) ** 2))));
}

// ---------------------------------------------------------------- slenderness

interface Element { name: string; bt: number; lam: number; lp: number; ly: number; kind: 'flat1' | 'flat2' | 'grad1' | 'web' | 'chs' }

const element = (name: string, bt: number, fy: number, kind: Element['kind'], lp: number, ly: number): Element => ({
  name, bt, kind, lp, ly, lam: kind === 'chs' ? (bt * fy) / 250 : bt * Math.sqrt(fy / 250),
});

/** Table 5.2 limits for the elements in compression when bending about one axis. */
function bendingElements(s: Section, fy: number, axis: 1 | 2): Element[] {
  const cf = s.shape === 'BOX';
  if (s.shape === 'CHS') return [element('Wall', s.d / s.tw, fy, 'chs', 50, 120)];
  if (s.shape === 'L') {
    const lim: [Element['kind'], number, number] = axis === 1 ? ['flat1', 9, 16] : ['grad1', 9, 25];
    return [element('Longer leg', (s.d - s.tw) / s.tw, fy, ...lim)];
  }
  if (cf) {
    const flange = (axis === 1 ? s.b : s.d) - 2 * s.tw;
    const web = (axis === 1 ? s.d : s.b) - 2 * s.tw;
    return [
      element('Compression flange', flange / s.tw, fy, 'flat2', 30, 40),
      element('Web', web / s.tw, fy, 'web', 82, 115),
    ];
  }
  const out = s.shape === 'I' ? (s.b - s.tw) / 2 : s.b - s.tw;
  const clear = s.d - 2 * s.tf;
  if (axis === 1) {
    return [element('Flange', out / s.tf, fy, 'flat1', 9, 16), element('Web', clear / s.tw, fy, 'web', 82, 115)];
  }
  const tips = element('Flange tips', out / s.tf, fy, 'grad1', 9, 25);
  return s.shape === 'C' ? [tips, element('Web in compression', clear / s.tw, fy, 'flat2', 30, 45)] : [tips];
}

function effectiveZ(s: Section, e: Element, axis: 1 | 2): { Ze: number; cls: string } {
  const Z = axis === 1 ? s.Z1 : s.Z2;
  const Zc = Math.min(axis === 1 ? s.S1 : s.S2, 1.5 * Z);
  if (e.lam <= e.lp) return { Ze: Zc, cls: 'compact' };
  if (e.lam <= e.ly) return { Ze: Z + ((e.ly - e.lam) / (e.ly - e.lp)) * (Zc - Z), cls: 'non-compact' };
  const q = e.ly / e.lam;
  if (e.kind === 'chs') return { Ze: Math.min(Z * Math.sqrt(q), Z * (2 * q) ** 2), cls: 'slender' };
  return { Ze: e.kind === 'grad1' ? Z * q * q : Z * q, cls: 'slender' };
}

/** Table 6.2.4: form factor from the effective widths in uniform compression. */
function formFactor(s: Section, fy: number): { kf: number; text: string } {
  const root = Math.sqrt(fy / 250);
  if (s.shape === 'CHS') {
    const lam = (s.d / s.tw) * (fy / 250);
    const q = 82 / lam;
    const de = s.d * Math.min(1, Math.sqrt(q), (3 * q) ** 2);
    const Ae = (Math.PI / 4) * (de * de - (de - 2 * s.tw) ** 2);
    const kf = de >= s.d ? 1 : Math.min(1, Ae / s.A);
    return { kf, text: `do/t fy/250 = ${r(lam)}, limit 82, de = ${r(de)} mm` };
  }
  let lost = 0;
  const parts: string[] = [];
  const reduce = (label: string, b: number, t: number, ley: number, count: number) => {
    const lam = (b / t) * root;
    const be = Math.min(b, (b * ley) / lam);
    lost += count * (b - be) * t;
    parts.push(`${label} ${r(lam)}/${ley}`);
  };
  if (s.shape === 'BOX') {
    reduce('b face', s.b - 2 * s.tw, s.tw, 40, 2);
    reduce('d face', s.d - 2 * s.tw, s.tw, 40, 2);
  } else if (s.shape === 'L') {
    reduce('leg d', s.d - s.tw, s.tw, 16, 1);
    reduce('leg b', s.b - s.tw, s.tw, 16, 1);
  } else {
    reduce('flange', s.shape === 'I' ? (s.b - s.tw) / 2 : s.b - s.tw, s.tf, 16, s.shape === 'I' ? 4 : 2);
    reduce('web', s.d - 2 * s.tf, s.tw, 45, 1);
  }
  return { kf: Math.max(0, 1 - lost / s.A), text: `λe/λey: ${parts.join(', ')}` };
}

const compressionAlphaB = (s: Section, kf: number): number => {
  if (s.shape === 'BOX' || s.shape === 'CHS') return -0.5;
  if (s.shape === 'I') return 0;
  return kf < 1 ? 1 : 0.5;
};

// ---------------------------------------------------------------- torsion

/** Lowest elastic buckling load (N) allowing for twist: cubic for a general section. */
function torsionalLoad(N1: number, N2: number, Nz: number, x0: number, y0: number, ro2: number): number {
  const g = (P: number) =>
    (P - N1) * (P - N2) * (P - Nz) * ro2 - P * P * (P - N2) * x0 * x0 - P * P * (P - N1) * y0 * y0;
  // x0 (along axis 1) couples twist with N1, buckling about axis 1; y0 couples it with N2
  const top = Math.min(N1, N2, Nz);
  let lo = 0;
  let hi = top;
  if (g(hi) * g(lo) > 0) return top;
  for (let i = 0; i < 80; i += 1) {
    const m = (lo + hi) / 2;
    if (g(lo) * g(m) <= 0) hi = m; else lo = m;
  }
  return (lo + hi) / 2;
}

// ---------------------------------------------------------------- moments

/** Largest end shear from the moment shape: the slope of the line or parabola at either end. */
export function endShear(m: Ends, L: number): number {
  const curve = m.mid === null ? 0 : 2 * (m.top + m.bot - 2 * m.mid);
  return (Math.abs(m.top - m.bot) + Math.abs(curve)) / L;
}

/** Cl 5.6.1.1(a) moment modification factor from the quarter-point moments. */
function momentShape(m: Ends): { alphaM: number; max: number; betaM: number } {
  const at = (t: number) => {
    if (m.mid === null) return m.bot + (m.top - m.bot) * t;
    const a = 2 * (m.top + m.bot - 2 * m.mid);
    return a * t * t + (m.top - m.bot - a) * t + m.bot;
  };
  let max = 0;
  for (let i = 0; i <= 100; i += 1) max = Math.max(max, Math.abs(at(i / 100)));
  const q = Math.sqrt(at(0.25) ** 2 + at(0.5) ** 2 + at(0.75) ** 2);
  const alphaM = max === 0 ? 1 : q === 0 ? 2.5 : Math.min(2.5, (1.7 * max) / q);
  const big = Math.abs(m.top) >= Math.abs(m.bot) ? m.top : m.bot;
  const small = big === m.top ? m.bot : m.top;
  // βm is positive for reverse (double) curvature
  const betaM = big === 0 ? -1 : -small / big;
  return { alphaM, max, betaM };
}

export function solveColumn(input: ColumnInput): Outcome {
  const s = input.section;
  const { L, N } = input;
  if (!(L > 0)) return { error: 'Column height must be positive.' };
  if (![input.kex, input.key, input.kez, input.klb].every((k) => k > 0)) return { error: 'Effective length factors must be positive.' };
  if (!(input.anRatio > 0 && input.anRatio <= 1)) return { error: 'An / Ag must be between 0 and 1.' };
  if (!(input.kt > 0 && input.kt <= 1)) return { error: 'kt must be between 0 and 1.' };
  if (!(input.dsx >= 1 && input.dsy >= 1)) return { error: 'Sway amplification factors must be 1.0 or more.' };
  if (input.alphaM !== null && !(input.alphaM > 0)) return { error: 'αm must be positive.' };

  const angle = s.shape === 'L';
  const ax: [string, string] = angle ? ['u', 'v'] : ['x', 'y'];
  const { fy, fu } = strength(input.grade, s.tf);
  const warnings: string[] = [];
  const summary: CheckRow[] = [];
  const stepSection: CalcRow[] = [];
  const stepAxial: CalcRow[] = [];
  const stepBending: CalcRow[] = [];
  const stepShear: CalcRow[] = [];
  const stepCombined: CalcRow[] = [];
  const counts = new Map<CalcRow[], number>();
  const push = (
    list: CalcRow[], prefix: string, label: string, symbol: string, eq: string, sub: string,
    value: number | null, unit: string, status: Status = '',
  ) => {
    const k = (counts.get(list) ?? 0) + 1;
    counts.set(list, k);
    list.push({ ref: `${prefix}${k}`, label, symbol, eq, sub, value, unit, status });
  };
  const check = (label: string, clause: string, demand: number, capacity: number, unit: string, where = '') => {
    const util = capacity > 0 ? demand / capacity : demand > 0 ? Infinity : 0;
    summary.push({
      no: summary.length + 1, label, clause, demand, capacity, unit, util,
      status: util <= 1.0005 ? 'OK' : 'NG', where,
    });
  };

  // ---- section
  push(stepSection, '1.', 'Yield stress', 'fy', `${input.grade}, thickness ${s.tf} mm`, '', fy, 'MPa');
  push(stepSection, '1.', 'Gross area', 'Ag', 'section table', s.name, s.A, 'mm2');
  push(stepSection, '1.', `Second moment ${ax[0]}`, `I${ax[0]}`, '', '', s.I1 / 1e6, '10^6 mm4');
  push(stepSection, '1.', `Second moment ${ax[1]}`, `I${ax[1]}`, '', '', s.I2 / 1e6, '10^6 mm4');
  push(stepSection, '1.', 'Torsion constant', 'J', '', '', s.J / 1e3, '10^3 mm4');
  if (s.Iw > 0) push(stepSection, '1.', 'Warping constant', 'Iw', '', '', s.Iw / 1e9, '10^9 mm6');
  if (angle) push(stepSection, '1.', 'Principal axis u from x', 'α', '', '', (s.alpha * 180) / Math.PI, 'deg');

  const Ze: [number, number] = [0, 0];
  const cls: [string, string] = ['', ''];
  ([1, 2] as const).forEach((axis) => {
    const els = bendingElements(s, fy, axis);
    // the governing element is the one giving the smallest effective modulus
    const best = els.map((e) => ({ e, ...effectiveZ(s, e, axis) })).reduce((a, b) => (b.Ze < a.Ze ? b : a));
    Ze[axis - 1] = best.Ze;
    cls[axis - 1] = best.cls;
    const name = ax[axis - 1];
    push(stepSection, '1.', `Slenderness, bending ${name}`, 'λs / λsp / λsy', 'Table 5.2',
      els.map((e) => `${e.name}: ${r(e.lam)} / ${e.lp} / ${e.ly}`).join('; '), best.e.lam, best.cls);
    push(stepSection, '1.', `Effective modulus ${name}`, `Ze${name}`, 'Cl 5.2.3 to 5.2.5',
      `Z = ${r((axis === 1 ? s.Z1 : s.Z2) / 1e3, 4)}, S = ${r((axis === 1 ? s.S1 : s.S2) / 1e3, 4)}`, best.Ze / 1e3, '10^3 mm3');
  });
  const { kf, text: kfText } = formFactor(s, fy);
  push(stepSection, '1.', 'Form factor', 'kf', 'Ae / Ag (Cl 6.2)', kfText, kf, '');

  // ---- axial
  const comp = Math.max(N, 0);
  const tens = Math.max(-N, 0);
  const An = input.anRatio * s.A;
  const Ns = (kf * An * fy) / 1e3;
  push(stepAxial, '2.', 'Section compression capacity', 'φNs', 'φ kf An fy (Cl 6.2)',
    `0.9 x ${r(kf)} x ${r(An, 4)} x ${fy}`, PHI * Ns, 'kN');

  const i1 = Math.sqrt(s.I1 / s.A);
  const i2 = Math.sqrt(s.I2 / s.A);
  const Le1 = (angle ? Math.max(input.kex, input.key) : input.kex) * L * 1000;
  const Le2 = (angle ? Math.max(input.kex, input.key) : input.key) * L * 1000;
  const Lz = input.kez * L * 1000;
  const euler = (I: number, Le: number) => (Math.PI ** 2 * E * I) / Le ** 2;
  const ab = compressionAlphaB(s, kf);
  const Nc: [number, number] = [0, 0];
  ([[Le1, i1], [Le2, i2]] as const).forEach(([Le, ri], k) => {
    const name = ax[k];
    const ln = (Le / ri) * Math.sqrt(kf) * Math.sqrt(fy / 250);
    const ac = alphaC(ln, ab);
    Nc[k] = Math.min(ac * Ns, (ac * kf * s.A * fy) / 1e3);
    push(stepAxial, '2.', `Modified slenderness ${name}`, `λn${name}`, '(Le/r) √kf √(fy/250)',
      `(${r(Le, 4)} / ${r(ri)}) x √${r(kf)} x √(${fy}/250)`, ln, '');
    push(stepAxial, '2.', `Member capacity about ${name}`, `φNc${name}`, 'φ αc Ns (Cl 6.3.3)',
      `αb = ${ab}, αc = ${r(ac)}`, PHI * Nc[k], 'kN');
    if (comp > 0 && Le / ri > 200) warnings.push(`Le/r about ${name} is ${r(Le / ri)}, above the usual limit of 200.`);
    if (tens > 0 && Le / ri > 300) warnings.push(`L/r about ${name} is ${r(Le / ri)}, above the usual tension limit of 300.`);
  });

  // twisting and flexural-torsional buckling (open sections)
  let NcT = Infinity;
  if (s.shape === 'C' || s.shape === 'L' || s.shape === 'I') {
    const x0 = s.e1;
    const y0 = s.e2;
    const ro2 = (s.I1 + s.I2) / s.A + x0 * x0 + y0 * y0;
    const Nz = (G * s.J + (Math.PI ** 2 * E * s.Iw) / Lz ** 2) / ro2;
    const Noc = torsionalLoad(euler(s.I1, Le1), euler(s.I2, Le2), Nz, x0, y0, ro2);
    const ln = 88.86 * Math.sqrt((kf * s.A * fy) / Noc);
    const ac = alphaC(ln, ab);
    NcT = (ac * kf * An * fy) / 1e3;
    push(stepAxial, '2.', 'Elastic buckling load with twist', 'Noc', s.shape === 'I' ? 'torsional' : 'flexural-torsional',
      `Noz = ${r(Nz / 1e3)} kN, x0 = ${r(x0)}, y0 = ${r(y0)} mm`, Noc / 1e3, 'kN');
    push(stepAxial, '2.', 'Capacity allowing for twist', 'φNct', 'φ αc Ns with λn = 88.86 √(Ns/Noc)',
      `λn = ${r(ln)}, αc = ${r(ac)}`, PHI * NcT, 'kN');
  }
  const NcMin = Math.min(Nc[0], Nc[1], NcT);

  const Nty = (s.A * fy) / 1e3;
  const Ntu = (0.85 * input.kt * An * fu) / 1e3;
  const Nt = Math.min(Nty, Ntu);
  if (tens > 0) {
    push(stepAxial, '2.', 'Tension capacity', 'φNt', 'φ min(Ag fy, 0.85 kt An fu) (Cl 7.2)',
      `0.9 x min(${r(Nty, 4)}, ${r(Ntu, 4)})`, PHI * Nt, 'kN');
    check('Axial tension', '7.1', tens, PHI * Nt, 'kN', Nty <= Ntu ? 'gross yield' : 'net fracture');
  } else {
    check('Axial compression, section', '6.2', comp, PHI * Ns, 'kN');
    check(`Member compression, ${ax[0]} buckling`, '6.3', comp, PHI * Nc[0], 'kN');
    check(`Member compression, ${ax[1]} buckling`, '6.3', comp, PHI * Nc[1], 'kN');
    if (NcT < Math.min(Nc[0], Nc[1]) * 0.999) {
      check('Member compression with twist', '6.3', comp, PHI * NcT, 'kN', 'torsional mode governs');
    }
  }

  // ---- design moments about the section axes
  const gx = momentShape(input.mx);
  const gy = momentShape(input.my);
  const amplify = (I: number, k: number, g: typeof gx, hasMid: boolean, ds: number, name: string) => {
    if (comp <= 0) return 1;
    const Nomb = euler(I, Math.min(k, 1) * L * 1000) / 1e3;
    const cm = hasMid ? 1 : Math.min(1, 0.6 - 0.4 * g.betaM);
    if (comp >= Nomb) {
      // unstable: moments cannot be amplified, so report it as a failed check
      check(`Elastic buckling, moment ${name}`, '4.4', comp, Nomb, 'kN', 'moments not amplified');
      warnings.push(`N* is at or above the elastic buckling load for moment ${name} (Nomb = ${r(Nomb)} kN): the column is unstable.`);
      return ds;
    }
    const d = Math.max(1, cm / (1 - comp / Nomb), ds);
    push(stepBending, '3.', `Moment amplification, geometric ${name}`, `δ${name}`, 'max(cm / (1 - N*/Nomb), δs) (Cl 4.4)',
      `cm = ${r(cm)}, Nomb = ${r(Nomb, 4)} kN, βm = ${r(g.betaM)}, δs = ${ds}`, d, '');
    return d;
  };
  // angles: amplify with the weaker principal axis
  const kAngle = Math.max(input.kex, input.key);
  const dx = amplify(angle ? s.I2 : s.I1, angle ? kAngle : input.kex, gx, input.mx.mid !== null, input.dsx, 'x');
  const dy = amplify(s.I2, angle ? kAngle : input.key, gy, input.my.mid !== null, input.dsy, 'y');
  const Mgx = gx.max * dx;
  const Mgy = gy.max * dy;
  const ca = Math.abs(Math.cos(s.alpha));
  const sa = Math.abs(Math.sin(s.alpha));
  const M1 = angle ? Mgx * ca + Mgy * sa : Mgx;
  const M2 = angle ? Mgx * sa + Mgy * ca : Mgy;
  push(stepBending, '3.', `Design moment about ${ax[0]}`, `M*${ax[0]}`, angle ? '|M*x cos α| + |M*y sin α|' : 'δ max |M*x|',
    angle ? `${r(Mgx)} x ${r(ca)} + ${r(Mgy)} x ${r(sa)}` : `${r(dx)} x ${r(gx.max)}`, M1, 'kNm');
  push(stepBending, '3.', `Design moment about ${ax[1]}`, `M*${ax[1]}`, angle ? '|M*x sin α| + |M*y cos α|' : 'δ max |M*y|',
    angle ? `${r(Mgx)} x ${r(sa)} + ${r(Mgy)} x ${r(ca)}` : `${r(dy)} x ${r(gy.max)}`, M2, 'kNm');

  // ---- bending capacity
  const Ms: [number, number] = [(fy * Ze[0]) / 1e6, (fy * Ze[1]) / 1e6];
  push(stepBending, '3.', `Section moment capacity ${ax[0]}`, `φMs${ax[0]}`, 'φ fy Ze (Cl 5.2)',
    `0.9 x ${fy} x ${r(Ze[0] / 1e3, 4)}e3`, PHI * Ms[0], 'kNm');
  push(stepBending, '3.', `Section moment capacity ${ax[1]}`, `φMs${ax[1]}`, 'φ fy Ze (Cl 5.2)',
    `0.9 x ${fy} x ${r(Ze[1] / 1e3, 4)}e3`, PHI * Ms[1], 'kNm');

  let Mb = Ms[0];
  const ltb = s.shape !== 'CHS' && s.I1 > s.I2 * 1.01;
  if (ltb) {
    const Le = input.klb * L * 1000;
    const Py = euler(s.I2, Le);
    const Mo = Math.sqrt(Py * (G * s.J + (Math.PI ** 2 * E * s.Iw) / Le ** 2)) / 1e6;
    const as = 0.6 * (Math.sqrt((Ms[0] / Mo) ** 2 + 3) - Ms[0] / Mo);
    const am = input.alphaM ?? (angle ? 1 : momentShape(input.mx).alphaM);
    Mb = Math.min(am * as * Ms[0], Ms[0]);
    push(stepBending, '3.', 'Reference buckling moment', 'Mo', '√[(π²EIy/Le²)(GJ + π²EIw/Le²)] (Cl 5.6.1)',
      `Le = ${r(Le, 4)} mm`, Mo, 'kNm');
    push(stepBending, '3.', 'Slenderness reduction factor', 'αs', '0.6 [√((Ms/Mo)² + 3) - Ms/Mo]',
      `Ms/Mo = ${r(Ms[0] / Mo)}`, as, '');
    push(stepBending, '3.', 'Moment modification factor', 'αm', input.alphaM !== null ? 'typed value' : '1.7 Mm / √(M2² + M3² + M4²) ≤ 2.5',
      '', am, '');
  }
  push(stepBending, '3.', `Member moment capacity ${ax[0]}`, `φMb${ax[0]}`, ltb ? 'φ αm αs Ms ≤ φMs' : 'no lateral buckling: φMs',
    '', PHI * Mb, 'kNm');

  if (M1 > 0) check(`Bending about ${ax[0]}`, ltb ? '5.6' : '5.2', M1, PHI * Mb, 'kNm', ltb ? 'member capacity' : 'section');
  if (M2 > 0) check(`Bending about ${ax[1]}`, '5.2', M2, PHI * Ms[1], 'kNm', 'section');

  // ---- shear
  const Vgx = input.vx !== null ? Math.abs(input.vx) : endShear(input.my, L); // along x, goes with My
  const Vgy = input.vy !== null ? Math.abs(input.vy) : endShear(input.mx, L); // along y, goes with Mx
  const V1 = angle ? Vgy * ca + Vgx * sa : Vgy; // accompanies M about axis 1
  const V2 = angle ? Vgy * sa + Vgx * ca : Vgx;

  const webShear = (dp: number, t: number, Aw: number) => {
    const lam = (dp / t) * Math.sqrt(fy / 250);
    const av = Math.min(1, (82 / lam) ** 2);
    return { V: (av * 0.6 * fy * Aw) / 1e3, lam, av };
  };
  /** capacity for shear along x or y */
  const shearCapacity = (dir: 'x' | 'y'): { V: number; eq: string; sub: string } => {
    if (s.shape === 'CHS') return { V: (0.36 * fy * s.A) / 1e3, eq: '0.36 fy Ae', sub: `0.36 x ${fy} x ${r(s.A, 4)}` };
    if (s.shape === 'L') {
      const leg = dir === 'y' ? s.d : s.b;
      return { V: (0.833 * 0.6 * fy * leg * s.tw) / 1e3, eq: '0.833 x 0.6 fy b t (one leg)', sub: `leg ${leg} x ${s.tw}` };
    }
    if (s.shape === 'BOX') {
      const depth = dir === 'y' ? s.d : s.b;
      const width = dir === 'y' ? s.b : s.d;
      const I = dir === 'y' ? s.Ix : s.Iy;
      const t = s.tw;
      const dp = depth - 2 * t;
      const Aw = 2 * dp * t;
      // peak to average web shear stress at the neutral axis of a thin box
      const Q = width * t * (depth / 2 - t / 2) + 2 * t * (depth / 2 - t) * ((depth / 2 - t) / 2);
      const ratio = Math.max(1, (Q / (I * 2 * t)) * Aw);
      const w = webShear(dp, t, Aw);
      const V = Math.min(w.V, (2 * w.V) / (0.9 + ratio));
      return { V, eq: '2 Vu / (0.9 + f*vm/f*va) ≤ Vu, two webs', sub: `Aw = ${r(Aw, 4)}, ratio = ${r(ratio)}, αv = ${r(w.av)}` };
    }
    if (dir === 'y') {
      const dp = s.d - 2 * s.tf;
      const w = webShear(dp, s.tw, s.d * s.tw);
      return { V: w.V, eq: 'αv 0.6 fy Aw (web)', sub: `Aw = ${s.d} x ${s.tw}, dp/tw √(fy/250) = ${r(w.lam)}, αv = ${r(w.av)}` };
    }
    return {
      V: (0.833 * 0.6 * fy * 2 * s.b * s.tf) / 1e3, eq: '0.833 x 0.6 fy (2 bf tf) (flanges)', sub: `2 x ${s.b} x ${s.tf}`,
    };
  };

  const moment = { y: { m: M1, ms: Ms[0] }, x: { m: M2, ms: Ms[1] } };
  (['y', 'x'] as const).forEach((dir) => {
    const demand = dir === 'y' ? Vgy : Vgx;
    const cap = shearCapacity(dir);
    let { m, ms } = moment[dir];
    if (angle) ({ m, ms } = M1 / Ms[0] >= M2 / Ms[1] ? { m: M1, ms: Ms[0] } : { m: M2, ms: Ms[1] });
    if (s.shape === 'CHS') ({ m, ms } = { m: Math.hypot(M1, M2), ms: Ms[0] });
    const ratio = m / (PHI * ms);
    const reduction = ratio <= 0.75 ? 1 : Math.max(0, 2.2 - 1.6 * Math.min(ratio, 1));
    push(stepShear, '4.', `Shear capacity along ${dir}`, `φVv${dir}`, cap.eq, cap.sub, PHI * cap.V, 'kN');
    push(stepShear, '4.', `Reduced for coexisting moment`, `φVvm${dir}`, 'Cl 5.12.3: 2.2 - 1.6 M*/φMs when M* > 0.75 φMs',
      `M*/φMs = ${r(ratio)}, factor = ${r(reduction)}`, PHI * cap.V * reduction, 'kN');
    if (demand > 0) check(`Shear along ${dir}`, '5.11, 5.12', demand, PHI * cap.V * reduction, 'kN', reduction < 1 ? 'with moment' : '');
  });
  if (s.shape === 'CHS' && Vgx > 0 && Vgy > 0) {
    const ratio = Math.hypot(M1, M2) / (PHI * Ms[0]);
    const reduction = ratio <= 0.75 ? 1 : 2.2 - 1.6 * Math.min(ratio, 1);
    check('Shear, resultant', '5.11, 5.12', Math.hypot(Vgx, Vgy), (PHI * reduction * 0.36 * fy * s.A) / 1e3, 'kN', 'round section');
  }

  // ---- combined actions
  const compactPair = s.shape === 'I' || s.shape === 'BOX';
  const Nsec = tens > 0 ? Nt : Ns;
  const Nax = tens > 0 ? tens : comp;

  const reduced = (axis: 0 | 1, n: number) => {
    const m = Ms[axis];
    const left = Math.max(0, 1 - n);
    if (compactPair && cls[axis] === 'compact' && kf >= 1) {
      if (axis === 0) return Math.min(m, 1.18 * m * left);
      if (s.shape === 'I') return Math.min(m, 1.19 * m * Math.max(0, 1 - n * n));
      return Math.min(m, 1.18 * m * left);
    }
    return m * left;
  };
  const betaIn = (axis: 0 | 1) => {
    const [ends, g] = axis === 0 ? [input.mx, gx] : [input.my, gy];
    return ends.mid === null ? g.betaM : -1;
  };
  /** in-plane member capacity, Cl 8.4.2 */
  const inPlane = (axis: 0 | 1, n: number) => {
    const m = Ms[axis];
    const left = Math.max(0, 1 - n);
    const k = axis === 0 ? input.kex : input.key;
    if (compactPair && cls[axis] === 'compact' && kf >= 1 && k <= 1) {
      // a typed mid-height moment means load between the ends: βm = -1 (Cl 8.4.2.2)
      const c = ((1 + betaIn(axis)) / 2) ** 3;
      return Math.min(reduced(axis, n * NcBase(axis) / Ns), m * ((1 - c) * left + 1.18 * c * Math.sqrt(left)));
    }
    return Math.min(reduced(axis, n * NcBase(axis) / Ns), m * left);
  };
  // in-plane check uses an effective length factor no greater than 1
  const NcBase = (axis: 0 | 1) => {
    const k = angle ? Math.max(input.kex, input.key) : axis === 0 ? input.kex : input.key;
    const Le = Math.min(k, 1) * L * 1000;
    const ln = (Le / (axis === 0 ? i1 : i2)) * Math.sqrt(kf) * Math.sqrt(fy / 250);
    return (alphaC(ln, ab) * kf * An * fy) / 1e3;
  };
  const outPlaneNc = Math.min(Nc[1], NcT);

  if (M1 > 0 || M2 > 0) {
    const ns = Nax / (PHI * Nsec);
    const Mr1 = reduced(0, ns);
    const Mr2 = reduced(1, ns);
    push(stepCombined, '5.', `Section capacity reduced for axial ${ax[0]}`, `φMr${ax[0]}`, 'Cl 8.3.2', `N*/φNs = ${r(ns)}`, PHI * Mr1, 'kNm');
    push(stepCombined, '5.', `Section capacity reduced for axial ${ax[1]}`, `φMr${ax[1]}`, 'Cl 8.3.3', `N*/φNs = ${r(ns)}`, PHI * Mr2, 'kNm');

    // section, Cl 8.3.4
    let secUtil: number;
    let secHow: string;
    if (s.shape === 'CHS') {
      secUtil = ns + Math.hypot(M1, M2) / (PHI * Ms[0]);
      secHow = 'N*/φNs + √(M*x² + M*y²)/φMs';
    } else {
      const linear = ns + M1 / (PHI * Ms[0]) + M2 / (PHI * Ms[1]);
      secUtil = linear;
      secHow = 'N*/φNs + M*/φMs (both axes)';
      if (compactPair && cls[0] === 'compact' && cls[1] === 'compact' && kf >= 1 && ns < 1) {
        const gamma = Math.min(2, 1.4 + ns);
        const power = Math.max((M1 / (PHI * Mr1)) ** gamma + (M2 / (PHI * Mr2)) ** gamma, ns);
        if (power < linear) { secUtil = power; secHow = `(M*x/φMrx)^γ + (M*y/φMry)^γ, γ = ${r(gamma)}`; }
      }
    }
    push(stepCombined, '5.', 'Section interaction', '', secHow, 'Cl 8.3.4', secUtil, '≤ 1.0', secUtil <= 1.0005 ? 'OK' : 'NG');
    check('Combined actions, section', '8.3.4', secUtil, 1, '-', ns >= 1 ? 'axial alone exceeds capacity' : '');

    // member, Cl 8.4
    const n1 = tens > 0 ? 0 : comp / (PHI * NcBase(0));
    const n2 = tens > 0 ? 0 : comp / (PHI * NcBase(1));
    const Mi1 = tens > 0 ? Mr1 : inPlane(0, n1);
    const Mi2 = tens > 0 ? Mr2 : inPlane(1, n2);
    const Mo = tens > 0
      ? Math.min(Mr1, Mb * (1 + tens / (PHI * Nt)))
      : Mb * Math.max(0, 1 - comp / (PHI * outPlaneNc));
    const Mc = Math.min(Mi1, Mo);
    if (tens === 0) {
      push(stepCombined, '5.', `In-plane member capacity ${ax[0]}`, `φMi${ax[0]}`, 'Cl 8.4.2', `N*/φNc${ax[0]} = ${r(n1)}, βm = ${r(betaIn(0))}`, PHI * Mi1, 'kNm');
      push(stepCombined, '5.', `In-plane member capacity ${ax[1]}`, `φMi${ax[1]}`, 'Cl 8.4.2', `N*/φNc${ax[1]} = ${r(n2)}, βm = ${r(betaIn(1))}`, PHI * Mi2, 'kNm');
    }
    push(stepCombined, '5.', 'Out-of-plane member capacity', `φMo${ax[0]}`,
      tens > 0 ? 'φMbx (1 + N*/φNt) ≤ φMrx (Cl 8.4.4.2)' : 'φMbx (1 - N*/φNcy) (Cl 8.4.4.1)',
      `φMbx = ${r(PHI * Mb)}`, PHI * Mo, 'kNm');
    const term = (m: number, cap: number) => (m === 0 ? 0 : cap > 0 ? m / (PHI * cap) : Infinity);
    let memUtil: number;
    let memHow: string;
    if (M1 > 0 && M2 > 0) {
      if (s.shape === 'CHS') {
        memUtil = term(Math.hypot(M1, M2), Math.min(Mc, Mi2));
        memHow = 'resultant M* / φ min(Mi, Mo)';
      } else if (angle) {
        memUtil = term(M1, Mc) + term(M2, Mi2);
        memHow = 'linear sum (angle)';
      } else {
        memUtil = term(M1, Mc) ** 1.4 + term(M2, Mi2) ** 1.4;
        memHow = '(M*x/φMcx)^1.4 + (M*y/φMiy)^1.4, Cl 8.4.5';
      }
    } else if (M1 > 0) {
      memUtil = term(M1, Mc);
      memHow = 'M*x / φ min(Mix, Mox)';
    } else {
      memUtil = term(M2, Mi2);
      memHow = 'M*y / φMiy';
    }
    if (tens === 0) memUtil = Math.max(memUtil, comp / (PHI * NcMin));
    push(stepCombined, '5.', 'Member interaction', '', memHow, 'Cl 8.4', memUtil, '≤ 1.0', memUtil <= 1.0005 ? 'OK' : 'NG');
    check('Combined actions, member', '8.4', memUtil, 1, '-', Number.isFinite(memUtil) ? '' : 'axial leaves no moment capacity');
  }

  // ---- interaction diagrams
  const steps = Array.from({ length: 41 }, (_, i) => i / 40);
  const curves: Curve[] = ([0, 1] as const).map((k) => {
    const demandM = k === 0 ? M1 : M2;
    const sectionCurve = steps.map((t) => ({ n: PHI * Nsec * t, m: PHI * reduced(k, t) }));
    const top = tens > 0 ? Nt : k === 0 ? Math.min(NcBase(0), outPlaneNc) : NcBase(1);
    const memberCurve = steps.map((t) => {
      const n = PHI * top * t;
      let m: number;
      if (tens > 0) m = k === 0 ? Math.min(reduced(0, t), Mb * (1 + n / (PHI * Nt))) : reduced(1, t);
      else if (k === 0) m = Math.min(inPlane(0, n / (PHI * NcBase(0))), Mb * Math.max(0, 1 - n / (PHI * outPlaneNc)));
      else m = inPlane(1, n / (PHI * NcBase(1)));
      return { n, m: PHI * m };
    });
    return { axis: ax[k], section: sectionCurve, member: memberCurve, demand: { n: Nax, m: demandM } };
  });

  // ---- warnings
  if (angle) {
    warnings.push('Angle: the column is assumed loaded through its centroid. Eccentricity from a one-leg end connection must be entered as end moments (Cl 8.4.6 for truss members is not applied).');
    warnings.push('Angle: buckling about u and v uses the larger of kex and key. Bending moments are resolved into principal axes and added without regard to sign (conservative).');
  }
  if (s.shape === 'C') warnings.push('Channel: moments are assumed applied through the shear centre; add torsion checks if the load is eccentric to it.');
  if (s.shape === 'BOX' && input.grade !== 'C250') warnings.push('Cold-formed hollow section: check weld and heat-affected zone requirements at connections.');

  const allOk = summary.every((x) => x.status === 'OK');
  return {
    summary, stepSection, stepAxial, stepBending, stepShear, stepCombined, curves, warnings,
    allOk, overall: allOk ? 'PASS' : 'FAIL', fy, ax, M1, M2, V1, V2,
    Ne: [PHI * Nc[0], PHI * Nc[1]],
  };
}
