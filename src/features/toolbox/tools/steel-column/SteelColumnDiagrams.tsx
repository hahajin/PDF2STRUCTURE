// SVG drawings for the steel column tool:
//   SectionChart      cross-section with the x / y (and principal u / v) axes and shear centre
//   ElevationChart    column, axial force, moment diagrams and shears in both planes
//   InteractionChart  N - M capacity of the section and of the member about each axis

import { endShear, type ColumnInput, type ColumnResult, type Curve, type Ends } from './steelColumnCalc.ts';
import type { Section } from './steelColumnSections.ts';

const COLOR = {
  steel: '#8fa3bf', line: '#1e3a5f', axis: '#2563eb', principal: '#7c3aed', force: '#c02814',
  moment: '#c02814', shear: '#2563eb', member: '#008032', support: '#6b7280',
};

const num = (v: number, n = 1) => String(Number(v.toFixed(n)));

function outline(s: Section): string {
  const { d, b, tf, tw, ro } = s;
  const poly = (pts: [number, number][]) => `M${pts.map((p) => p.join(' ')).join(' L')} Z`;
  if (s.shape === 'I') {
    const a = (b - tw) / 2;
    return poly([[0, 0], [b, 0], [b, tf], [a + tw, tf], [a + tw, d - tf], [b, d - tf], [b, d], [0, d],
      [0, d - tf], [a, d - tf], [a, tf], [0, tf]]);
  }
  if (s.shape === 'C') return poly([[0, 0], [b, 0], [b, tf], [tw, tf], [tw, d - tf], [b, d - tf], [b, d], [0, d]]);
  if (s.shape === 'L') return poly([[0, 0], [tw, 0], [tw, d - tw], [b, d - tw], [b, d], [0, d]]);
  if (s.shape === 'CHS') {
    const circle = (r: number) => `M${d / 2 - r} ${d / 2} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0 Z`;
    return `${circle(d / 2)} ${circle(d / 2 - tw)}`;
  }
  const rect = (x: number, y: number, w: number, h: number, r: number) =>
    `M${x + r} ${y} h${w - 2 * r} a${r} ${r} 0 0 1 ${r} ${r} v${h - 2 * r} a${r} ${r} 0 0 1 ${-r} ${r} ` +
    `h${-(w - 2 * r)} a${r} ${r} 0 0 1 ${-r} ${-r} v${-(h - 2 * r)} a${r} ${r} 0 0 1 ${r} ${-r} Z`;
  return `${rect(0, 0, b, d, ro)} ${rect(tw, tw, b - 2 * tw, d - 2 * tw, Math.max(0, ro - tw))}`;
}

export function SectionChart({ section: s }: { section: Section }) {
  const W = 340;
  const H = 300;
  const k = Math.min(200 / s.b, 210 / s.d);
  // centroid on screen
  const cx = W / 2;
  const cy = H / 2 - 4;
  const ox = cx - s.cx * k;
  const oy = cy - (s.d - s.cy) * k;
  const reach = Math.max((s.b * k) / 2, (s.d * k) / 2) + 26;
  const axis = (angle: number, label: string, color: string, len: number, dash?: string) => {
    const dx = Math.cos(angle) * len;
    const dy = -Math.sin(angle) * len;
    return (
      <g stroke={color} fill={color}>
        <line x1={cx - dx} y1={cy - dy} x2={cx + dx} y2={cy + dy} strokeWidth={1} strokeDasharray={dash} />
        <text x={cx + dx * 1.09} y={cy + dy * 1.09 + 4} textAnchor="middle" fontSize={12} stroke="none">{label}</text>
      </g>
    );
  };
  // shear centre in geometric axes, from the principal components
  const sx = s.e1 * Math.cos(s.alpha) - s.e2 * Math.sin(s.alpha);
  const sy = s.e1 * Math.sin(s.alpha) + s.e2 * Math.cos(s.alpha);
  return (
    <svg className="bf-svg sc-section" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Cross-section of ${s.name}`}>
      <g transform={`translate(${ox} ${oy}) scale(${k})`}>
        <path d={outline(s)} fill={COLOR.steel} fillRule="evenodd" stroke={COLOR.line} strokeWidth={1.2 / k} />
      </g>
      {axis(0, 'x', COLOR.axis, reach, '7 3')}
      {axis(Math.PI / 2, 'y', COLOR.axis, reach, '7 3')}
      {s.shape === 'L' && axis(s.alpha, 'u', COLOR.principal, reach - 4, '2 3')}
      {s.shape === 'L' && axis(s.alpha + Math.PI / 2, 'v', COLOR.principal, reach - 4, '2 3')}
      {(sx !== 0 || sy !== 0) && (
        <g>
          <circle cx={cx + sx * k} cy={cy - sy * k} r={3} fill={COLOR.force} />
          <text x={cx + sx * k - 6} y={cy - sy * k - 6} textAnchor="end" fontSize={10} fill={COLOR.force}>shear centre</text>
        </g>
      )}
      <circle cx={cx} cy={cy} r={2.4} fill={COLOR.line} />
      <text x={W / 2} y={H - 6} textAnchor="middle" fontSize={11} fill="currentColor">
        {s.name}: d {num(s.d)}, b {num(s.b)}, {s.tf === s.tw ? `t ${num(s.tw)}` : `tf ${num(s.tf)}, tw ${num(s.tw)}`} mm
      </text>
    </svg>
  );
}

/** Moment along the height (t = 0 bottom, 1 top): straight, or a parabola through mid-height. */
function momentAt(m: Ends, t: number): number {
  if (m.mid === null) return m.bot + (m.top - m.bot) * t;
  const a = 2 * (m.top + m.bot - 2 * m.mid);
  return a * t * t + (m.top - m.bot - a) * t + m.bot;
}

export function ElevationChart({ input, result }: { input: ColumnInput; result: ColumnResult }) {
  const W = 720;
  const H = 360;
  const top = 62;
  const bot = 292;
  const Y = (t: number) => bot - t * (bot - top);
  const { mx, my, N, L } = input;
  const samples = Array.from({ length: 41 }, (_, i) => i / 40);
  const peak = Math.max(1e-9, ...samples.flatMap((t) => [Math.abs(momentAt(mx, t)), Math.abs(momentAt(my, t))]));

  const arrow = (x1: number, y1: number, x2: number, y2: number, color: string) => {
    const a = Math.atan2(y2 - y1, x2 - x1);
    const head = (da: number) => `${x2 - 9 * Math.cos(a + da)},${y2 - 9 * Math.sin(a + da)}`;
    return (
      <g stroke={color} fill={color} strokeWidth={1.6}>
        <line x1={x1} y1={y1} x2={x2 - 5 * Math.cos(a)} y2={y2 - 5 * Math.sin(a)} />
        <polygon points={`${x2},${y2} ${head(0.38)} ${head(-0.38)}`} stroke="none" />
      </g>
    );
  };

  const diagram = (cx: number, m: Ends, title: string, v: number, vName: string) => {
    const X = (t: number) => cx + (momentAt(m, t) / peak) * 66;
    const label = (t: number, value: number) => (
      <text x={X(t) + (value < 0 ? -5 : 5)} y={Y(t) + 4} textAnchor={value < 0 ? 'end' : 'start'} fontSize={11} fill={COLOR.moment}>
        {num(value)}
      </text>
    );
    return (
      <g>
        <text x={cx} y={20} textAnchor="middle" fontSize={12} fill="currentColor">{title} (kNm)</text>
        <path
          d={`M${cx} ${Y(0)} ${samples.map((t) => `L${X(t)} ${Y(t)}`).join(' ')} L${cx} ${Y(1)} Z`}
          fill={COLOR.moment} fillOpacity={0.15} stroke={COLOR.moment} strokeWidth={1.3}
        />
        <line x1={cx} y1={Y(0)} x2={cx} y2={Y(1)} stroke="currentColor" strokeWidth={1.6} />
        {label(1, m.top)}
        {label(0, m.bot)}
        {m.mid !== null && label(0.5, m.mid)}
        <text x={cx} y={H - 18} textAnchor="middle" fontSize={11} fill={COLOR.shear}>{vName} = {num(v)} kN</text>
      </g>
    );
  };

  const x0 = 110;
  const compression = N >= 0;
  return (
    <svg className="bf-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Column elevation with axial force and moment diagrams">
      <rect x={x0 - 7} y={top} width={14} height={bot - top} fill={COLOR.steel} stroke={COLOR.line} />
      <line x1={x0 - 34} y1={bot} x2={x0 + 34} y2={bot} stroke={COLOR.support} strokeWidth={2} />
      {[-28, -16, -4, 8, 20, 32].map((dx) => (
        <line key={dx} x1={x0 + dx} y1={bot} x2={x0 + dx - 7} y2={bot + 8} stroke={COLOR.support} />
      ))}
      <polygon points={`${x0 + 8},${top} ${x0 + 22},${top - 8} ${x0 + 22},${top + 8}`} fill="none" stroke={COLOR.support} />
      {compression ? arrow(x0, top - 40, x0, top - 2, COLOR.force) : arrow(x0, top - 2, x0, top - 40, COLOR.force)}
      <text x={x0 + 8} y={top - 28} fontSize={12} fill={COLOR.force}>N* = {num(Math.abs(N))} kN {compression ? '(C)' : '(T)'}</text>
      <line x1={x0 - 52} y1={top} x2={x0 - 52} y2={bot} stroke={COLOR.axis} />
      <line x1={x0 - 57} y1={top} x2={x0 - 47} y2={top} stroke={COLOR.axis} />
      <line x1={x0 - 57} y1={bot} x2={x0 - 47} y2={bot} stroke={COLOR.axis} />
      <text x={x0 - 60} y={(top + bot) / 2} textAnchor="middle" fontSize={11} fill={COLOR.axis}
        transform={`rotate(-90 ${x0 - 60} ${(top + bot) / 2})`}>L = {num(L, 2)} m</text>
      <text x={x0} y={H - 30} textAnchor="middle" fontSize={11} fill="currentColor">
        kex L = {num(input.kex * L, 2)} m, key L = {num(input.key * L, 2)} m
      </text>
      <text x={x0} y={H - 14} textAnchor="middle" fontSize={11} fill="currentColor">
        {result.ax[result.Ne[1] < result.Ne[0] ? 1 : 0]} buckling is the weaker
      </text>
      {diagram(360, mx, 'M*x', input.vy ?? endShear(mx, L), 'V*y')}
      {diagram(580, my, 'M*y', input.vx ?? endShear(my, L), 'V*x')}
    </svg>
  );
}

export function InteractionChart({ curve }: { curve: Curve }) {
  const W = 420;
  const H = 300;
  const pad = { l: 56, r: 16, t: 26, b: 40 };
  const all = [...curve.section, ...curve.member, curve.demand];
  const nMax = Math.max(1e-9, ...all.map((p) => p.n)) * 1.05;
  const mMax = Math.max(1e-9, ...all.map((p) => p.m)) * 1.1;
  const X = (m: number) => pad.l + (m / mMax) * (W - pad.l - pad.r);
  const Y = (n: number) => H - pad.b - (n / nMax) * (H - pad.t - pad.b);
  const path = (pts: { m: number; n: number }[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.m)} ${Y(p.n)}`).join(' ');
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  return (
    <svg className="bf-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Axial and moment capacity about ${curve.axis}`}>
      {ticks.map((t) => (
        <g key={t} fontSize={10} fill="currentColor">
          <line x1={X(t * mMax)} y1={pad.t} x2={X(t * mMax)} y2={H - pad.b} stroke="currentColor" strokeOpacity={0.12} />
          <line x1={pad.l} y1={Y(t * nMax)} x2={W - pad.r} y2={Y(t * nMax)} stroke="currentColor" strokeOpacity={0.12} />
          <text x={X(t * mMax)} y={H - pad.b + 13} textAnchor="middle">{num(t * mMax, mMax < 10 ? 1 : 0)}</text>
          <text x={pad.l - 5} y={Y(t * nMax) + 3} textAnchor="end">{num(t * nMax, 0)}</text>
        </g>
      ))}
      <text x={(pad.l + W - pad.r) / 2} y={H - 8} textAnchor="middle" fontSize={11} fill="currentColor">
        M about {curve.axis} (kNm)
      </text>
      <text x={14} y={(pad.t + H - pad.b) / 2} textAnchor="middle" fontSize={11} fill="currentColor"
        transform={`rotate(-90 14 ${(pad.t + H - pad.b) / 2})`}>N (kN)</text>
      <path d={path(curve.section)} fill="none" stroke={COLOR.line} strokeWidth={1.8} />
      <path d={path(curve.member)} fill="none" stroke={COLOR.member} strokeWidth={1.8} />
      <circle cx={X(curve.demand.m)} cy={Y(curve.demand.n)} r={4.5} fill={COLOR.force} />
      <g fontSize={10}>
        <text x={pad.l + 4} y={14} fill={COLOR.line}>section φ capacity</text>
        <text x={pad.l + 118} y={14} fill={COLOR.member}>member φ capacity</text>
        <text x={pad.l + 240} y={14} fill={COLOR.force}>● design actions</text>
      </g>
    </svg>
  );
}
