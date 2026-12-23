// Earthquake tab (E): NZS 1170.5 equivalent static method, seismic weight and storey forces by level,
// base shear, and seismic parts and components.

import { FieldGrid, NumCell, SelCell, f } from '../../sheetCells';
import { SpectrumChart } from './LoadDiagrams';
import { STRUCTURE_TYPES, SUBSOIL_CLASSES, Z_PRESETS } from './nzsTables';
import { DataTable, Panel, calcField, numField, type TabProps } from './ui';

export default function SeismicTab({ state, set, setComp, result }: TabProps) {
  const nf = (k: Parameters<typeof numField>[2], label: string, title?: string, ph?: string) =>
    numField(state, set, k, label, title, ph);
  const q = result?.seismic;
  const preset = Z_PRESETS.find((p) => String(p.z) === state.Z.trim())?.name ?? 'Custom';

  return (
    <>
      <div className="nl-top">
        <div className="sx-stack">
          <Panel
            title="1  Site and structure"
            note="Z quick pick sets Z for the listed towns only; confirm Z against NZS 1170.5 Table 3.3 (and B1/VM1 for Canterbury). Blank T1 uses T1 = 1.25 kt hn^0.75."
          >
            <FieldGrid
              fields={[
                { label: 'Subsoil class', cell: <SelCell value={state.subsoil} options={[...SUBSOIL_CLASSES]} onChange={(v) => set({ subsoil: v })} /> },
                nf('Z', 'Hazard factor Z'),
                {
                  label: 'Z quick pick',
                  cell: (
                    <SelCell
                      value={preset}
                      options={['Custom', ...Z_PRESETS.map((p) => p.name)]}
                      onChange={(v) => { const p = Z_PRESETS.find((x) => x.name === v); if (p) set({ Z: String(p.z) }); }}
                    />
                  ),
                },
                nf('dist', 'Distance to fault D (km)', '99 = beyond 20 km'),
                nf('mu', 'Ductility mu'),
                { label: 'Structure type', cell: <SelCell value={state.structure} options={STRUCTURE_TYPES.map((s) => s.name)} onChange={(v) => set({ structure: v })} /> },
                nf('t1Ov', 'T1 override (s)', 'Blank uses the approximate period', q ? f(q.t1Approx) : undefined),
                nf('hn', 'Seismic height hn (m)', 'Blank uses the roof height', f(result?.h)),
                nf('minLateral', 'Minimum lateral (%)', '% of G + psi_c.Q at every level, AS/NZS 1170.0 Cl 6.2.2'),
              ]}
            />
          </Panel>
        </div>
        <Panel title="Design spectrum" aside="ULS">
          {q ? <SpectrumChart seismic={q} /> : <p className="sx-note sx-error">Fix the inputs to see the chart.</p>}
        </Panel>
      </div>

      {q && (
        <>
          <div className="bf-two">
            <Panel title="2  Site parameters">
              <FieldGrid
                fields={[
                  calcField('Ru (ULS)', f(q.ru)),
                  calcField('Rs (SLS1)', f(q.rs)),
                  calcField('Z.Ru', f(q.zRu), 'Capped at 0.7'),
                  calcField('Z.Rs', f(q.zRs)),
                  calcField('Ch(0)', f(q.ch0)),
                  calcField('kt', f(q.kt)),
                  calcField('T1 approx (s)', f(q.t1Approx)),
                  calcField('T1 adopted (s)', f(q.t1)),
                ]}
              />
            </Panel>
            <Panel title="3  Design coefficients Cd(T1)">
              <DataTable
                head={['Quantity', 'ULS', 'SLS1']}
                rows={[
                  ['Return period factor R', q.uls.R, q.sls?.R ?? null],
                  ['Spectral shape Ch(T1)', q.uls.ch, q.sls?.ch ?? null],
                  ['Near-fault N(T,D)', q.uls.n, q.sls?.n ?? null],
                  ['C(T1) = Ch.Z.R.N', q.uls.c, q.sls?.c ?? null],
                  ['Ductility mu', q.uls.mu, q.sls?.mu ?? null],
                  ['k_mu', q.uls.kmu, q.sls?.kmu ?? null],
                  ['Sp', q.uls.sp, q.sls?.sp ?? null],
                  ['Cd(T1) = C.Sp/k_mu', q.uls.cd, q.sls?.cd ?? null],
                  ['Minimum Cd', q.uls.cdMin, q.sls?.cdMin ?? null],
                  ['Design Cd', q.uls.cdDesign, q.sls?.cdDesign ?? null],
                ]}
              />
            </Panel>
          </div>

          <Panel
            className="bf-full"
            title="4  Seismic weight and forces by level"
            note="Wi = G + psi_E.Q (psi_E = 0 for roofs, loads from the Gravity tab). Fi = Ft + 0.92 V.Wi.hi / sum(W.h), with Ft = 0.08 V at the roof only (NZS 1170.5 Cl 6.2.1.3). Torsion is the accidental moment Fi x eccentricity."
          >
            <DataTable
              head={['Level', 'hi (m)', 'G (kN)', 'psi_E', 'Q (kN)', 'Wi (kN)', 'Fi (kN)', 'Storey shear (kN)',
                'Moment at storey base (kN.m)', 'Torsion, F along X (kN.m)', 'Torsion, F along Y (kN.m)']}
              rows={[...q.levels].reverse().map((l) => [l.name, l.z, l.G, l.psiE, l.Q, l.W, l.force, l.shear,
                l.moment, l.torsionX, l.torsionY])}
            />
            <DataTable
              head={['Seismic weight made up of', 'Weight (kN)', 'Share']}
              rows={[
                ...q.groups.map((r) => [r.group, r.weight, `${(r.share * 100).toFixed(1)} %`]),
                ['Total seismic weight Wt', q.wt, '100 %'],
              ]}
            />
          </Panel>

          <div className="bf-two">
            <Panel title="5  Base shear and drift">
              <DataTable
                head={['Quantity', 'ULS', 'SLS1', 'Unit']}
                rows={[
                  ['Base shear V = Cd.Wt', q.vUls, q.vSls, 'kN'],
                  ['Top force Ft = 0.08 V (roof level)', q.ft, null, 'kN'],
                  ['Base overturning moment', q.baseMoment, null, 'kN.m'],
                  ['Accidental eccentricity, force along X (0.1 x Y size)', q.eccY, null, 'm'],
                  ['Accidental eccentricity, force along Y (0.1 x X size)', q.eccX, null, 'm'],
                  ['Inter-storey drift limit, tallest storey (2.5 % ULS, 1 % SLS)', q.driftUls, q.driftSls, 'mm'],
                ]}
              />
            </Panel>
            <Panel title="6  Earthquake or wind?">
              <DataTable
                head={['Quantity', 'kN']}
                rows={[['Earthquake V (ULS)', q.vUls], ['Wind base shear (ULS, larger axis)', q.windForce]]}
              />
              <p className="sx-note">Governing lateral action: <b>{q.governing}</b>.</p>
            </Panel>
          </div>

          <Panel
            className="bf-full"
            title="7  Seismic parts and components (NZS 1170.5 Section 8)"
            note={`C(0) = Ch(0).Z.Ru = ${f(q.c0)}. CHi from the height of attachment, Ci(Tp) from the part period, Cph from the part ductility. Cp.Cph.Rp is capped at 3.6.`}
          >
            <div className="sx-scroll">
              <table className="sx-table bf-table nl-table-sel">
                <thead>
                  <tr>
                    <th>Part</th><th>Check</th><th className="sx-num">hi (m)</th><th className="sx-num">Tp (s)</th>
                    <th className="sx-num">mu_p</th><th className="sx-num">Rp</th>
                    <th className="sx-num">Wp (kN)</th><th className="sx-num">CHi</th><th className="sx-num">Ci(Tp)</th>
                    <th className="sx-num">Cph</th><th className="sx-num">Cp(Tp)</th><th className="sx-num">Cp.Cph.Rp</th>
                    <th className="sx-num">Fph (kN)</th><th className="sx-num">Pressure (kPa)</th>
                  </tr>
                </thead>
                <tbody>
                  {q.parts.map((p, i) => (
                    <tr key={i}>
                      <td className="bf-label">{p.name}</td>
                      <SelCell value={state.comps[i].seismic} options={['Y', 'N']} onChange={(v) => setComp(i, { seismic: v as 'Y' | 'N' })} />
                      <NumCell value={state.comps[i].hi} placeholder={f(p.hi)} onChange={(v) => setComp(i, { hi: v })} />
                      <NumCell value={state.comps[i].tp} onChange={(v) => setComp(i, { tp: v })} />
                      <NumCell value={state.comps[i].mup} onChange={(v) => setComp(i, { mup: v })} />
                      <NumCell value={state.comps[i].rp} onChange={(v) => setComp(i, { rp: v })} />
                      <td className="bf-calc">{f(p.wp)}</td>
                      <td className="bf-calc">{f(p.chi)}</td>
                      <td className="bf-calc">{f(p.ci)}</td>
                      <td className="bf-calc">{f(p.cph)}</td>
                      <td className="bf-calc">{f(p.cp)}</td>
                      <td className="bf-calc">{f(p.cpCphRp)}</td>
                      <td className="bf-calc">{f(p.fph)}</td>
                      <td className="bf-calc">{f(p.pressure)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      )}
    </>
  );
}
