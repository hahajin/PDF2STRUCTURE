// Components tab: pick building appendages from the catalogue, set their parameters and read the
// self-weight, wind, earthquake (and barrier) actions with support reactions.

import { useState } from 'react';
import { Copy, Trash2 } from 'lucide-react';

import { NumCell, SelCell, f } from '../../sheetCells';
import { ITEMS, ITEM_GROUPS, WEIGHT_UNIT, WIND_LABEL, itemDef } from './nzsItems';
import { newItem, type ItemRow } from './nzsState';
import { DataTable, Panel, TextCell, type TabProps } from './ui';

const USES = ['All buildings', 'Residential', 'Commercial'];

export default function ComponentsTab({ state, set, setItem, result }: TabProps) {
  const [use, setUse] = useState(USES[0]);
  const [detail, setDetail] = useState(0);
  const items = state.items;
  const shown = ITEMS.filter((d) => use === USES[0] || d.use === 'Both' || d.use === use);
  const levelNames = ['Ground', ...state.levels.map((l) => l.name)];
  const sel = Math.min(detail, items.length - 1);
  const r = result?.items[sel];

  const toggle = (key: string, on: boolean) =>
    set({ items: on ? [...items, newItem(key)] : items.filter((i) => i.type !== key) });

  return (
    <>
      <Panel
        className="bf-full"
        title="1  Select appendages and secondary elements"
        note="Tick an item to add it to the schedule; unticking removes every copy of it. The list is a typical residential and commercial set, not every possible element."
      >
        <div className="nl-bar">
          <label>
            Show for{' '}
            <select className="sx-btn" value={use} onChange={(e) => setUse(e.target.value)}>
              {USES.map((u) => <option key={u}>{u}</option>)}
            </select>
          </label>
        </div>
        <div className="nl-pick">
          {ITEM_GROUPS.map((g) => (
            <fieldset key={g}>
              <legend>{g}</legend>
              {shown.filter((d) => d.group === g).map((d) => (
                <label key={d.key}>
                  <input type="checkbox" checked={items.some((i) => i.type === d.key)} onChange={(e) => toggle(d.key, e.target.checked)} />
                  {d.name}
                </label>
              ))}
            </fieldset>
          ))}
        </div>
      </Panel>

      <Panel
        className="bf-full"
        title="2  Parameters (per item)"
        note="b width or length, h height, d depth or projection (m). Blank cells use the typical value in grey. Cfig is the net wind coefficient (uplift for roof items); blank calculates it. Tp part period, mu_p part ductility, Rp part risk factor (NZS 1170.5 Table 8.1)."
      >
        {items.length === 0 ? <p className="sx-note">No items selected.</p> : (
          <div className="sx-scroll">
            <table className="sx-table bf-table nl-table-sel nl-levels nl-items">
              <thead>
                <tr>
                  <th className="sx-rownum">No.</th><th>Item</th><th>Level</th><th className="sx-num">Qty</th>
                  <th className="sx-num">b (m)</th><th className="sx-num">h (m)</th><th className="sx-num">d (m)</th>
                  <th className="sx-num">Weight</th><th>Unit</th><th className="sx-num">Cfig</th><th className="sx-num">Kl</th>
                  <th className="sx-num">Tp (s)</th><th className="sx-num">mu_p</th><th className="sx-num">Rp</th>
                  <th className="sx-num">Fixings</th><th className="sx-num">Barrier (kN/m)</th><th />
                </tr>
              </thead>
              <tbody>
                {items.map((it, i) => {
                  const def = itemDef(it.type);
                  if (!def) return null;
                  const res = result?.items[i];
                  const num = (key: keyof ItemRow, ph: number | undefined) => (
                    <NumCell value={it[key]} placeholder={ph === undefined ? '' : f(ph)} onChange={(v) => setItem(i, { [key]: v })} />
                  );
                  const local = def.wind === 'face' || def.wind === 'roof';
                  return (
                    <tr key={i}>
                      <td className="sx-rownum">{i + 1}</td>
                      <TextCell value={it.name} title={def.note ?? def.name} onChange={(v) => setItem(i, { name: v })} />
                      <SelCell
                        value={res?.levelName ?? it.level} options={levelNames}
                        onChange={(v) => setItem(i, { level: v })}
                      />
                      {num('qty', 1)}
                      {num('b', def.b)}
                      {num('h', def.h)}
                      {num('d', def.d)}
                      {num('w', def.w)}
                      <td className="bf-label">{WEIGHT_UNIT[def.per]}</td>
                      {def.wind === 'none' ? <td className="bf-label">-</td> : num('cf', res ? (def.wind === 'roof' ? res.cfUp : res.cf) : def.cf)}
                      {local ? num('kl', def.kl ?? 1) : <td className="bf-label">-</td>}
                      {num('tp', def.tp)}
                      {num('mup', def.mup)}
                      {num('rp', 1)}
                      {num('fix', 4)}
                      {def.barrier === undefined ? <td className="bf-label">-</td> : num('barrier', def.barrier)}
                      <td className="nl-act">
                        <button type="button" className="sx-btn" title="Duplicate" aria-label={`Duplicate item ${i + 1}`} onClick={() => set({ items: [...items.slice(0, i + 1), { ...it }, ...items.slice(i + 1)] })}>
                          <Copy size={13} />
                        </button>
                        <button type="button" className="sx-btn" title="Remove" aria-label={`Remove item ${i + 1}`} onClick={() => set({ items: items.filter((_, k) => k !== i) })}>
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {result && result.items.length > 0 && (
        <>
          <Panel
            className="bf-full"
            title="3  Design actions per item (ULS)"
            note="H is the largest of wind, earthquake and barrier load (not added). V down = max(1.35G, 1.2G + Wu, 1.2G + Su, G + Ev). V up = max(Wu uplift, Ev) - 0.9G. Fixing forces are a preliminary two-row couple with lever arm d (h for cantilevers), so set d to the real fixing row spacing; design the actual connection, supporting member and load path separately."
          >
            <DataTable
              head={['Item', 'Level', 'Qty', 'G (kN)', 'Wind H (kN)', 'Wind up (kN)', 'Quake H (kN)', 'H design (kN)', 'Governs',
                'M from H (kN.m)', 'V down (kN)', 'V up (kN)', 'Support M from V (kN.m)', 'Fixing shear (kN)', 'Fixing tension (kN)', 'All items H (kN)']}
              rows={result.items.map((x, i) => [`${i + 1}. ${x.name}`, x.levelName, x.qty, x.G, x.wh, x.wUp, x.eh, x.H, x.governs,
                x.Mh, x.vDown, x.vUp, x.Mv, x.shear, x.tension, x.H * x.qty])}
            />
          </Panel>

          {r && (
            <Panel className="bf-full" title="4  Calculation detail" aside={WIND_LABEL[r.def.wind]}>
              <div className="nl-bar">
                <label>
                  Item{' '}
                  <select className="sx-btn" value={sel} onChange={(e) => setDetail(Number(e.target.value))}>
                    {result.items.map((x, i) => <option key={i} value={i}>{`${i + 1}. ${x.name}`}</option>)}
                  </select>
                </label>
              </div>
              <DataTable
                head={['Step', 'Expression', 'Value', 'Unit']}
                rows={[
                  ['Self-weight G', `${f(r.w)} (${WEIGHT_UNIT[r.def.per]})`, r.G, 'kN'],
                  ['Dynamic pressure q', `at z = ${f(r.zWind)} m`, r.def.wind === 'none' ? null : r.q, 'kPa'],
                  ['Wind coefficient Cfig', r.def.wind === 'roof' ? 'uplift / downward' : WIND_LABEL[r.def.wind], r.def.wind === 'roof' ? r.cfUp : r.cf, r.def.wind === 'roof' ? `down ${f(r.cf)}` : '-'],
                  ['Horizontal wind', ['roof', 'canopy', 'none'].includes(r.def.wind) ? 'not applied' : `q . Cfig . b.h = q x ${f(r.cf)} x ${f(r.windArea)}`, r.wh, 'kN'],
                  ['Wind uplift / downward', 'q . Cfig . area', r.wUp, `down ${f(r.wDown)} kN`],
                  ['Snow on item', 's . b . d', r.snow, 'kN'],
                  ['Height factor CHi', `hi = ${f(r.hi)} m`, r.chi, '-'],
                  ['Spectral factor Ci(Tp)', `Tp = ${f(r.tp)} s`, r.ci, '-'],
                  ['Part coefficient Cp(Tp)', 'C(0) . CHi . Ci', r.cp, '-'],
                  ['Part response factor Cph', `mu_p = ${f(r.mup)}`, r.cph, '-'],
                  ['Earthquake Fph', 'min(3.6, Cp.Cph.Rp) . G', r.eh, 'kN'],
                  ['Vertical earthquake Fpv', r.def.cantilever ? '0.7 Fph (cantilever)' : 'not applied', r.ev, 'kN'],
                  ['Barrier load', `${f(r.barrier)} kN/m x b`, r.barrier * r.b, 'kN'],
                  ['Design horizontal H', r.governs, r.H, 'kN'],
                  ['Moment from H', 'H . h/2 (barrier H . h)', r.Mh, 'kN.m'],
                ]}
              />
              {r.def.note && <p className="sx-note">{r.def.note}.</p>}
            </Panel>
          )}
        </>
      )}
    </>
  );
}
