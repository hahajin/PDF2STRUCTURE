// Summary tab: the headline design actions from every load case, plus the model validity checks.

import { f } from '../../sheetCells';
import { DataTable, Panel, okClass, type TabProps } from './ui';

export default function SummaryTab({ result, state }: TabProps) {
  if (!result) return <p className="sx-note sx-error">Fix the inputs to see the summary.</p>;
  const { criteria: c, wind: w, snow: s, seismic: q, gravity: g, combos: k } = result;

  return (
    <>
      <div className="bf-two">
        <Panel title="1  Design criteria" aside={state.project}>
          <DataTable
            head={['Item', 'Value']}
            rows={[
              ['Importance level / life', `IL${state.il}, ${c.lifeCategory}`],
              ['Wind ULS / SLS', `${c.windUlsText} / ${c.windSlsText}`],
              ['Snow ULS', c.snowText],
              ['Earthquake', c.eqText],
              ['Levels / roof height', `${g.levels.length}, ${f(result.h)} m`],
              ['Plan area / overall X x Y', `${f(result.plan.area)} m2, ${f(result.plan.dx)} x ${f(result.plan.dy)} m`],
            ]}
          />
        </Panel>
        <Panel title="2  Gravity">
          <DataTable
            head={['Quantity', 'Value', 'Unit']}
            rows={[
              ['Total suspended floor area', g.floorArea, 'm2'],
              ['Total dead load G (levels)', g.totalG, 'kN'],
              ['Total imposed load Q (levels)', g.totalQ, 'kN'],
              ['Ground-storey wall straight to ground', g.groundWall, 'kN'],
              ['Governing downward roof action', k.roofDown, 'kPa'],
              ['Uplift 0.9G + Wu', k.roofUplift, 'kPa'],
            ]}
          />
        </Panel>
      </div>

      <div className="bf-two">
        <Panel title={`3  Wind (AS/NZS 1170.2, region ${w.region})`}>
          <DataTable
            head={['Quantity', 'ULS', 'SLS', 'Unit']}
            rows={[
              ['Regional speed VR', w.vrUls, w.vrSls, 'm/s'],
              ['Design speed Vdes,theta', w.vdesUls, w.vdesSls, 'm/s'],
              ['Dynamic pressure q', w.qUls, w.qSls, 'kPa'],
              ['Base shear, wind along X', w.x.shear, w.x.shearSls, 'kN'],
              ['Base shear, wind along Y', w.y.shear, w.y.shearSls, 'kN'],
              ['Roof suction (envelope)', w.roofSuction, null, 'kPa'],
              ['Roof pressure (envelope)', w.roofPressure, null, 'kPa'],
              ['Cladding external (outward / inward)', w.cladOut, w.cladIn, 'kPa'],
            ]}
          />
        </Panel>
        <Panel title="4  Snow and earthquake">
          <DataTable
            head={['Quantity', 'ULS', 'SLS', 'Unit']}
            rows={[
              ['Roof snow load s', s.sUls, s.sSls, 'kPa'],
              ['Design coefficient Cd(T1)', q.uls.cdDesign, q.sls?.cdDesign ?? null, '-'],
              ['Seismic weight Wt', q.wt, null, 'kN'],
              ['Base shear V', q.vUls, q.vSls, 'kN'],
              ['Fundamental period T1', q.t1, null, 's'],
              ['Governing lateral action', q.governing, null, ''],
            ]}
          />
        </Panel>
      </div>

      <Panel className="bf-full" title="5  Forces by level (ULS unless noted)">
        <DataTable
          head={['Level', 'z (m)', 'G (kN)', 'Q (kN)', 'Cum. ULS vertical (kN)', 'Wind X (kN)', 'Wind Y (kN)',
            'Earthquake (kN)', 'Shear wind X', 'Shear wind Y', 'Shear earthquake']}
          rows={g.levels.map((l, i) => [l.name, l.z, l.G, l.Q, l.cumUls, w.levels[i].x.force, w.levels[i].y.force,
            q.levels[i].force, w.levels[i].x.shear, w.levels[i].y.shear, q.levels[i].shear]).reverse()}
        />
      </Panel>

      <Panel className="bf-full" title="6  Model checks">
        <div className="sx-scroll">
          <table className="sx-table bf-table">
            <thead><tr><th>Check</th><th>Result</th><th>Comment</th></tr></thead>
            <tbody>
              {result.checks.map((r, i) => (
                <tr key={i}>
                  <td className="bf-label">{r.text}</td>
                  <td className={`bf-label ${okClass(r.ok)}`}>{r.result}</td>
                  <td className="bf-label bf-note">{r.comment}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}
