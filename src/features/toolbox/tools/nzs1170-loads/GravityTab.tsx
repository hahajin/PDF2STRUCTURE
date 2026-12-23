// Gravity tab: dead (G) and imposed (Q) actions level by level (slab, roof, walls, finishes and
// other items) and their totals down to the foundation.

import { FieldGrid, NumCell, SelCell, f } from '../../sheetCells';
import { OCCUPANCY_OPTIONS } from './nzsTables';
import { Panel, calcField, numField, DataTable, type TabProps } from './ui';

export default function GravityTab({ state, set, setLevel, result }: TabProps) {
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
        <Panel title="3  Roof loads" aside="unfactored">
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
    </>
  );
}
