// Gravity tab: dead (G) and imposed (Q) actions level by level, each level split into floor zones,
// voids and outriggers with their own use and loads, and the totals down to the foundation.

import { Plus, Trash2 } from 'lucide-react';

import { FieldGrid, NumCell, SelCell, f } from '../../sheetCells';
import { ZONE_KINDS, type ZoneKind } from './nzsCalc';
import { floorZone, roofZone, type ZoneRow } from './nzsState';
import { OCCUPANCY_OPTIONS } from './nzsTables';
import { Panel, TextCell, calcField, numField, DataTable, type Row, type TabProps } from './ui';

const dash = <td className="bf-label">-</td>;

export default function GravityTab({ state, set, setLevel, result }: TabProps) {
  const nf = (k: Parameters<typeof numField>[2], label: string, title?: string, ph?: string) =>
    numField(state, set, k, label, title, ph);
  const g = result?.gravity;

  const setZones = (i: number, zones: ZoneRow[]) => setLevel(i, { zones });
  const setZone = (i: number, k: number, patch: Partial<ZoneRow>) =>
    setZones(i, state.levels[i].zones.map((z, j) => (j === k ? { ...z, ...patch } : z)));
  const addZone = (i: number, isRoof: boolean) => {
    const zones = state.levels[i].zones;
    const make = isRoof ? roofZone : floorZone;
    setZones(i, [...zones, make(`Zone ${zones.length + 1}`, { area: '0' })]);
  };

  return (
    <>
      <Panel
        className="bf-full"
        title="1  Loads by level and floor zone (inputs)"
        note="Floor: area inside the site outline; leave one floor zone per level blank to take what is left after the voids and other zones. Void: an opening, no load. Outrigger: floor beyond the outline (balcony, cantilever), added to the area. Slab weight = thickness x concrete density. Finishes covers toppings, ceilings and services. External wall is per m2 of wall face; internal walls per m2 of floor. Other is a lump sum (plant, tanks, stairs, frame members). Blank wall length uses the plan perimeter; blank Q uses AS/NZS 1170.1 for the use. Check storage, balcony, assembly and corridor loads against AS/NZS 1170.1 Table 3.1. Wall length and wind widths do not follow outriggers or voids, so adjust them if needed."
      >
        <div className="sx-scroll">
          <table className="sx-table bf-table nl-table-sel nl-levels">
            <thead>
              <tr>
                <th>Level / zone</th><th>Type</th><th>Use</th><th className="sx-num">Area (m2)</th>
                <th className="sx-num">Slab thickness (mm)</th><th className="sx-num">Roof dead (kPa)</th>
                <th className="sx-num">Finishes / services (kPa)</th><th className="sx-num">Internal walls (kPa)</th>
                <th className="sx-num">Imposed Q (kPa)</th><th className="sx-num">External wall (kPa)</th>
                <th className="sx-num">Wall length (m)</th><th className="sx-num">Other (kN)</th><th />
              </tr>
            </thead>
            {state.levels.map((l, i) => {
              const r = g?.levels[i];
              const isRoof = i === state.levels.length - 1;
              return (
                <tbody key={i}>
                  <tr className="nl-level">
                    <td className="bf-label">{l.name}</td>
                    <td className="bf-label" colSpan={2}>
                      {r && `void ${f(r.voidArea)} m2, outrigger ${f(r.outriggerArea)} m2`}
                    </td>
                    <td className="bf-calc">{f(r?.area)}</td>
                    <td className="bf-label" colSpan={5} />
                    <NumCell value={l.wallKpa} onChange={(v) => setLevel(i, { wallKpa: v })} />
                    <NumCell value={l.wallLength} placeholder={f(r?.wallLength)} onChange={(v) => setLevel(i, { wallLength: v })} />
                    <NumCell value={l.other} onChange={(v) => setLevel(i, { other: v })} />
                    <td className="nl-act">
                      <button type="button" className="sx-btn" title="Add zone" aria-label={`Add zone to ${l.name}`} onClick={() => addZone(i, isRoof)}>
                        <Plus size={13} />
                      </button>
                    </td>
                  </tr>
                  {l.zones.map((z, k) => {
                    const c = r?.zones[k];
                    const isVoid = z.kind === 'Void';
                    const num = (key: 'slabT' | 'roofG' | 'sdl' | 'partition') =>
                      isVoid ? dash : <NumCell value={z[key]} onChange={(v) => setZone(i, k, { [key]: v })} />;
                    return (
                      <tr key={k}>
                        <TextCell value={z.name} onChange={(v) => setZone(i, k, { name: v })} />
                        <SelCell
                          value={z.kind} options={ZONE_KINDS}
                          onChange={(v) => setZone(i, k, {
                            kind: v as ZoneKind,
                            // A zone turned from a void into floor needs a use again.
                            ...(v !== 'Void' && !isRoof && !z.use ? { use: 'Offices' } : {}),
                          })}
                        />
                        {isVoid ? dash : isRoof
                          ? <td className="bf-label">Roof</td>
                          : <SelCell value={z.use} options={OCCUPANCY_OPTIONS} onChange={(v) => setZone(i, k, { use: v })} />}
                        <NumCell value={z.area} placeholder={f(c?.area)} onChange={(v) => setZone(i, k, { area: v })} />
                        {num('slabT')}
                        {isRoof ? num('roofG') : dash}
                        {num('sdl')}
                        {isRoof ? dash : num('partition')}
                        {isVoid ? dash : <NumCell value={z.q} placeholder={f(c?.q)} onChange={(v) => setZone(i, k, { q: v })} />}
                        <td className="bf-label" colSpan={3} />
                        <td className="nl-act">
                          <button
                            type="button" className="sx-btn" title="Remove zone" aria-label={`Remove ${z.name} from ${l.name}`}
                            disabled={l.zones.length <= 1}
                            onClick={() => setZones(i, l.zones.filter((_, j) => j !== k))}
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              );
            }).reverse()}
          </table>
        </div>
        <FieldGrid fields={[nf('rhoC', 'Concrete density (kN/m3)'), calcField('Ground-storey wall to ground (kN)', f(g?.groundWall), 'Lower half of the ground-storey external walls')]} />
      </Panel>

      <Panel
        className="bf-full"
        title="2  Loads by level and zone (unfactored, kN)"
        note="Zone rows carry the slab, roof, finishes, internal walls and imposed load; external walls and other loads are on the level total. Each level takes half the wall height below and above it (the roof takes the parapet, set on the Wind tab). Cumulative values are the level and everything above. No imposed-load area reduction is applied."
      >
        <DataTable
          head={['Level / zone', 'Area (m2)', 'Slab', 'Roof', 'Finishes', 'Ext. wall', 'Int. wall', 'Other', 'G', 'Q',
            'ULS max(1.35G, 1.2G+1.5Q)', 'Cum. G', 'Cum. Q', 'Cum. ULS']}
          rows={g ? [...g.levels].reverse().flatMap((l): Row[] => [
            { group: l.name },
            ...l.zones.filter((z) => z.kind !== 'Void').map((z): Row => [
              z.name, z.area, z.slab, z.roof, z.sdl, '', z.partition, '', z.G, z.Q,
              Math.max(1.35 * z.G, 1.2 * z.G + 1.5 * z.Q), '', '', '',
            ]),
            [`${l.name} total`, l.area, l.slab, l.roof, l.sdl, l.wall, l.partition, l.other, l.G, l.Q,
              l.uls, l.cumG, l.cumQ, l.cumUls],
          ]) : []}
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
