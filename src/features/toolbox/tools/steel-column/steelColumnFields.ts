// Inputs of the steel column tool: the fields, their defaults and how cells become numbers.

import { parseNumber } from '../../units.ts';
import { solveColumn, gradesFor, type ColumnInput, type Outcome } from './steelColumnCalc.ts';
import { DEFAULT_NAME, FAMILIES, findColumnSection, sectionList, type Family } from './steelColumnSections.ts';

export type FieldKey =
  | 'family' | 'name' | 'grade' | 'L' | 'kex' | 'key' | 'kez' | 'klb'
  | 'N' | 'mxt' | 'mxb' | 'mxm' | 'myt' | 'myb' | 'mym' | 'vx' | 'vy'
  | 'alphaM' | 'dsx' | 'dsy' | 'anRatio' | 'kt';

export type FieldValues = Record<FieldKey, string>;

export interface FieldDef {
  key: FieldKey; label: string; symbol: string; unit: string; note?: string;
  options?: 'family' | 'name' | 'grade';
  /** may be left blank */
  optional?: boolean;
}

export const GROUPS: { title: string; fields: FieldDef[] }[] = [
  {
    title: '1. Section',
    fields: [
      { key: 'family', label: 'Section type', symbol: '', unit: '', options: 'family' },
      { key: 'name', label: 'Section', symbol: '', unit: '', options: 'name' },
      { key: 'grade', label: 'Steel grade', symbol: '', unit: '', options: 'grade' },
      { key: 'anRatio', label: 'Net to gross area', symbol: 'An/Ag', unit: '-', note: '1.0 with no holes' },
      { key: 'kt', label: 'Tension correction factor', symbol: 'kt', unit: '-', note: 'Cl 7.3' },
    ],
  },
  {
    title: '2. Column and restraint',
    fields: [
      { key: 'L', label: 'Height between restraints', symbol: 'L', unit: 'm' },
      { key: 'kex', label: 'Effective length factor, x-x', symbol: 'kex', unit: '-', note: 'angles: u and v use the larger' },
      { key: 'key', label: 'Effective length factor, y-y', symbol: 'key', unit: '-' },
      { key: 'kez', label: 'Effective length factor, twist', symbol: 'kez', unit: '-' },
      { key: 'klb', label: 'Lateral buckling length factor', symbol: 'kt kl kr', unit: '-', note: 'Cl 5.6.3' },
    ],
  },
  {
    title: '3. Design actions (ultimate)',
    fields: [
      { key: 'N', label: 'Axial force', symbol: 'N*', unit: 'kN', note: '+ compression, - tension' },
      { key: 'mxt', label: 'Moment about x, top', symbol: 'M*x top', unit: 'kNm' },
      { key: 'mxb', label: 'Moment about x, bottom', symbol: 'M*x bot', unit: 'kNm', note: 'same sign: single curvature' },
      { key: 'mxm', label: 'Moment about x, mid-height', symbol: 'M*x mid', unit: 'kNm', note: 'blank: straight line', optional: true },
      { key: 'myt', label: 'Moment about y, top', symbol: 'M*y top', unit: 'kNm' },
      { key: 'myb', label: 'Moment about y, bottom', symbol: 'M*y bot', unit: 'kNm' },
      { key: 'mym', label: 'Moment about y, mid-height', symbol: 'M*y mid', unit: 'kNm', note: 'blank: straight line', optional: true },
      { key: 'vx', label: 'Shear along x (with My)', symbol: 'V*x', unit: 'kN', note: 'blank: from end moments', optional: true },
      { key: 'vy', label: 'Shear along y (with Mx)', symbol: 'V*y', unit: 'kN', note: 'blank: from end moments', optional: true },
    ],
  },
  {
    title: '4. Analysis factors',
    fields: [
      { key: 'alphaM', label: 'Moment modification factor', symbol: 'αm', unit: '-', note: 'blank: from moment shape', optional: true },
      { key: 'dsx', label: 'Sway amplification, Mx', symbol: 'δs x', unit: '-', note: '1.0 if braced (Cl 4.4)' },
      { key: 'dsy', label: 'Sway amplification, My', symbol: 'δs y', unit: '-' },
    ],
  },
];

export const FIELDS: FieldDef[] = GROUPS.flatMap((g) => g.fields);

export const defaultValues = (): FieldValues => ({
  family: 'UC', name: DEFAULT_NAME.UC, grade: 'G300', anRatio: '1', kt: '1',
  L: '4', kex: '1', key: '1', kez: '1', klb: '1',
  N: '450', mxt: '45', mxb: '20', mxm: '', myt: '8', myb: '-4', mym: '', vx: '', vy: '',
  alphaM: '', dsx: '1', dsy: '1',
});

export const familyOf = (v: FieldValues): Family =>
  FAMILIES.includes(v.family as Family) ? (v.family as Family) : 'UC';

/** Options of a drop-down field for the current values. */
export function optionsFor(kind: 'family' | 'name' | 'grade', v: FieldValues): string[] {
  if (kind === 'family') return FAMILIES;
  const family = familyOf(v);
  if (kind === 'name') return sectionList(family);
  const s = findColumnSection(family, v.name);
  return s ? gradesFor(s) : [];
}

/** Change one value; choosing a new section type also picks a section and grade that exist. */
export function withValue(values: FieldValues, key: FieldKey, value: string): FieldValues {
  const next = { ...values, [key]: value };
  if (key === 'family') next.name = DEFAULT_NAME[value as Family];
  if (key === 'family' || key === 'name') {
    const s = findColumnSection(familyOf(next), next.name);
    if (s && !gradesFor(s).includes(next.grade as never)) next.grade = gradesFor(s)[0];
  }
  return next;
}

export function resolveInput(v: FieldValues): { input: ColumnInput; error?: undefined } | { input?: undefined; error: string } {
  const section = findColumnSection(familyOf(v), v.name);
  if (!section) return { error: `Section "${v.name}" is not in the ${v.family} table.` };
  const grade = gradesFor(section).find((g) => g === v.grade);
  if (!grade) return { error: 'Choose a steel grade for this section.' };

  const missing: string[] = [];
  const num = (key: FieldKey) => {
    const x = parseNumber(v[key]);
    if (!Number.isFinite(x)) missing.push(FIELDS.find((f) => f.key === key)!.symbol);
    return x;
  };
  const opt = (key: FieldKey) => (v[key].trim() === '' ? null : num(key));
  const input: ColumnInput = {
    section, grade,
    L: num('L'), kex: num('kex'), key: num('key'), kez: num('kez'), klb: num('klb'), N: num('N'),
    mx: { top: num('mxt'), bot: num('mxb'), mid: opt('mxm') },
    my: { top: num('myt'), bot: num('myb'), mid: opt('mym') },
    vx: opt('vx'), vy: opt('vy'), alphaM: opt('alphaM'),
    dsx: num('dsx'), dsy: num('dsy'), anRatio: num('anRatio'), kt: num('kt'),
  };
  return missing.length ? { error: `Enter a number for ${missing.join(', ')}.` } : { input };
}

export function solveValues(v: FieldValues): { outcome: Outcome; input: ColumnInput | null } {
  const resolved = resolveInput(v);
  if (!resolved.input) return { outcome: { error: resolved.error }, input: null };
  return { outcome: solveColumn(resolved.input), input: resolved.input };
}
