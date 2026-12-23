// Wind tab (W): site wind speed by direction, overall pressures for both wind cases
// (AS/NZS 1170.2:2011 Cl 2 and 5), storey forces level by level, then component, cladding, interior wall and roof local pressures.

import { FieldGrid, NumCell, SelCell, f } from '../../sheetCells';
import { WindSectionChart } from './LoadDiagrams';
import type { WindCase } from './nzsCalc';
import { KL_ZONES, MD_DEFAULTS, TERRAIN_CATEGORIES, WIND_REGIONS } from './nzsTables';
import { DataTable, Panel, calcField, numField, type TabProps } from './ui';

const FACTORS: [keyof TabProps['state']['factors'], string, string][] = [
  ['rho', 'Air density (kg/m3)', 'Cl 2.4'],
  ['cdyn', 'Cdyn', 'Cl 6, 1.0 for h <= 25 m'],
  ['kceWalls', 'Kc,e walls', 'Cl 5.4.3'],
  ['kceRoof', 'Kc,e roof', 'Cl 5.4.3'],
  ['kceComp', 'Kc,e components', 'Cl 5.4.3'],
  ['kci', 'Kc,i', 'Cl 5.4.3'],
  ['kp', 'Kp', 'Cl 5.4.4 porous cladding'],
  ['cpiPlus', 'Cp,i (+)', 'Internal pressure used with outward net loads'],
  ['cpiMinus', 'Cp,i (-)', 'Internal pressure used with inward net loads'],
];

function CaseTables({ c }: { c: WindCase }) {
  return (
    <Panel className="bf-full" title={c.title} aside={`h/d = ${f(c.hOverD)}, d/b = ${f(c.dOverB)}`}>
      <DataTable
        head={['Surface', 'Zone', 'Cp,e', 'A (m2)', 'Ka', 'Kc,e', 'Kl', 'Cshp', 'p ULS (kPa)', 'p SLS (kPa)']}
        rows={c.walls.map((w) => [w.name, w.zone, w.cpe, w.area, w.ka, w.kce, w.kl, w.cshp, w.pUls, w.pSls])}
      />
      <DataTable
        head={['Roof zone', 'From windward edge (m)', 'Applies', 'Cp,e A', 'Cp,e B', 'Ka', 'Kc,e', 'Cshp A', 'Cshp B',
          'p ULS A', 'p ULS B', 'p SLS A', 'p SLS B']}
        rows={c.roof.map((r) => [r.name, r.range, r.applies ? 'Yes' : 'n/a', r.cpA, r.cpB, r.ka, r.kce, r.cshpA, r.cshpB,
          r.pUlsA, r.pUlsB, r.pSlsA, r.pSlsB])}
      />
      <p className="sx-note">
        Single-pressure check at roof height q(h), windward + leeward over b x h (design forces are by level above): ULS {f(c.forceUls)} kN, SLS {f(c.forceSls)} kN.
      </p>
    </Panel>
  );
}

function StoreyForces({ axis, state, setLevel, result }: Pick<TabProps, 'state' | 'setLevel'> & { axis: 'x' | 'y'; result: NonNullable<TabProps['result']> }) {
  const w = result.wind;
  const tot = w[axis];
  const key = axis === 'x' ? 'widthX' : 'widthY';
  const name = axis.toUpperCase();
  return (
    <>
      <div className="sx-scroll">
        <table className="sx-table bf-table nl-levels">
          <thead>
            <tr>
              <th>Wind along {name}: level</th><th className="sx-num">z (m)</th><th className="sx-num">Band height (m)</th>
              <th className="sx-num">Width b (m)</th><th className="sx-num">Depth d (m)</th>
              <th className="sx-num">Mz,cat</th><th className="sx-num">V (m/s)</th><th className="sx-num">q (kPa)</th>
              <th className="sx-num">p windward</th><th className="sx-num">p leeward</th>
              <th className="sx-num">F ULS (kN)</th><th className="sx-num">F SLS (kN)</th>
              <th className="sx-num">Storey shear (kN)</th><th className="sx-num">Moment (kN.m)</th>
            </tr>
          </thead>
          <tbody>
            {w.levels.map((l, i) => {
              const a = l[axis];
              return (
                <tr key={i}>
                  <td className="bf-label">{l.name}</td>
                  <td className="bf-calc">{f(l.z)}</td>
                  <td className="bf-calc">{f(l.trib)}</td>
                  <NumCell value={state.levels[i][key]} placeholder={f(a.width)} onChange={(v) => setLevel(i, { [key]: v })} />
                  {[a.depth, l.mzcat, l.v, l.q, a.pWindward, a.pLeeward, a.force, a.forceSls, a.shear, a.moment]
                    .map((v, k) => <td key={k} className="bf-calc">{f(v)}</td>)}
                </tr>
              );
            }).reverse()}
          </tbody>
        </table>
      </div>
      <p className="sx-note">
        Wind along {name}: base shear ULS {f(tot.shear)} kN, SLS {f(tot.shearSls)} kN, overturning moment {f(tot.moment)} kN.m.
      </p>
    </>
  );
}

export default function WindTab({ state, set, setDir, setComp, setLevel, setFactor, input, result }: TabProps) {
  const nf = (k: Parameters<typeof numField>[2], label: string, title?: string, ph?: string) =>
    numField(state, set, k, label, title, ph);
  const w = result?.wind;
  const crit = result?.criteria;

  return (
    <>
      <div className="nl-top">
        <div className="sx-stack">
          <Panel title="1  Wind criteria" note="Regions as in AS/NZS 1170.2:2011: A6 and A7 cover most of New Zealand (A7 is a lee zone), W is the Wellington area. Confirm the region and Mlee from Figure 3.1.">
            <FieldGrid
              fields={[
                { label: 'Wind region', cell: <SelCell value={state.region} options={WIND_REGIONS.map((r) => r.id)} onChange={(v) => set({ region: v })} /> },
                calcField('ULS APoE', crit?.windUlsText ?? '-'),
                calcField('SLS1 APoE', crit?.windSlsText ?? '-'),
                calcField('VR ULS (m/s)', f(w?.vrUls)),
                calcField('VR SLS (m/s)', f(w?.vrSls)),
                calcField('Height z used (m)', f(w?.heightUsed)),
              ]}
            />
          </Panel>
          <Panel title="2  Pressure factors" note="Defaults from the workbook. Change only with a reason.">
            <FieldGrid
              fields={FACTORS.map(([k, label, title]) => ({
                label, title,
                cell: <NumCell value={state.factors[k]} onChange={(v) => setFactor(k, v)} />,
              }))}
            />
          </Panel>
        </div>
        <Panel title="Wind pressures on the building section" aside="ULS, kPa">
          {w ? (
            <div className="nl-charts">
              <WindSectionChart wcase={w.cases[0]} h={result!.h} qUls={w.qUls} />
              <WindSectionChart wcase={w.cases[1]} h={result!.h} qUls={w.qUls} />
            </div>
          ) : <p className="sx-note sx-error">Fix the inputs to see the chart.</p>}
        </Panel>
      </div>

      <Panel
        className="bf-full"
        title="3  Site wind speed by direction at roof height (Vsit,beta = VR . Md . Mz,cat . Ms . Mt)"
        note="Blank Md uses Table 3.2 for the region. Ms is entered for each direction. Hill inputs: H height, Lu half-height length, x distance from the crest. Mt = Mh . Mlee . altitude factor (above 500 m)."
      >
        <div className="sx-scroll">
          <table className="sx-table bf-table nl-table-sel">
            <thead>
              <tr>
                <th>Dir</th><th>TC</th><th className="sx-num">Md</th><th className="sx-num">Ms</th>
                <th className="sx-num">Hill H (m)</th><th className="sx-num">Lu (m)</th><th className="sx-num">x (m)</th>
                <th>Hill position</th><th className="sx-num">Mlee</th>
                <th className="sx-num">Mz,cat</th><th className="sx-num">Mh</th><th className="sx-num">Mt</th>
                <th className="sx-num">V ULS (m/s)</th><th className="sx-num">V SLS (m/s)</th>
              </tr>
            </thead>
            <tbody>
              {state.dirs.map((d, i) => {
                const r = w?.dirs[i];
                return (
                  <tr key={i}>
                    <td className="bf-label">{r?.name ?? i + 1}</td>
                    <SelCell value={d.tc} options={[...TERRAIN_CATEGORIES]} onChange={(v) => setDir(i, { tc: v })} />
                    <NumCell value={d.md} placeholder={f(MD_DEFAULTS[state.region]?.[i])} onChange={(v) => setDir(i, { md: v })} />
                    <NumCell value={d.ms} onChange={(v) => setDir(i, { ms: v })} />
                    <NumCell value={d.hillH} onChange={(v) => setDir(i, { hillH: v })} />
                    <NumCell value={d.lu} onChange={(v) => setDir(i, { lu: v })} />
                    <NumCell value={d.x} onChange={(v) => setDir(i, { x: v })} />
                    <SelCell value={d.hill} options={['Upwind', 'Downwind']} onChange={(v) => setDir(i, { hill: v as 'Upwind' | 'Downwind' })} />
                    <NumCell value={d.mlee} onChange={(v) => setDir(i, { mlee: v })} />
                    <td className="bf-calc">{f(r?.mzcat)}</td>
                    <td className="bf-calc">{f(r?.mh)}</td>
                    <td className="bf-calc">{f(r?.mt)}</td>
                    <td className="bf-calc">{f(r?.vUls)}</td>
                    <td className="bf-calc">{f(r?.vSls)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {w && (
          <DataTable
            head={['Design values (governing direction)', 'ULS', 'SLS']}
            rows={[
              ['Design wind speed Vdes (m/s)', w.vdesUls, w.vdesSls],
              ['Dynamic pressure q = 0.5 rho V2 (kPa)', w.qUls, w.qSls],
            ]}
          />
        )}
      </Panel>

      {w && (
        <>
          <Panel
            className="bf-full"
            title="4  Wind forces by level"
            note="Windward Cp,e = 0.8 with q(z) at each level; leeward Cp,e from d/b with q at roof height; Ka = 1 on windward and leeward walls (Cl 5.4.2). The band is half the storey below and above; the roof takes the parapet. A blank width uses the overall plan dimension - enter a smaller one for a set-back level. Design speed is the largest of the eight directions."
          >
            <StoreyForces axis="x" state={state} setLevel={setLevel} result={result!} />
            <StoreyForces axis="y" state={state} setLevel={setLevel} result={result!} />
          </Panel>

          <CaseTables c={w.cases[0]} />
          <CaseTables c={w.cases[1]} />
          <Panel
            className="bf-full"
            title="5  Overall roof actions"
            note="Like the workbook, the roof pressures take all five zones of both cases, including a zone that does not exist for the building (n/a). That is conservative for downward pressure."
          >
            <DataTable
              head={['Action', 'ULS', 'SLS', 'Unit']}
              rows={[
                ['Total roof uplift (governing net pressure x roof area)', w.roofUpliftKn, null, 'kN'],
                ['Roof uplift, net (min of Case A zones)', w.upliftUls, null, 'kPa'],
                ['Roof downward pressure, net (max of Case B zones)', w.downUls, null, 'kPa'],
              ]}
            />
          </Panel>

          <Panel
            className="bf-full"
            title="6  Components and cladding"
            note={`Local pressure factor a: walls ${f(w.aWall)} m, roof ${f(w.aRoof)} m. Roof zone Cp,e is the envelope of both wind cases; leeward wall governing Cp,e = ${f(w.leewardGov)}.`}
          >
            <DataTable
              head={['Roof zone', 'Suction Cp,e (case A)', 'Pressure Cp,e (case B)']}
              rows={w.envelope.map((e) => [e.name, e.suction, e.pressure])}
            />
            <div className="sx-scroll">
              <table className="sx-table bf-table nl-table-sel">
                <thead>
                  <tr>
                    <th>Component</th><th>Surface</th><th className="sx-num">A (m2)</th><th className="sx-num">Ka</th>
                    <th>Kl zone</th><th>Wind check</th>
                    <th className="sx-num">Cp out</th><th className="sx-num">Cp in</th>
                    <th className="sx-num">p out ULS</th><th className="sx-num">p in ULS</th>
                    <th className="sx-num">p out SLS</th><th className="sx-num">p in SLS</th>
                  </tr>
                </thead>
                <tbody>
                  {w.components.map((c, i) => (
                    <tr key={i}>
                      <td className="bf-label">{c.name}</td>
                      <td className="bf-label">{c.surface}</td>
                      <td className="bf-calc">{f(c.area)}</td>
                      <td className="bf-calc">{f(c.ka)}</td>
                      <SelCell value={state.comps[i].kl} options={KL_ZONES.map((z) => z.name)} onChange={(v) => setComp(i, { kl: v })} />
                      <SelCell value={state.comps[i].wind} options={['Y', 'N']} onChange={(v) => setComp(i, { wind: v as 'Y' | 'N' })} />
                      <td className="bf-calc">{f(c.cpOut)}</td>
                      <td className="bf-calc">{f(c.cpIn)}</td>
                      <td className="bf-calc">{f(c.pOutUls)}</td>
                      <td className="bf-calc">{f(c.pInUls)}</td>
                      <td className="bf-calc">{f(c.pOutSls)}</td>
                      <td className="bf-calc">{f(c.pInSls)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="sx-note">p out = suction (negative), p in = pressure (positive), kPa. Wall rows use the side wall 0-1h zone and the windward wall; roof rows use the roof envelope.</p>
          </Panel>

          <div className="nl-top">
            <div className="sx-stack">
              <Panel title="7  Element inputs" note="Cladding area is the tributary area for Ka. Parapet upstand reduces the roof edge local factor Kl (Kr, Table 5.7); corners are not reduced.">
                <FieldGrid
                  fields={[
                    nf('wallArea', 'Cladding trib. area (m2)'),
                    { label: 'Interior wall', cell: <SelCell value={state.sealed} options={['Sealed', 'Not sealed']} onChange={(v) => set({ sealed: v as 'Sealed' | 'Not sealed' })} /> },
                    nf('cpiPlusOv', 'Space Cp,i (+) override', 'Blank uses the factor above'),
                    nf('cpiMinusOv', 'Space Cp,i (-) override', 'Blank uses the factor above'),
                    nf('parapet', 'Parapet upstand hp (m)'),
                    calcField('Kr', f(w.localRoof[0].kr)),
                  ]}
                />
              </Panel>
            </div>
            <Panel title="Interior walls" aside="differential pressure">
              <DataTable
                head={['Case', 'Cp,i space', 'Cp,i other', 'Net', 'p ULS (kPa)', 'p SLS (kPa)', 'Basis']}
                rows={w.interior.map((r) => [r.name, r.cpiSpace, r.cpiOther, r.net, r.pUls, r.pSls, r.basis])}
              />
            </Panel>
          </div>

          <Panel className="bf-full" title="8  Exterior wall cladding pressures" aside={`outward ${f(w.cladOut)} / inward ${f(w.cladIn)} kPa ULS (net)`}>
            <DataTable
              head={['Zone', 'Cp,e', 'Ka', 'Kl', 'Cp,e.Kl', 'Ext ULS', 'Ext SLS', 'Net ULS Cp,i+', 'Net ULS Cp,i-', 'Net SLS Cp,i+', 'Net SLS Cp,i-', 'Basis']}
              rows={w.cladding.map((r) => [r.name, r.cpe, r.ka, r.kl, r.cpeKl, r.extUls, r.extSls, r.netUlsPlus, r.netUlsMinus, r.netSlsPlus, r.netSlsMinus, r.basis])}
            />
          </Panel>

          <Panel className="bf-full" title="9  Roof local zones (suction)">
            <DataTable
              head={['Zone', 'Cp,e', 'A (m2)', 'Ka', 'Kl', 'Kr', 'Kl.Kr (>=1)', 'Cp,e.Kl', 'p ULS (kPa)', 'p SLS (kPa)', 'Note']}
              rows={w.localRoof.map((r) => [r.name, r.cpe, r.area, r.ka, r.kl, r.kr, r.klEff, r.cpeKl, r.pUls, r.pSls, r.note])}
            />
          </Panel>
        </>
      )}
    </>
  );
}
