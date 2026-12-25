import { useMemo, useState } from 'react';
import type { Ctx } from '../App';
import { Mesi } from '../charts';
import { byDay, monthTotals, monthsWithData, totals, type Totali } from '../lib/calc';
import { addMonths, cap, dayLabel, money, monthName, monthOf, nowLocal, pct, short, signed } from '../lib/format';
import { Icon, Row, Segments, Signed, tone } from '../ui';

type V = 'mesi' | 'calendario' | 'confronto';
export function Analisi({ ctx }: { ctx: Ctx }) {
  const [v, setV] = useState<V>('mesi');
  return (
    <>
      <h1 className="title">Analisi</h1>
      <Segments label="Vista" value={v} onChange={setV} options={[['mesi', 'Mesi'], ['calendario', 'Calendario'], ['confronto', 'Confronto']]} />
      {v === 'mesi' ? <MesiView ctx={ctx} /> : v === 'calendario' ? <Calendario ctx={ctx} /> : <Confronto ctx={ctx} />}
    </>
  );
}

function Stepper({ label, prev, next }: { label: string; prev: () => void; next: (() => void) | null }) {
  return (
    <div className="stepper">
      <button className="iconbtn" aria-label="Precedente" onClick={prev}><Icon name="prev" /></button>
      <h2>{label}</h2>
      <button className="iconbtn" aria-label="Successivo" disabled={!next} onClick={() => next?.()}><Icon name="next" /></button>
    </div>
  );
}

function MesiView({ ctx }: { ctx: Ctx }) {
  const now = monthOf(nowLocal());
  const [end, setEnd] = useState(now);
  const [sel, setSel] = useState(now);
  const data = useMemo(
    () => Array.from({ length: 6 }, (_, i) => { const ym = addMonths(end, i - 5); return { ym, ...monthTotals(ctx.movs, ctx.conto, ym) }; }),
    [ctx.movs, ctx.conto, end],
  );
  const s = data.find((d) => d.ym === sel) ?? data[5]!;
  const go = (n: number) => { const e = addMonths(end, n); setEnd(e); setSel(e); };
  return (
    <>
      <Stepper label={`${cap(monthName(data[0]!.ym, false)).slice(0, 3)} ${data[0]!.ym.slice(0, 4)} – ${monthName(end, false).slice(0, 3)} ${end.slice(0, 4)}`} prev={() => go(-6)} next={end < now ? () => go(6) : null} />
      <Mesi data={data} sel={s.ym} onSel={setSel} />
      <p className="legend"><i className="gain" />Vincite<i className="loss" />Perdite<i className="net" />Netto</p>
      <section className="quotes">
        <div className="head"><h2>{cap(monthName(s.ym))}</h2><button className="link" onClick={() => ctx.openMonth(s.ym)}>Riepilogo del mese</button></div>
        <dl>
          <div><dt>Vincite</dt><dd className="gain">{money(s.won)}</dd></div>
          <div><dt>Perdite</dt><dd className="loss">{money(s.lost)}</dd></div>
          <div className="wide"><dt>Netto</dt><dd><Signed v={s.net} /></dd></div>
        </dl>
      </section>
    </>
  );
}

function Calendario({ ctx }: { ctx: Ctx }) {
  const today = nowLocal().slice(0, 10);
  const [ym, setYm] = useState(monthOf(today));
  const [day, setDay] = useState<string | null>(null);
  const days = useMemo(() => byDay(ctx.conto.results), [ctx.conto]);
  const [y, m] = ym.split('-').map(Number) as [number, number];
  const len = new Date(y, m, 0).getDate(), lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const cells = Array.from({ length: len }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`);
  const max = Math.max(1, ...cells.map((d) => Math.abs(days.get(d) ?? 0)));
  const t = monthTotals(ctx.movs, ctx.conto, ym);
  const dayMovs = day ? ctx.movs.filter((x) => (x.kind === 'giocata' && x.status !== 'aperta' ? (x.settled && x.settled > x.date ? x.settled : x.date) : x.date).slice(0, 10) === day) : [];
  const go = (n: number) => { setYm(addMonths(ym, n)); setDay(null); };
  return (
    <>
      <Stepper label={cap(monthName(ym))} prev={() => go(-1)} next={ym < monthOf(today) ? () => go(1) : null} />
      <div className="cal" role="group" aria-label={cap(monthName(ym))}>
        {['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom'].map((d) => <span key={d}>{d}</span>)}
        {cells.map((d, i) => {
          const n = days.get(d);
          return (
            <button key={d} style={{ gridColumnStart: i === 0 ? lead + 1 : undefined, ['--a' as string]: n ? 0.18 + 0.62 * Math.sqrt(Math.abs(n) / max) : 0 }}
              className={n === undefined ? '' : tone(n) || 'even'} data-today={d === today} aria-pressed={d === day} aria-label={`${dayLabel(d)}: ${n === undefined ? 'nessun risultato' : signed(n)}`} onClick={() => setDay(d === day ? null : d)}>
              <span>{i + 1}</span>{n !== undefined && <b>{short(n)}</b>}
            </button>
          );
        })}
      </div>
      <section className="quotes"><dl>
        <div><dt>Netto del mese</dt><dd><Signed v={t.net} /></dd></div>
        <div><dt>Scommesse vinte</dt><dd>{pct(t.winRate)}</dd></div>
        <div><dt>Giorno migliore</dt><dd>{t.best ? <><Signed v={t.best.net} /><small>{dayLabel(t.best.day)}</small></> : 'n.d.'}</dd></div>
        <div><dt>Giorno peggiore</dt><dd>{t.worst ? <><Signed v={t.worst.net} /><small>{dayLabel(t.worst.day)}</small></> : 'n.d.'}</dd></div>
      </dl></section>
      {day && <section><h2>{dayLabel(day, true)}</h2><div className="rows">{dayMovs.map((x) => <Row key={x.id} m={x} ctx={ctx} />)}{!dayMovs.length && <p className="nodata">Nessun movimento.</p>}</div></section>}
    </>
  );
}

const ROWS: Array<[string, (t: Totali) => number | null, (n: number) => string, boolean]> = [
  ['Risultato netto', (t) => t.net, signed, true],
  ['Vincite', (t) => t.won, money, true],
  ['Perdite', (t) => t.lost, money, true],
  ['Versato', (t) => t.deposited, money, true],
  ['Prelevato', (t) => t.withdrawn, money, true],
  ['Scommesse chiuse', (t) => t.bets, String, false],
  ['Scommesse vinte', (t) => t.winRate, (n) => pct(n), false],
  ['ROI', (t) => t.roi, (n) => pct(n, true), false],
  ['Puntata media', (t) => t.avgStake, money, true],
];

function Confronto({ ctx }: { ctx: Ctx }) {
  const now = monthOf(nowLocal());
  const months = useMemo(() => [...new Set([...monthsWithData(ctx.movs, ctx.conto), now, addMonths(now, -1)])].sort().reverse(), [ctx.movs, ctx.conto, now]);
  const years = [...new Set(months.map((m) => m.slice(0, 4)))];
  const [a, setA] = useState(now);
  const [b, setB] = useState(addMonths(now, -1));
  const tot = (p: string) => (p.length === 4 ? totals(ctx.movs, ctx.conto, `${p}-01-01`, `${p}-12-31`) : monthTotals(ctx.movs, ctx.conto, p));
  const ta = tot(a), tb = tot(b);
  const name = (p: string) => (p.length === 4 ? `Anno ${p}` : `${cap(monthName(p, false).slice(0, 3))} ${p.slice(0, 4)}`);
  const pick = (v: string, set: (s: string) => void, label: string) => (
    <select aria-label={label} value={v} onChange={(e) => set(e.target.value)}>
      <optgroup label="Mesi">{months.map((m) => <option key={m} value={m}>{name(m)}</option>)}</optgroup>
      <optgroup label="Anni">{years.map((y) => <option key={y} value={y}>{name(y)}</option>)}</optgroup>
    </select>
  );
  const diff = (r: (typeof ROWS)[number]) => {
    const x = r[1](ta), y = r[1](tb);
    if (x === null || y === null) return 'n.d.';
    const d = x - y;
    if (r[3]) return signed(d);
    return r[0] === 'Scommesse chiuse' ? `${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d)}` : `${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d * 100).toFixed(1).replace('.', ',')} pt`;
  };
  return (
    <div className="tablewrap"><table>
      <thead><tr><th><span className="sr">Voce</span></th><th>{pick(a, setA, 'Primo periodo')}</th><th>{pick(b, setB, 'Secondo periodo')}</th></tr></thead>
      <tbody>{ROWS.map((r) => {
        const x = r[1](ta), y = r[1](tb);
        return <tr key={r[0]}><th scope="row">{r[0]}<small>{diff(r)}</small></th><td>{x === null ? 'n.d.' : r[2](x)}</td><td>{y === null ? 'n.d.' : r[2](y)}</td></tr>;
      })}</tbody>
    </table>
    <p className="hint">Sotto ogni voce c’è la differenza tra il primo e il secondo periodo.{a === now || b === now ? ` ${cap(monthName(now, false))} è conteggiato fino a oggi.` : ''}</p></div>
  );
}
