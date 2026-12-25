import { useMemo, useState } from 'react';
import type { Ctx } from '../App';
import { Andamento } from '../charts';
import { depositedIn, series, totals, type Punto } from '../lib/calc';
import { addDays, addMonths, dayLabel, dec, money, monthName, monthOf, nowLocal, pct, signed } from '../lib/format';
import { GoalRow, PotRow } from './Obiettivi';
import { Row, Segments, Signed, tone } from '../ui';

type R = 'mese' | '3m' | '1a' | 'tutto';

export function Riepilogo({ ctx, seeAll, seeGoals }: { ctx: Ctx; seeAll: () => void; seeGoals: () => void }) {
  const [range, setRange] = useState<R>('tutto');
  const [pick, setPick] = useState<Punto | null>(null);
  const today = nowLocal().slice(0, 10);
  const ym = monthOf(today);
  const from = range === 'mese' ? `${ym}-01` : range === '3m' ? addDays(today, -90) : range === '1a' ? `${addMonths(ym, -12)}${today.slice(7)}` : '0000';
  const { movs, conto, settings } = ctx;
  const t = useMemo(() => totals(movs, conto, from), [movs, conto, from]);
  const pts = useMemo(() => series(conto, from, '9999'), [conto, from]);
  const pocket = conto.balance + totals(movs, conto).withdrawn - totals(movs, conto).deposited - conto.initial;
  const month = depositedIn(movs, ym);
  const recent = [...movs].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 5);
  const shown = pick ? pick.cum : t.net;
  const label = pick ? `Fino al ${dayLabel(pick.day, true)}` : range === 'mese' ? `Risultato di ${monthName(ym, false)}` : range === '3m' ? 'Risultato degli ultimi 90 giorni' : range === '1a' ? 'Risultato degli ultimi 12 mesi' : 'Risultato da sempre';

  return (
    <>
      <section className="hero">
        <h1>{label}</h1>
        <p className={`big ${tone(shown)}`}>{signed(shown)}</p>
        <p className="under">{pick ? `${signed(pick.net)} quel giorno` : t.roi === null ? 'Nessuna giocata dettagliata nel periodo' : `ROI ${pct(t.roi, true)} su ${money(t.staked)} puntati`}</p>
      </section>
      {pts.length ? <Andamento key={range} pts={pts} onPick={setPick} /> : <p className="nodata">Nessun risultato in questo periodo. Il grafico parte dalla prima giocata chiusa o dal prossimo saldo inserito.</p>}
      <Segments label="Periodo" value={range} onChange={setRange} options={[['mese', 'Mese'], ['3m', '3 mesi'], ['1a', '1 anno'], ['tutto', 'Tutto']]} />

      <section className="quotes" aria-label="Conto oggi">
        <h2>Conto oggi</h2>
        <dl>
          <div><dt>Saldo</dt><dd>{money(conto.balance)}</dd></div>
          <div><dt>Giocate aperte{conto.openCount ? ` (${conto.openCount})` : ''}</dt><dd>{money(conto.openStakes)}</dd></div>
          <div className="wide"><dt>Bilancio di tasca<small>Prelevato più saldo, meno {conto.initial ? 'versato e saldo iniziale' : 'versato'}</small></dt><dd><Signed v={pocket} /></dd></div>
        </dl>
      </section>
      <section className="quotes" aria-label="Nel periodo">
        <h2>Nel periodo</h2>
        <dl>
          <div><dt>Vincite</dt><dd className="gain">{money(t.won)}</dd></div>
          <div><dt>Perdite</dt><dd className="loss">{money(t.lost)}</dd></div>
          <div><dt>Versato</dt><dd>{money(t.deposited)}</dd></div>
          <div><dt>Prelevato</dt><dd>{money(t.withdrawn)}</dd></div>
          <div><dt>Scommesse vinte</dt><dd>{pct(t.winRate)}</dd></div>
          <div><dt>Scommesse chiuse</dt><dd>{t.bets}</dd></div>
          <div><dt>Quota media</dt><dd>{dec(t.avgOdds)}</dd></div>
          <div><dt>Puntata media</dt><dd>{t.avgStake === null ? 'n.d.' : money(t.avgStake)}</dd></div>
        </dl>
      </section>

      {settings.limit !== null && <Limite used={month} limit={settings.limit} />}

      {(settings.pots.length > 0 || settings.goals.length > 0) && (
        <section>
          <div className="head"><h2>Salvadanai e obiettivi</h2><button className="link" onClick={seeGoals}>Vedi tutti</button></div>
          <div className="rows">
            {settings.pots.slice(0, 2).map((p) => <PotRow key={p.id} ctx={ctx} p={p} onClick={seeGoals} />)}
            {settings.goals.slice(0, 2).map((g) => <GoalRow key={g.id} ctx={ctx} g={g} onClick={seeGoals} />)}
          </div>
        </section>
      )}

      <section>
        <div className="head"><h2>Ultimi movimenti</h2><button className="link" onClick={seeAll}>Vedi tutti</button></div>
        <div className="rows">{recent.map((m) => <Row key={m.id} m={m} ctx={ctx} />)}</div>
      </section>
    </>
  );
}

export function Limite({ used, limit }: { used: number; limit: number }) {
  const r = limit ? used / limit : used ? 2 : 0;
  const state = r > 1 ? 'over' : r >= 0.8 ? 'near' : 'ok';
  return (
    <section className={`limit ${state}`}>
      <div className="head"><h2>Limite del mese</h2><span className="num">{money(used)} di {money(limit)}</span></div>
      <div className="track"><i style={{ width: `${Math.min(100, r * 100)}%` }} /></div>
      <p>{state === 'over' ? `Limite superato di ${money(used - limit)}. Fermati fino al mese prossimo.` : r === 1 ? 'Limite raggiunto: niente altri versamenti questo mese.' : state === 'near' ? `Attenzione, restano solo ${money(limit - used)}.` : `Puoi versare ancora ${money(limit - used)} questo mese.`}</p>
    </section>
  );
}
