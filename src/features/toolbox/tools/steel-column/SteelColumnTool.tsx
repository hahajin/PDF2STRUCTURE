// Steel column check to NZS 3404:1997: inputs on the left, drawings and result summary on the
// right, the N - M interaction diagrams below, then the step tables.
//
// Yellow cells are inputs, everything else is calculated.

import { useMemo, useState, type ReactNode } from 'react';
import { Check, Copy, RotateCcw } from 'lucide-react';

import { gridKeyDown } from '../../gridKeyDown';
import { useToolState, type ToolProps } from '../../useToolState';
import { Label, NumCell, SelCell, f } from '../../sheetCells';
import '../beam-fea/beam-fea.css';
import '../timber-beam/timber-beam.css';
import './steel-column.css';
import { ElevationChart, InteractionChart, SectionChart } from './SteelColumnDiagrams';
import { isColumnError, type CalcRow } from './steelColumnCalc';
import {
  FIELDS, GROUPS, defaultValues, familyOf, optionsFor, solveValues, withValue,
  type FieldKey, type FieldValues,
} from './steelColumnFields';
import { findColumnSection } from './steelColumnSections';

interface State { project: string; ref: string; values: FieldValues }

const defaultState = (): State => ({ project: 'Example - ground floor column', ref: 'C-01', values: defaultValues() });

const str = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback);

/** Saved cells are merged over the defaults, so older saves keep working if fields are added. */
function loadState(storageKey: string): State {
  const base = defaultState();
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return base;
    const saved = JSON.parse(raw) as Partial<State>;
    FIELDS.forEach((fd) => { base.values[fd.key] = str(saved.values?.[fd.key], base.values[fd.key]); });
    return { ...base, project: str(saved.project, base.project), ref: str(saved.ref, base.ref) };
  } catch {
    return base;
  }
}

/** Row index among typed cells only, so the arrow keys never skip. */
const NUM_INDEX = new Map(FIELDS.filter((fd) => !fd.options).map((fd, k) => [fd.key, k]));

const NOTES = [
  'Capacity factor φ = 0.9. Section: Cl 5.2 (bending), 6.2 (compression), 7 (tension). Member: Cl 5.6 (lateral buckling), 6.3 (column buckling).',
  'Shear: Cl 5.11 and 5.12, checked separately along x and y. Round sections are also checked for the resultant.',
  'Combined actions: section Cl 8.3, member Cl 8.4, with moments amplified to Cl 4.4. Compact I and hollow sections use the higher alternative expressions where they apply.',
  'Twist of open sections is checked with the elastic torsional / flexural-torsional load in the Cl 6.3 column curve.',
  'Rolled sections AS/NZS 3679.1; hollow sections AS/NZS 1163 (cold formed, not stress relieved), properties computed from the dimensions with standard corner radii. Angles use the actual leg thickness; unequal angle properties ignore the root and toe radii.',
];

const VERIFY = [
  'Section dimensions, properties and grades against the current supplier tables, including whether each size is available.',
  'The clause numbers and limits against your copy of NZS 3404 and its amendments.',
  'Effective length factors, the lateral buckling length, αm and sway amplification for your frame.',
  'Not covered: seismic member category and capacity design (Section 12), fire, fatigue, connections and base plates, torsion from eccentric loads, web bearing and stiffeners, built-up or laced columns.',
];

const statusClass = (s: string) => (s === 'OK' ? 'bf-ok' : s === 'NG' ? 'bf-fail' : 'bf-label');

function Panel({ title, children, note }: { title: ReactNode; children: ReactNode; note?: string }) {
  return (
    <section className="sx-panel bf-full">
      <h3 className="sx-panel-title">{title}</h3>
      {children}
      {note && <p className="sx-note">{note}</p>}
    </section>
  );
}

function StepTable({ rows }: { rows: CalcRow[] }) {
  return (
    <div className="sx-scroll"><table className="sx-table bf-table tb-steps">
      <thead>
        <tr>
          <th>Ref</th><th>Description</th><th>Symbol</th><th>Equation</th>
          <th>Substitution (live values)</th><th className="sx-num">Result</th><th>Unit / status</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.ref}>
            <td className="tb-ref">{r.ref}</td>
            <Label>{r.label}</Label>
            <td className="sx-sym">{r.symbol}</td>
            <td className="tb-eq">{r.eq}</td>
            <td className="tb-sub">{r.sub}</td>
            <td className="bf-calc">{f(r.value)}</td>
            {r.status ? <td className={statusClass(r.status)}>{r.status}</td> : <td className="sx-unit">{r.unit}</td>}
          </tr>
        ))}
      </tbody>
    </table></div>
  );
}

export default function SteelColumnTool({ storageKey }: ToolProps) {
  const [state, setState] = useToolState(storageKey, loadState);
  const [copied, setCopied] = useState(false);

  const setValue = (key: FieldKey, v: string) => setState((s) => ({ ...s, values: withValue(s.values, key, v) }));

  const { outcome, input } = useMemo(() => solveValues(state.values), [state.values]);
  const result = isColumnError(outcome) ? null : outcome;
  const errText = isColumnError(outcome) ? outcome.error : '';
  const failing = result ? result.summary.filter((x) => x.status === 'NG').length : 0;
  const section = useMemo(
    () => findColumnSection(familyOf(state.values), state.values.name),
    [state.values],
  );

  const copy = async () => {
    if (!result || !input) return;
    const lines = [
      `Steel column ${state.ref} (${state.project}), NZS 3404:1997`,
      `${input.section.name} ${input.grade}, L = ${f(input.L)} m; N* = ${f(input.N)} kN, M*${result.ax[0]} = ${f(result.M1)} kNm, M*${result.ax[1]} = ${f(result.M2)} kNm`,
      `Overall: ${result.overall}`,
      ...result.summary.map((x) => `${x.no}. ${x.label}: ${f(x.demand)} / ${f(x.capacity)} ${x.unit} = ${f(x.util)} ${x.status}`),
      ...result.warnings.map((w) => `Note: ${w}`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard can be blocked.
    }
  };

  return (
    <div onKeyDown={gridKeyDown}>
      <div className="sx-toolbar">
        <label className="sx-field">
          Project
          <input className="sx-select" style={{ minWidth: 220 }} value={state.project} spellCheck={false}
            onChange={(e) => setState((s) => ({ ...s, project: e.target.value }))} />
        </label>
        <label className="sx-field">
          Column ref
          <input className="sx-select" style={{ minWidth: 100 }} value={state.ref} spellCheck={false}
            onChange={(e) => setState((s) => ({ ...s, ref: e.target.value }))} />
        </label>
        <span className="sx-panel-actions" style={{ marginLeft: 'auto' }}>
          <button type="button" className="sx-btn" onClick={copy} disabled={!result} title="Copy the results as text">
            {copied ? <Check size={13} /> : <Copy size={13} />}
            {copied ? 'Copied' : 'Copy results'}
          </button>
          <button type="button" className="sx-btn" onClick={() => setState(defaultState())} title="Back to the example column">
            <RotateCcw size={13} />
            Reset
          </button>
        </span>
      </div>
      <p className={`sx-note ${result ? '' : 'sx-error'}`} role="status" style={{ border: '1px solid var(--sx-grid)', borderTop: 0 }}>
        {result
          ? `${result.overall}${failing ? ` - ${failing} check${failing === 1 ? '' : 's'} not met` : ''}. Units: kN, m, mm, MPa. NZS 3404:1997. A calculation aid: verify properties and factors against the Standard.`
          : errText}
      </p>

      <div className="tb-top">
        <div className="sx-stack">
          {GROUPS.map((group) => (
            <section className="sx-panel" key={group.title}>
              <h3 className="sx-panel-title">{group.title}</h3>
              <div className="sx-scroll"><table className="sx-table bf-table tb-inputs">
                <thead>
                  <tr><th>Description</th><th>Symbol</th><th className="sx-num">Value</th><th>Unit</th><th>Note</th></tr>
                </thead>
                <tbody>
                  {group.fields.map((fd) => (
                    <tr key={fd.key}>
                      <Label>{fd.label}</Label>
                      <td className="sx-sym">{fd.symbol}</td>
                      {fd.options ? (
                        <SelCell value={state.values[fd.key]} options={optionsFor(fd.options, state.values)}
                          onChange={(v) => setValue(fd.key, v)} />
                      ) : (
                        <NumCell value={state.values[fd.key]} row={NUM_INDEX.get(fd.key)} col="sc"
                          placeholder={fd.optional ? 'auto' : undefined} onChange={(v) => setValue(fd.key, v)} />
                      )}
                      <td className="sx-unit">{fd.unit}</td>
                      <td className="bf-note">{fd.note ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            </section>
          ))}
        </div>

        <div className="sx-stack">
          <section className="sx-panel">
            <h3 className="sx-panel-title">
              Column and design actions
              <span className="bf-chart-title">{state.ref}</span>
            </h3>
            {result && input ? <ElevationChart input={input} result={result} /> : <p className="sx-note sx-error">{errText}</p>}
            {result && <p className="sx-note">Moments are as typed, before amplification. Positive is drawn to the right.</p>}
          </section>

          <section className="sx-panel">
            <h3 className="sx-panel-title">Result summary</h3>
            {result ? (
              <>
                <div className="sx-scroll"><table className="sx-table bf-table tb-summary">
                  <thead>
                    <tr>
                      <th className="sx-rownum">#</th><th>Check</th><th>Cl</th><th className="sx-num">Demand</th>
                      <th className="sx-num">Capacity</th><th>Unit</th><th className="sx-num">Util.</th><th>Status</th><th>Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.summary.map((x) => (
                      <tr key={x.no}>
                        <td className="sx-rownum">{x.no}</td>
                        <Label>{x.label}</Label>
                        <td className="bf-note">{x.clause}</td>
                        <td className="bf-calc">{f(x.demand)}</td>
                        <td className="bf-calc">{f(x.capacity)}</td>
                        <td className="sx-unit">{x.unit}</td>
                        <td className="bf-calc">{f(x.util)}</td>
                        <td className={statusClass(x.status)}>{x.status}</td>
                        <td className="bf-note">{x.where}</td>
                      </tr>
                    ))}
                  </tbody>
                </table></div>
                <p className={`bf-pass-bar ${result.allOk ? 'bf-ok' : 'bf-fail'}`}>OVERALL RESULT: {result.overall}</p>
                {result.warnings.length > 0 && (
                  <ul className="tb-notes">{result.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
                )}
              </>
            ) : (
              <p className="sx-note sx-error">{errText}</p>
            )}
          </section>

          <section className="sx-panel">
            <h3 className="sx-panel-title">Cross-section</h3>
            {section ? <SectionChart section={section} /> : <p className="sx-note sx-error">{errText}</p>}
          </section>
        </div>
      </div>

      {result && (
        <>
          <Panel
            title="Axial force and moment interaction"
            note="Each curve is for bending about one axis only; biaxial bending is checked in Step 5. The moment at the dot includes amplification."
          >
            <div className="sc-charts">
              {result.curves.map((c) => <InteractionChart key={c.axis} curve={c} />)}
            </div>
          </Panel>
          <Panel title="Step 1  Section and slenderness"><StepTable rows={result.stepSection} /></Panel>
          <Panel title="Step 2  Axial capacity"><StepTable rows={result.stepAxial} /></Panel>
          <Panel title="Step 3  Bending"><StepTable rows={result.stepBending} /></Panel>
          <Panel title="Step 4  Shear"><StepTable rows={result.stepShear} /></Panel>
          {result.stepCombined.length > 0 && <Panel title="Step 5  Combined actions"><StepTable rows={result.stepCombined} /></Panel>}
        </>
      )}

      <Panel title="Basis of this tool and items to verify against the Standard">
        <ol className="tb-notes">{NOTES.map((t) => <li key={t}>{t}</li>)}</ol>
        <h4 className="sx-panel-title" style={{ borderTop: '1px solid var(--sx-grid)' }}>Items you must verify before use</h4>
        <ol className="tb-notes">{VERIFY.map((t) => <li key={t}>{t}</li>)}</ol>
      </Panel>
    </div>
  );
}
