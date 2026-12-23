// Gravity tab: dead (G) and imposed (Q) actions level by level (slab, roof, walls, finishes and
// other items), their totals down to the foundation, and the register of building components
// shared by the wind, snow and seismic-parts checks.

import { FieldGrid, NumCell, SelCell, f } from '../../sheetCells';
import { OCCUPANCY_OPTIONS } from './nzsTables';
import { Panel, TextCell, calcField, numField, DataTable, type TabProps } from './ui';

export default function GravityTab({ state, set, setComp, setLevel, result }: TabProps) {
  const nf = (k: Parameters<typeof numField>[2], label: string, title?: string, ph?: string) =>
    numField(state, set, k, label, title, ph);
  const g = result?.gravity;

  return (
    <>
      <Panel
        className="bf-full"
        title="1  Loads by level (inputs)"
        note="Slab weight = thickness x concrete density. Finishes covers toppings, ceilings and services. External wall load is per m2 of wall face; internal walls and partitions per m2 of floor. Other is a lump sum (plant, tanks, stairs, frame members). Blank wall length uses the plan perimeter; blank Q uses AS/NZS 1170.1 for the use. Check storage, assembly and corridor loads against AS/NZS 1170.1 Table 3.1."
      >
        <div className="sx-scroll">
          <table className="sx-table bf-table nl-table-sel nl-levels">
            <thead>
              <tr>
                <th>Level</th><th>Use</th><th className="sx-num">Slab thickness (mm)</th>
                <th className="sx-num">Roof dead (kPa)</th><th className="sx-num">Finishes / services (kPa)</th>
                <th className="sx-num">External wall (kPa)</th><th className="sx-num">Wall length (m)</th>
                <th className="sx-num">Internal walls (kPa)</th><th className="sx-num">Other (kN)</th>
                <th className="sx-num">Imposed Q (kPa)</th>
              </tr>
            </thead>
            <tbody>
              {state.levels.map((l, i) => {
                const r = g?.levels[i];
                const isRoof = i === state.levels.length - 1;
                const num = (key: 'slabT' | 'roofG' | 'sdl' | 'wallKpa' | 'partition' | 'other') =>
                  <NumCell value={l[key]} onChange={(v) => setLevel(i, { [key]: v })} />;
                return (
                  <tr key={i}>
                    <td className="bf-label">{l.name}</td>
                    {isRoof
                      ? <td className="bf-label">Roof</td>
                      : <SelCell value={l.use} options={OCCUPANCY_OPTIONS} onChange={(v) => setLevel(i, { use: v })} />}
                    {num('slabT')}
                    {isRoof ? num('roofG') : <td className="bf-label">-</td>}
                    {num('sdl')}
                    {num('wallKpa')}
                    <NumCell value={l.wallLength} placeholder={f(r?.wallLength)} onChange={(v) => setLevel(i, { wallLength: v })} />
                    {isRoof ? <td className="bf-label">-</td> : num('partition')}
                    {num('other')}
                    <NumCell value={l.q} placeholder={f(r?.q)} onChange={(v) => setLevel(i, { q: v })} />
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <FieldGrid fields={[nf('rhoC', 'Concrete density (kN/m3)'), calcField('Ground-storey wall to ground (kN)', f(g?.groundWall), 'Lower half of the ground-storey external walls')]} />
      </Panel>

      <Panel
        className="bf-full"
        title="2  Loads by level (unfactored, kN)"
        note="Each level takes half the wall height below and above it (the roof takes the parapet, set on the Wind tab). Cumulative values are the level and everything above. No imposed-load area reduction is applied."
      >
        <DataTable
          head={['Level', 'Area (m2)', 'Slab', 'Roof', 'Finishes', 'Ext. wall', 'Int. wall', 'Other', 'G', 'Q',
            'ULS max(1.35G, 1.2G+1.5Q)', 'Cum. G', 'Cum. Q', 'Cum. ULS']}
          rows={g ? [
            ...[...g.levels].reverse().map((l) => [l.name, l.area, l.slab, l.roof, l.sdl, l.wall, l.partition, l.other,
              l.G, l.Q, l.uls, l.cumG, l.cumQ, l.cumUls]),
          ] : []}
        />
      </Panel>

      <div className="nl-top">
        <Panel title="3  Cladding panel" note="Self-weight w = t x density, used by rows 1-2 of the component register.">
          <FieldGrid
            fields={[
              nf('tPanel', 'Panel thickness (mm)'),
              nf('hPanel', 'Panel height (m)'),
              nf('lPanel', 'Panel length (m)'),
              calcField('Wall weight w (kPa)', f(g?.wallWeight)),
              calcField('Panel area (m2)', f(g?.panelArea)),
            ]}
          />
        </Panel>
        <Panel title="Roof loads" aside="unfactored">
          <DataTable
            head={['Action', 'kPa', 'kN']}
            rows={[
              ['Dead G (excluding walls)', g?.roofGkpa ?? null, g ? g.roofGkpa * g.roofArea : null],
              ['Imposed Q', g?.roofQkpa ?? null, g ? g.roofQkpa * g.roofArea : null],
              ['Concentrated Q', null, 1.1],
            ]}
          />
        </Panel>
      </div>

      <Panel
        className="bf-full"
        title="4  Building components register"
        note="Blank area or weight uses the default shown in grey (wall panel area and wall weight on rows 1-2). Spacing gives line loads for members such as girts and purlins. Wind, snow and earthquake tabs add their own inputs for these rows."
      >
        <div className="sx-scroll">
          <table className="sx-table bf-table nl-wide-name nl-table-sel">
            <thead>
              <tr>
                <th className="sx-rownum">No.</th><th>Component</th><th>Surface</th>
                <th className="sx-num">Trib. area A (m2)</th><th className="sx-num">Weight w (kPa)</th>
                <th className="sx-num">Spacing (m)</th><th className="sx-num">W = A.w (kN)</th>
                <th className="sx-num">G line (kN/m)</th><th className="sx-num">Q line (kN/m)</th>
              </tr>
            </thead>
            <tbody>
              {state.comps.map((c, i) => {
                const r = g?.rows[i];
                return (
                  <tr key={i}>
                    <td className="sx-rownum">{i + 1}</td>
                    <TextCell value={c.name} onChange={(v) => setComp(i, { name: v })} />
                    <SelCell value={c.surface} options={['Wall', 'Roof']} onChange={(v) => setComp(i, { surface: v as 'Wall' | 'Roof' })} />
                    <NumCell value={c.area} placeholder={r ? f(r.area) : ''} onChange={(v) => setComp(i, { area: v })} />
                    <NumCell value={c.weight} placeholder={r ? f(r.weightKpa) : ''} onChange={(v) => setComp(i, { weight: v })} />
                    <NumCell value={c.spacing} onChange={(v) => setComp(i, { spacing: v })} />
                    <td className="bf-calc">{f(r?.weight)}</td>
                    <td className="bf-calc">{f(r?.lineG)}</td>
                    <td className="bf-calc">{f(r?.lineQ)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}
