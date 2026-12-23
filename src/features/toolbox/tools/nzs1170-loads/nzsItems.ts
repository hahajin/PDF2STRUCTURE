// Catalogue of building appendages and secondary elements to be checked for self-weight, wind and
// earthquake. All dimensions, weights and coefficients are typical starting values for preliminary
// design and can be overridden item by item - replace them with supplier data.

/**
 * How wind acts on the item:
 *  face     cladding-like element on a wall (Cp,e x Kl with internal pressure)
 *  roof     element lying on the roof (roof zone envelope x Kl)
 *  wall     free-standing wall, parapet, fence or sign (AS/NZS 1170.2 Table D2 net pressure)
 *  prism    box-shaped object (Appendix E drag, by d/b)
 *  cylinder round object on its diameter b (drag)
 *  canopy   horizontal element cantilevered from a wall (net up / down pressure)
 *  none     inside the enclosed building
 */
export type WindModel = 'face' | 'roof' | 'wall' | 'prism' | 'cylinder' | 'canopy' | 'none';

export interface ItemDef {
  key: string; group: ItemGroup; name: string; use: 'Both' | 'Residential' | 'Commercial';
  wind: WindModel;
  /** Width / length, height and depth / projection (m). */
  b: number; h: number; d: number;
  /** Self-weight value and what it multiplies: face area b x h, plan area b x d, length b, or one unit. */
  w: number; per: 'bh' | 'bd' | 'b' | 'unit';
  /** Default position: the roof, the first suspended level or the ground. */
  at: 'roof' | 'level' | 'ground';
  tp: number; mup: number;
  /** Local pressure factor Kl for face / roof items. */
  kl?: number;
  /** Fixed default net coefficient (otherwise it is calculated from the wind model). */
  cf?: number;
  /** Horizontal cantilever: gravity and vertical earthquake make a moment at the support. */
  cantilever?: boolean;
  /** Barrier imposed line load at the top (kN/m), AS/NZS 1170.1 Table 3.3. */
  barrier?: number;
  note?: string;
}

export type ItemGroup = 'Roof and rooftop' | 'Facade and wall-mounted' | 'Site and free-standing' | 'Internal';
export const ITEM_GROUPS: ItemGroup[] = ['Roof and rooftop', 'Facade and wall-mounted', 'Site and free-standing', 'Internal'];

export const ITEMS: ItemDef[] = [
  // ---- roof and rooftop
  { key: 'roofsheet', group: 'Roof and rooftop', name: 'Roof sheeting and fixings', use: 'Both', wind: 'roof', b: 0.9, h: 0.05, d: 0.9, w: 0.1, per: 'bd', at: 'roof', tp: 0.3, mup: 1.25, kl: 3 },
  { key: 'purlin', group: 'Roof and rooftop', name: 'Roof purlin (b = span, d = spacing)', use: 'Both', wind: 'roof', b: 6, h: 0.2, d: 1.2, w: 0.15, per: 'bd', at: 'roof', tp: 0.3, mup: 1.25, kl: 1.5 },
  { key: 'skylight', group: 'Roof and rooftop', name: 'Skylight / roof window', use: 'Both', wind: 'roof', b: 1.2, h: 0.15, d: 1.2, w: 0.4, per: 'bd', at: 'roof', tp: 0.3, mup: 1, kl: 2 },
  { key: 'pvflush', group: 'Roof and rooftop', name: 'Solar PV panel, flush on roof', use: 'Both', wind: 'roof', b: 1.75, h: 0.1, d: 1.1, w: 0.15, per: 'bd', at: 'roof', tp: 0.3, mup: 1.25, kl: 2 },
  { key: 'pvtilt', group: 'Roof and rooftop', name: 'Solar PV array, tilted frame', use: 'Commercial', wind: 'canopy', b: 6, h: 0.6, d: 2, w: 0.25, per: 'bd', at: 'roof', tp: 0.3, mup: 1.25, cf: 1.5, note: 'Net coefficient 1.5 is an assumption; use wind tunnel or supplier data' },
  { key: 'eave', group: 'Roof and rooftop', name: 'Roof eave / overhang', use: 'Residential', wind: 'canopy', b: 3, h: 0.2, d: 0.6, w: 0.45, per: 'bd', at: 'roof', tp: 0.3, mup: 1.25, cf: 1.5, cantilever: true },
  { key: 'parapet', group: 'Roof and rooftop', name: 'Parapet', use: 'Both', wind: 'wall', b: 6, h: 1, d: 0.15, w: 1, per: 'bh', at: 'roof', tp: 0.3, mup: 1.25, note: 'Treated as a free-standing wall (conservative)' },
  { key: 'hvac', group: 'Roof and rooftop', name: 'Rooftop plant / HVAC unit', use: 'Commercial', wind: 'prism', b: 2, h: 1.5, d: 1.5, w: 5, per: 'unit', at: 'roof', tp: 0.3, mup: 1.25 },
  { key: 'tank', group: 'Roof and rooftop', name: 'Water tank (full)', use: 'Both', wind: 'cylinder', b: 1.8, h: 1.8, d: 1.8, w: 50, per: 'unit', at: 'roof', tp: 0.3, mup: 1.25, note: 'Weight is the full operating weight' },
  { key: 'screen', group: 'Roof and rooftop', name: 'Plant screen / louvre enclosure', use: 'Commercial', wind: 'wall', b: 6, h: 2, d: 0.6, w: 0.35, per: 'bh', at: 'roof', tp: 0.3, mup: 1.25, note: 'Solid screen with d = depth of the support frame; for open louvres override the coefficient with Kp applied' },
  { key: 'chimney', group: 'Roof and rooftop', name: 'Masonry / precast chimney', use: 'Residential', wind: 'prism', b: 0.8, h: 1.5, d: 0.5, w: 8, per: 'unit', at: 'roof', tp: 0.2, mup: 1 },
  { key: 'flue', group: 'Roof and rooftop', name: 'Flue / exhaust stack', use: 'Both', wind: 'cylinder', b: 0.4, h: 2.5, d: 0.4, w: 0.8, per: 'unit', at: 'roof', tp: 0.3, mup: 1.25 },
  { key: 'mast', group: 'Roof and rooftop', name: 'Antenna / communications mast', use: 'Commercial', wind: 'cylinder', b: 0.15, h: 6, d: 0.15, w: 1.5, per: 'unit', at: 'roof', tp: 0.8, mup: 1.25, note: 'Add antenna and dish areas as separate items' },
  { key: 'dish', group: 'Roof and rooftop', name: 'Satellite dish', use: 'Both', wind: 'wall', b: 1, h: 1, d: 0.3, w: 0.3, per: 'unit', at: 'roof', tp: 0.3, mup: 1.25, cf: 1.4 },
  // ---- facade and wall-mounted
  { key: 'precast', group: 'Facade and wall-mounted', name: 'Precast concrete wall panel', use: 'Commercial', wind: 'face', b: 3.5, h: 3.2, d: 0.15, w: 3.6, per: 'bh', at: 'level', tp: 0.3, mup: 1, kl: 1 },
  { key: 'fixing', group: 'Facade and wall-mounted', name: 'Panel fixings / cast-in connections', use: 'Commercial', wind: 'face', b: 3.5, h: 1.6, d: 0.15, w: 3.6, per: 'bh', at: 'level', tp: 0.3, mup: 1, kl: 1.5 },
  { key: 'cladding', group: 'Facade and wall-mounted', name: 'Lightweight cladding and girts', use: 'Both', wind: 'face', b: 6, h: 1.5, d: 0.2, w: 0.3, per: 'bh', at: 'level', tp: 0.3, mup: 1.25, kl: 1.5 },
  { key: 'curtain', group: 'Facade and wall-mounted', name: 'Curtain wall / glazing unit', use: 'Commercial', wind: 'face', b: 1.5, h: 3.2, d: 0.2, w: 0.6, per: 'bh', at: 'level', tp: 0.3, mup: 1, kl: 1.5 },
  { key: 'veneer', group: 'Facade and wall-mounted', name: 'Brick veneer', use: 'Residential', wind: 'face', b: 3, h: 2.4, d: 0.09, w: 1.7, per: 'bh', at: 'level', tp: 0.2, mup: 1.25, kl: 1 },
  { key: 'canopy', group: 'Facade and wall-mounted', name: 'Canopy / awning', use: 'Both', wind: 'canopy', b: 4, h: 0.2, d: 2, w: 0.5, per: 'bd', at: 'level', tp: 0.4, mup: 1.25, cf: 1.2, cantilever: true, note: 'Net coefficient 1.2 up or down is a conservative default; confirm with Table D8' },
  { key: 'balcony', group: 'Facade and wall-mounted', name: 'Cantilever balcony slab', use: 'Residential', wind: 'canopy', b: 4, h: 0.2, d: 1.5, w: 5, per: 'bd', at: 'level', tp: 0.3, mup: 1, cf: 1.2, cantilever: true, note: 'Floor imposed load on the balcony is checked separately' },
  { key: 'sunshade', group: 'Facade and wall-mounted', name: 'Sunshade / horizontal louvre blade', use: 'Commercial', wind: 'canopy', b: 3, h: 0.1, d: 0.6, w: 0.3, per: 'bd', at: 'level', tp: 0.3, mup: 1.25, cf: 1.5, cantilever: true },
  { key: 'balustrade', group: 'Facade and wall-mounted', name: 'Balustrade / barrier', use: 'Both', wind: 'wall', b: 4, h: 1.1, d: 0.05, w: 0.5, per: 'bh', at: 'level', tp: 0.2, mup: 1.25, barrier: 0.75, note: 'Use 1.5 or 3.0 kN/m where crowds can gather (AS/NZS 1170.1 Table 3.3)' },
  { key: 'wallsign', group: 'Facade and wall-mounted', name: 'Wall-mounted signage', use: 'Commercial', wind: 'face', b: 3, h: 1, d: 0.15, w: 0.3, per: 'bh', at: 'level', tp: 0.3, mup: 1.25, kl: 1.5 },
  { key: 'condenser', group: 'Facade and wall-mounted', name: 'AC outdoor unit on wall brackets', use: 'Both', wind: 'prism', b: 0.9, h: 0.7, d: 0.35, w: 0.7, per: 'unit', at: 'level', tp: 0.2, mup: 1.25, cantilever: true },
  // ---- site and free-standing
  { key: 'fence', group: 'Site and free-standing', name: 'Free-standing wall / solid fence', use: 'Both', wind: 'wall', b: 10, h: 2, d: 0.14, w: 2.5, per: 'bh', at: 'ground', tp: 0.3, mup: 1.25 },
  { key: 'hoarding', group: 'Site and free-standing', name: 'Pole sign / hoarding (b x h panel)', use: 'Commercial', wind: 'wall', b: 4, h: 2, d: 0.2, w: 0.5, per: 'bh', at: 'ground', tp: 0.4, mup: 1.25, note: 'Treated as touching the ground; raise the coefficient or use Table D2 for a clear gap below' },
  // ---- internal (no wind)
  { key: 'ceiling', group: 'Internal', name: 'Suspended ceiling and services', use: 'Commercial', wind: 'none', b: 6, h: 0.5, d: 6, w: 0.25, per: 'bd', at: 'level', tp: 0.4, mup: 1.25 },
  { key: 'partition', group: 'Internal', name: 'Lightweight partition', use: 'Both', wind: 'none', b: 4, h: 2.7, d: 0.1, w: 0.35, per: 'bh', at: 'level', tp: 0.3, mup: 1.25 },
  { key: 'blockwall', group: 'Internal', name: 'Heavy internal wall (blockwork)', use: 'Both', wind: 'none', b: 4, h: 2.7, d: 0.19, w: 2.8, per: 'bh', at: 'level', tp: 0.2, mup: 1 },
  { key: 'racking', group: 'Internal', name: 'Storage racking / tall shelving (loaded)', use: 'Commercial', wind: 'none', b: 2.7, h: 3, d: 0.9, w: 20, per: 'unit', at: 'ground', tp: 0.6, mup: 1.25 },
  { key: 'cylinderhw', group: 'Internal', name: 'Hot water cylinder', use: 'Residential', wind: 'none', b: 0.6, h: 1.6, d: 0.6, w: 3, per: 'unit', at: 'level', tp: 0.2, mup: 1.25 },
  { key: 'services', group: 'Internal', name: 'Pipework / ductwork run', use: 'Commercial', wind: 'none', b: 6, h: 0.4, d: 0.4, w: 0.3, per: 'b', at: 'level', tp: 0.4, mup: 1.25 },
  { key: 'equipment', group: 'Internal', name: 'Fixed machinery / switchboard', use: 'Commercial', wind: 'none', b: 1.2, h: 2, d: 0.6, w: 6, per: 'unit', at: 'ground', tp: 0.2, mup: 1.25 },
];

export const itemDef = (key: string) => ITEMS.find((i) => i.key === key);
export const WEIGHT_UNIT: Record<ItemDef['per'], string> = { bh: 'kPa x b.h', bd: 'kPa x b.d', b: 'kN/m x b', unit: 'kN each' };
export const WIND_LABEL: Record<WindModel, string> = {
  face: 'Wall pressure', roof: 'Roof pressure', wall: 'Free-standing wall', prism: 'Drag (box)',
  cylinder: 'Drag (round)', canopy: 'Canopy net', none: 'Internal',
};
