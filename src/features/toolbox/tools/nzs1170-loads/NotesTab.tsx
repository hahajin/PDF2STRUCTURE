// Notes tab: basis, assumptions and limits of the tool.

import { STATUS_NOTE } from './nzsTables';
import { Panel } from './ui';

export default function NotesTab() {
  return (
    <>
      <Panel className="bf-full" title="1  Basis (Building Code B1/VM1, 2nd edition)">
        <p className="nl-text">
          AS/NZS 1170.0:2002 (APoE, combinations, minimum lateral resistance), AS/NZS 1170.1:2002 (imposed actions),
          AS/NZS 1170.2 (wind), AS/NZS 1170.3:2003 (snow) and NZS 1170.5:2004 (equivalent static earthquake,
          parts and components). B1/VM1 cites these editions except for wind, where it cites AS/NZS 1170.2:2011. Tables started from the NZS1170 Load Methodology workbook; the
          wind content uses the New Zealand regions and tables (2021 NZ1-NZ4 by default, 2011 A6/A7/W selectable on the Wind tab), and the building was extended to multiple levels.
        </p>
        <p className="nl-text">{STATUS_NOTE}</p>
      </Panel>
      <Panel className="bf-full" title="2  Assumptions">
        <p className="nl-text"><b>Blank = default.</b> A blank yellow cell uses the value shown in grey; type a number to override it.</p>
        <p className="nl-text"><b>Plan shape.</b> Areas and wall lengths follow the polygon. Wind uses the overall X and Y dimensions; re-entrant and irregular shapes need separate assessment.</p>
        <p className="nl-text"><b>Lumped levels.</b> Each level takes half the wall height below and above. The ground floor is slab-on-grade and is not part of the seismic weight.</p>
        <p className="nl-text"><b>Imposed loads.</b> Typical AS/NZS 1170.1 values by use; no area reduction. Concentrated loads, storage heights and barriers are checked separately.</p>
        <p className="nl-text"><b>Minimum lateral.</b> Defaults to 2.5 % of G + psi_c.Q, set conservatively; confirm the percentage in your copy of AS/NZS 1170.0 Cl 6.2.2 with amendments.</p>
        <p className="nl-text"><b>Appendages.</b> Catalogue sizes, weights and drag values are typical starting points. The canopy, tilted PV and top-face uplift coefficients and the 0.7 vertical earthquake factor are assumptions to confirm.</p>
        <p className="nl-text"><b>Snow.</b> kp is tabulated only for 1/150 (ULS) and 1/25 (SLS1); other return periods need a manual sg.</p>
      </Panel>
      <Panel className="bf-full" title="3  Not included">
        <p className="nl-text">Modal or time-history analysis, distribution of storey forces to individual walls and frames (see the Seismic load distribution tool, which uses AS/NZS 1170.4), across-wind and dynamic response, roof pitches of 10 degrees or more, snow drift, soil, liquefaction and retaining actions.</p>
        <p className="nl-text">This tool supports design but does not replace the licensed standards or a chartered engineer&apos;s judgement.</p>
      </Panel>
    </>
  );
}
