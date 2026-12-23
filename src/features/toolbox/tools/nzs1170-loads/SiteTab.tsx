// Site & criteria tab: project, plan outline vertices, levels and design criteria (AS/NZS 1170.0 Table 3.3).

import { Plus, Trash2 } from 'lucide-react';

import { FieldGrid, NumCell, SelCell, f } from '../../sheetCells';
import { BuildingSketch } from './LoadDiagrams';
import { floorLevel } from './nzsState';
import { ROOF_USE_OPTIONS } from './nzsTables';
import { DataTable, Panel, TextCell, calcField, numField, type TabProps } from './ui';

const ROOF_TYPES = ['Flat', 'Monopitch', 'Gable', 'Hip', 'Other'];

export default function SiteTab({ state, set, setLevel, input, result }: TabProps) {
  const nf = (k: Parameters<typeof numField>[2], label: string, title?: string, ph?: string) =>
    numField(state, set, k, label, title, ph);
  const crit = result?.criteria;
  const plan = result?.plan;

  const setVertex = (i: number, patch: { x?: string; y?: string }) =>
    set({ vertices: state.vertices.map((v, k) => (k === i ? { ...v, ...patch } : v)) });
  // A new floor goes under the roof and copies the floor below it.
  const addLevel = () => {
    const floors = state.levels.slice(0, -1);
    const name = `Level ${floors.length + 1}`;
    const added = floors.length ? { ...floors[floors.length - 1], name } : floorLevel(name);
    set({ levels: [...floors, added, state.levels[state.levels.length - 1]] });
  };

  return (
    <>
      <div className="nl-top">
        <div className="sx-stack">
          <Panel title="1  Project and site">
            <div className="sx-scroll">
              <table className="sx-table bf-table bf-fixed">
                <colgroup><col style={{ width: '30%' }} /><col style={{ width: '70%' }} /></colgroup>
                <tbody>
                  <tr>
                    <td className="bf-label">Project</td>
                    <TextCell value={state.project} onChange={(v) => set({ project: v })} />
                  </tr>
                </tbody>
              </table>
            </div>
            <FieldGrid
              fields={[
                nf('altitude', 'Site altitude E (m)', 'Used for snow and the wind altitude factor'),
                nf('pitch', 'Roof pitch (deg)', 'The wind tables apply under 10 degrees'),
                { label: 'Roof type', cell: <SelCell value={state.roofType} options={ROOF_TYPES} onChange={(v) => set({ roofType: v })} /> },
                { label: 'Roof use', cell: <SelCell value={state.roofUse} options={ROOF_USE_OPTIONS} onChange={(v) => set({ roofUse: v })} /> },
              ]}
            />
          </Panel>

          <Panel
            title="2  Site plan outline - vertex coordinates (m)"
            note="Enter the building outline in order around the perimeter, without repeating the first point. X is the first wind and earthquake axis, Y the second."
          >
            <div className="sx-scroll">
              <table className="sx-table bf-table">
                <thead>
                  <tr><th className="sx-rownum">No.</th><th className="sx-num">X (m)</th><th className="sx-num">Y (m)</th><th /></tr>
                </thead>
                <tbody>
                  {state.vertices.map((v, i) => (
                    <tr key={i}>
                      <td className="sx-rownum">{i + 1}</td>
                      <NumCell value={v.x} onChange={(x) => setVertex(i, { x })} />
                      <NumCell value={v.y} onChange={(y) => setVertex(i, { y })} />
                      <td className="nl-act">
                        <button
                          type="button" className="sx-btn" aria-label={`Remove vertex ${i + 1}`} title="Remove vertex"
                          disabled={state.vertices.length <= 3}
                          onClick={() => set({ vertices: state.vertices.filter((_, k) => k !== i) })}
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="nl-bar">
              <button type="button" className="sx-btn" onClick={() => set({ vertices: [...state.vertices, { x: '', y: '' }] })}>
                <Plus size={13} />
                Add vertex
              </button>
            </div>
            <FieldGrid
              fields={[
                calcField('Plan area (m2)', f(plan?.area)),
                calcField('Perimeter (m)', f(plan?.perimeter)),
                calcField('Overall X (m)', f(plan?.dx)),
                calcField('Overall Y (m)', f(plan?.dy)),
                calcField('Centroid X (m)', f(plan?.cx)),
                calcField('Centroid Y (m)', f(plan?.cy)),
              ]}
            />
          </Panel>
        </div>

        <div className="sx-stack">
          <Panel title="Building" aside={result ? `${state.levels.length} levels, h = ${f(result.h)} m` : undefined}>
            {result ? <BuildingSketch points={input.vertices} result={result} /> : <p className="sx-note sx-error">Fix the inputs to see the drawing.</p>}
          </Panel>

          <Panel
            title="3  Levels (bottom to top)"
            note="The ground floor is slab-on-grade and is not listed. A blank area uses the plan outline area; enter a value for a set-back or a void."
          >
            <div className="sx-scroll">
              <table className="sx-table bf-table">
                <thead>
                  <tr>
                    <th>Level</th><th className="sx-num">Storey height below (m)</th><th className="sx-num">Area (m2)</th>
                    <th className="sx-num">Elevation (m)</th><th />
                  </tr>
                </thead>
                <tbody>
                  {state.levels.map((l, i) => {
                    const r = result?.gravity.levels[i];
                    const isRoof = i === state.levels.length - 1;
                    return (
                      <tr key={i}>
                        <TextCell value={l.name} onChange={(v) => setLevel(i, { name: v })} />
                        <NumCell value={l.height} onChange={(v) => setLevel(i, { height: v })} />
                        <NumCell value={l.area} placeholder={f(r?.area)} onChange={(v) => setLevel(i, { area: v })} />
                        <td className="bf-calc">{f(r?.z)}</td>
                        <td className="nl-act">
                          {!isRoof && (
                            <button
                              type="button" className="sx-btn" aria-label={`Remove ${l.name}`} title="Remove level"
                              onClick={() => set({ levels: state.levels.filter((_, k) => k !== i) })}
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="nl-bar">
              <button type="button" className="sx-btn" onClick={addLevel}>
                <Plus size={13} />
                Add level below roof
              </button>
            </div>
          </Panel>

          <Panel title="Areas">
            <DataTable
              head={['Quantity', 'm2']}
              rows={[
                ['Plan outline', plan?.area ?? null],
                ['Total suspended floor area', result?.gravity.floorArea ?? null],
                ['Roof plan area', result?.gravity.roofArea ?? null],
              ]}
            />
          </Panel>
        </div>
      </div>

      <Panel
        className="bf-full"
        title="4  Design criteria"
        note="Annual probability of exceedance from AS/NZS 1170.0 Table 3.3. IL4 with a 100 year life needs a special study."
      >
        <FieldGrid
          fields={[
            nf('il', 'Importance level (1-4)'),
            nf('life', 'Design working life (years)'),
            calcField('Life category', crit?.lifeCategory ?? '-'),
            calcField('Wind ULS', crit?.windUlsText ?? '-'),
            calcField('Wind SLS1', crit?.windSlsText ?? '-', 'n/a for importance level 1'),
            calcField('Snow ULS', crit?.snowText ?? '-'),
            calcField('Earthquake ULS', crit?.eqText ?? '-'),
          ]}
        />
      </Panel>
    </>
  );
}
