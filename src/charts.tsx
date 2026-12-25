import { useId, useRef, useState, type PointerEvent } from 'react';
import type { Punto } from './lib/calc';
import { dayLabel, monthName, short, signed } from './lib/format';

const W = 390;
const ticks = (lo: number, hi: number) => {
  const span = Math.max(hi - lo, 100);
  const raw = span / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((k) => k * mag).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 0.001; v += step) out.push(Math.round(v));
  return out;
};
const time = (d: string) => Date.parse(`${d}T12:00`);

/** Linea del risultato cumulato: verde sopra la parità, rossa sotto. */
export function Andamento({ pts, onPick }: { pts: Punto[]; onPick: (p: Punto | null) => void }) {
  const id = useId();
  const svg = useRef<SVGSVGElement>(null);
  const [sel, setSel] = useState<number | null>(null);
  const H = 210, top = 14, bot = 24, right = 44;
  const lo = Math.min(0, ...pts.map((p) => p.cum)), hi = Math.max(0, ...pts.map((p) => p.cum));
  const pad = (hi - lo || 100) * 0.06;
  const y = (v: number) => top + ((hi + pad - v) / (hi - lo + 2 * pad)) * (H - top - bot);
  const t0 = time(pts[0]!.day), t1 = time(pts[pts.length - 1]!.day);
  const x = (d: string) => ((time(d) - t0) / (t1 - t0 || 1)) * (W - right);
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(1)} ${y(p.cum).toFixed(1)}`).join('');
  const z = y(0);
  const last = pts[pts.length - 1]!;
  const cur = sel === null ? null : pts[sel]!;
  const move = (e: PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    pts.forEach((p, i) => { if (Math.abs(x(p.day) - px) < Math.abs(x(pts[best]!.day) - px)) best = i; });
    setSel(best);
    onPick(pts[best]!);
  };
  const end = () => { setSel(null); onPick(null); };
  const dot = cur ?? last;
  return (
    <svg ref={svg} className="chart scrub" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Andamento cumulato dal ${dayLabel(pts[0]!.day, true)} al ${dayLabel(last.day, true)}: ${signed(last.cum)}`}
      onPointerDown={move} onPointerMove={(e) => (e.pointerType === 'mouse' || e.pressure > 0) && move(e)} onPointerUp={end} onPointerLeave={end} onPointerCancel={end}>
      <defs>
        <clipPath id={`${id}a`}><rect x="0" y="0" width={W} height={z} /></clipPath>
        <clipPath id={`${id}b`}><rect x="0" y={z} width={W} height={H - z} /></clipPath>
      </defs>
      {ticks(lo, hi).map((v) => <g key={v}><path className={v ? 'grid' : 'zero'} d={`M0 ${y(v)}H${W - right}`} /><text x={W - 4} y={y(v) + 4} textAnchor="end">{short(v)}</text></g>)}
      {(['gain', 'loss'] as const).map((k, i) => (
        <g key={k} clipPath={`url(#${id}${i ? 'b' : 'a'})`}>
          <path className={`area ${k}`} d={`${path}L${x(last.day)} ${z}L0 ${z}Z`} />
          <path className={`ln ${k}`} d={path} />
        </g>
      ))}
      {cur && <path className="cross" d={`M${x(cur.day)} ${top}V${H - bot}`} />}
      <circle className={`dot ${dot.cum < 0 ? 'loss' : 'gain'}`} cx={x(dot.day)} cy={y(dot.cum)} r="5" />
      <text x="4" y={H - 6}>{dayLabel(pts[0]!.day)}</text>
      <text x={W - right} y={H - 6} textAnchor="end">{dayLabel(last.day)}</text>
    </svg>
  );
}

export interface Barra { ym: string; won: number; lost: number; net: number }
/** Vincite verso l'alto, perdite verso il basso, trattino chiaro sul netto. */
export function Mesi({ data, sel, onSel }: { data: Barra[]; sel: string; onSel: (ym: string) => void }) {
  const H = 230, top = 12, bot = 26, right = 44;
  const hi = Math.max(100, ...data.map((d) => d.won)), lo = -Math.max(100, ...data.map((d) => d.lost));
  const y = (v: number) => top + ((hi - v) / (hi - lo)) * (H - top - bot);
  const slot = (W - right) / data.length, bw = Math.min(26, slot * 0.6);
  const bar = (x: number, v: number) => {
    const a = y(0), b = y(v), r = Math.min(4, Math.abs(a - b)), s = v > 0 ? 1 : -1;
    return `M${x} ${a - s}V${b + s * r}Q${x} ${b} ${x + r} ${b}H${x + bw - r}Q${x + bw} ${b} ${x + bw} ${b + s * r}V${a - s}Z`;
  };
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Vincite e perdite per mese">
      {ticks(lo, hi).map((v) => <g key={v}><path className={v ? 'grid' : 'zero'} d={`M0 ${y(v)}H${W - right}`} /><text x={W - 4} y={y(v) + 4} textAnchor="end">{short(v)}</text></g>)}
      {data.map((d, i) => {
        const x = i * slot + (slot - bw) / 2;
        return (
          <g key={d.ym} className="mbar" data-on={d.ym === sel} tabIndex={0} role="button" aria-label={`${monthName(d.ym)}: vinte ${short(d.won)}, perse ${short(d.lost)}, netto ${signed(d.net)}`}
            onClick={() => onSel(d.ym)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSel(d.ym)}>
            <rect x={i * slot} y="0" width={slot} height={H} className="hit" />
            {d.won > 0 && <path className="fill gain" d={bar(x, d.won)} />}
            {d.lost > 0 && <path className="fill loss" d={bar(x, -d.lost)} />}
            {(d.won > 0 || d.lost > 0) && <path className="netmark" d={`M${x - 4} ${y(d.net)}H${x + bw + 4}`} />}
            <text x={i * slot + slot / 2} y={H - 8} textAnchor="middle">{monthName(d.ym, false).slice(0, 3)}</text>
          </g>
        );
      })}
    </svg>
  );
}
