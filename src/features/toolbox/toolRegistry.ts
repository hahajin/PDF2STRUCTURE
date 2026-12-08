// The toolbox is driven by this list. To add a tool: create its page component,
// then add one entry here. It appears on the project list page and gets the
// route /tools/<id>. Tool pages are loaded on demand.

import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { ArrowDownToLine, Bolt, Sigma, Spline, Warehouse, Wind, type LucideIcon } from 'lucide-react';

export interface ToolDef {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  component: LazyExoticComponent<ComponentType>;
}

export const TOOLS: ToolDef[] = [
  {
    id: 'section-properties',
    title: 'Section properties',
    description: 'Area, centroid, I, Z, S, r, Q for standard, composite and polygon sections',
    icon: Sigma,
    component: lazy(
      () => import('./tools/section-properties/SectionPropertiesTool'),
    ),
  },
  {
    id: 'beam-fea',
    title: '1D beam FEA',
    description:
      'Continuous beams with cantilevers: timber, concrete and steel sections, NZ load combinations, V / M / deflection and code checks',
    icon: Spline,
    component: lazy(() => import('./tools/beam-fea/BeamFeaTool')),
  },
  {
    id: 'portal-frame',
    title: '2D portal frame',
    description:
      'Portal frame with pinned or fixed bases: steel sections, point and trapezoidal member loads, load combinations, reactions, M / V / N and deflected shape',
    icon: Warehouse,
    component: lazy(() => import('./tools/portal-frame/PortalFrameTool')),
  },
  {
    id: 'nzs1170-loads',
    title: 'NZS 1170 loads',
    description:
      'Gravity, wind, snow and earthquake loads to AS/NZS 1170.0 / .2 / .3 and NZS 1170.5, one tab per load case, with combinations and parts',
    icon: Wind,
    component: lazy(() => import('./tools/nzs1170-loads/NzsLoadsTool')),
  },
  {
    id: 'differential-settlement',
    title: 'Differential settlement',
    description:
      'Polygon foundation on layered ground: raft, edge beams, wall strips, pads and bridge piles, settlement contour map, tilt and angular distortion',
    icon: ArrowDownToLine,
    component: lazy(() => import('./tools/differential-settlement/DifferentialSettlementTool')),
  },
  {
    id: 'bolt-connection',
    title: 'Steel bolt connection',
    description:
      'Bolted fin plate and beam splice connections to NZS 3404: bolt shear, bearing and tear-out, block shear, plate checks, detailing limits, longitudinal and cross-section drawings',
    icon: Bolt,
    component: lazy(() => import('./tools/bolt-connection/BoltConnectionTool')),
  },
];

export const getTool = (id: string | undefined) =>
  TOOLS.find((tool) => tool.id === id);
