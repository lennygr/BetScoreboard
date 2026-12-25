import { useMemo, useState } from 'react';
import type { Ctx } from '../App';
import { cap, dayLabel, dec, money, monthName, monthOf, nowLocal } from '../lib/format';
import { betReturn } from '../lib/parse';
import type { Giocata } from '../lib/types';
import { Row, Segments } from '../ui';

type F = 'tutti' | 'giocata' | 'cassa';
export function Movimenti({ ctx }: { ctx: Ctx }) {
  const [f, setF] = useState<F>('tutti');
  const [n, setN] = useState(80);
  const open = ctx.movs.filter((m): m is Giocata => m.kind === 'giocata' && m.status === 'aperta').sort((a, b) => (a.date < b.date ? 1 : -1));
  const list = useMemo(
    () => ctx.movs.filter((m) => !(m.kind === 'giocata' && m.status === 'aperta') && (f === 'tutti' || (f === 'giocata') === (m.kind === 'giocata'))).sort((a, b) => (a.date < b.date ? 1 : -1)),
    [ctx.movs, f],
  );
  const groups = new Map<string, typeof list>();
  for (const m of list.slice(0, n)) groups.set(monthOf(m.date), [...(groups.get(monthOf(m.date)) ?? []), m]);

  const close = (g: Giocata, status: 'vinta' | 'persa') => {
    if (status === 'vinta' && !g.odds) return ctx.edit({ ...g, status: 'vinta' });
    const ret = status === 'vinta' ? betReturn(g.stake, g.odds, g.bonus) : 0;
    void ctx.save([{ ...g, status, ret, settled: nowLocal(), closedSeq: Date.now() }]).then(() => ctx.toast(status === 'vinta' ? `Vinta: incassati ${money(ret)}` : 'Segnata come persa'));
  };

  return (
    <>
      <h1 className="title">Movimenti</h1>
      {f !== 'cassa' && open.length > 0 && (
        <section>
          <h2>Giocate aperte</h2>
          <div className="rows">
            {open.map((g) => (
              <div className="open" key={g.id}>
                <button className="grow" onClick={() => ctx.edit(g)}><b>{g.note || 'Giocata'}</b><small>{dayLabel(g.date)}, {money(g.stake)}{g.odds ? ` a ${dec(g.odds)}` : ''}</small></button>
                <button className="pill" onClick={() => close(g, 'persa')}>Persa</button>
                <button className="pill win" onClick={() => close(g, 'vinta')}>Vinta</button>
              </div>
            ))}
          </div>
        </section>
      )}
      <Segments label="Filtro" value={f} onChange={setF} options={[['tutti', 'Tutti'], ['giocata', 'Giocate'], ['cassa', 'Cassa e saldi']]} />
      {[...groups].map(([ym, ms]) => (
        <section key={ym}>
          <div className="head"><h2>{cap(monthName(ym))}</h2><button className="link" onClick={() => ctx.openMonth(ym)}>Vedi il mese</button></div>
          <div className="rows">{ms.map((m) => <Row key={m.id} m={m} ctx={ctx} />)}</div>
        </section>
      ))}
      {list.length === 0 && <p className="nodata">Nessun movimento di questo tipo.</p>}
      {list.length > n && <button className="ghost" onClick={() => setN(n + 100)}>Mostra altri</button>}
    </>
  );
}
