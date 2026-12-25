import { addDays, monthOf } from './format';
import type { Giocata, Movimento } from './types';

/** Un risultato economico: giocata chiusa, oppure differenza emersa da un saldo rilevato. */
export interface Risultato {
  date: string;
  net: number;
  source: 'giocata' | 'saldo';
  id: string;
}
export interface Conto {
  balance: number;
  openStakes: number;
  openCount: number;
  initial: number;
  results: Risultato[];
  /** Differenza prodotta da ciascun saldo rilevato (0 se combacia) */
  diffs: Record<string, number>;
}

export const cost = (g: Giocata) => (g.bonus ? 0 : g.stake);
export const net = (g: Giocata) => (g.status === 'aperta' ? 0 : g.ret - cost(g));

interface Ev {
  date: string;
  seq: number;
  order: number;
  run: () => void;
}

/**
 * Ricostruisce il conto in ordine cronologico.
 * Un saldo rilevato riallinea il conto: ciò che non torna è un risultato di gioco non dettagliato.
 * Se è il primissimo movimento vale come saldo iniziale e non è né vincita né perdita.
 */
export function buildConto(movs: Movimento[]): Conto {
  const c: Conto = { balance: 0, openStakes: 0, openCount: 0, initial: 0, results: [], diffs: {} };
  const evs: Ev[] = [];
  let started = false;
  for (const m of movs) {
    const add = (date: string, order: number, run: () => void, seq = m.seq ?? 0) => evs.push({ date, seq, order, run });
    if (m.kind === 'versamento') add(m.date, 0, () => { c.balance += m.amount; });
    else if (m.kind === 'prelievo') add(m.date, 3, () => { c.balance -= m.amount; });
    else if (m.kind === 'giocata') {
      add(m.date, 1, () => { c.balance -= cost(m); });
      if (m.status === 'aperta') {
        c.openStakes += cost(m);
        c.openCount += 1;
      } else {
        const when = m.settled && m.settled > m.date ? m.settled : m.date;
        add(when, 2, () => {
          c.balance += m.ret;
          c.results.push({ date: when, net: net(m), source: 'giocata', id: m.id });
        }, m.closedSeq ?? m.seq);
      }
    } else
      add(m.date, 4, () => {
        const diff = m.amount - c.balance;
        c.balance = m.amount;
        if (!started) {
          c.initial = m.amount;
          c.diffs[m.id] = 0;
          return;
        }
        c.diffs[m.id] = diff;
        if (diff) c.results.push({ date: m.date, net: diff, source: 'saldo', id: m.id });
      });
  }
  evs.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.seq - b.seq || a.order - b.order));
  for (const e of evs) {
    e.run();
    started = true;
  }
  return c;
}

export interface Totali {
  net: number;
  won: number;
  lost: number;
  deposited: number;
  withdrawn: number;
  bets: number;
  betsWon: number;
  betsLost: number;
  staked: number;
  winRate: number | null;
  roi: number | null;
  avgStake: number | null;
  avgOdds: number | null;
  best: { day: string; net: number } | null;
  worst: { day: string; net: number } | null;
}

const inRange = (d: string, from: string, to: string) => d.slice(0, 10) >= from && d.slice(0, 10) <= to;

export const byDay = (results: Risultato[]) => {
  const m = new Map<string, number>();
  for (const r of results) m.set(r.date.slice(0, 10), (m.get(r.date.slice(0, 10)) ?? 0) + r.net);
  return m;
};

/** Totali di un periodo (estremi compresi). Le giocate contano nel giorno in cui si chiudono. */
export function totals(movs: Movimento[], conto: Conto, from = '0000', to = '9999'): Totali {
  const res = conto.results.filter((r) => inRange(r.date, from, to));
  const closed = new Set(res.filter((r) => r.source === 'giocata').map((r) => r.id));
  const t: Totali = {
    net: 0, won: 0, lost: 0, deposited: 0, withdrawn: 0, bets: 0, betsWon: 0, betsLost: 0, staked: 0,
    winRate: null, roi: null, avgStake: null, avgOdds: null, best: null, worst: null,
  };
  for (const r of res) {
    t.net += r.net;
    if (r.net > 0) t.won += r.net;
    else t.lost -= r.net;
  }
  let betNet = 0, stakeSum = 0, oddsSum = 0, oddsN = 0;
  for (const m of movs) {
    if (m.kind === 'versamento' && inRange(m.date, from, to)) t.deposited += m.amount;
    else if (m.kind === 'prelievo' && inRange(m.date, from, to)) t.withdrawn += m.amount;
    else if (m.kind === 'giocata' && closed.has(m.id) && m.status !== 'annullata') {
      const n = net(m);
      t.bets += 1;
      stakeSum += m.stake;
      t.staked += cost(m);
      betNet += n;
      if (n > 0) t.betsWon += 1;
      else if (n < 0 || m.status === 'persa') t.betsLost += 1;
      if (m.odds) { oddsSum += m.odds; oddsN += 1; }
    }
  }
  if (t.betsWon + t.betsLost) t.winRate = t.betsWon / (t.betsWon + t.betsLost);
  if (t.staked) t.roi = betNet / t.staked;
  if (t.bets) t.avgStake = Math.round(stakeSum / t.bets);
  if (oddsN) t.avgOdds = oddsSum / oddsN;
  for (const [day, n] of byDay(res)) {
    if (n > 0 && (!t.best || n > t.best.net)) t.best = { day, net: n };
    if (n < 0 && (!t.worst || n < t.worst.net)) t.worst = { day, net: n };
  }
  return t;
}

export const monthTotals = (movs: Movimento[], conto: Conto, ym: string) => totals(movs, conto, `${ym}-01`, `${ym}-31`);

export interface Punto {
  day: string;
  net: number;
  cum: number;
}
/** Andamento cumulato: parte da zero il giorno prima del primo risultato. */
export function series(conto: Conto, from: string, to: string): Punto[] {
  const days = [...byDay(conto.results.filter((r) => inRange(r.date, from, to)))].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  if (!days.length) return [];
  let cum = 0;
  const start = from > '0001' ? addDays(from, -1) : addDays(days[0]![0], -1);
  const out: Punto[] = [{ day: start, net: 0, cum: 0 }];
  for (const [day, n] of days) out.push({ day, net: n, cum: (cum += n) });
  return out;
}

export function monthsWithData(movs: Movimento[], conto: Conto): string[] {
  const s = new Set<string>();
  for (const m of movs) s.add(monthOf(m.date));
  for (const r of conto.results) s.add(monthOf(r.date));
  return [...s].sort();
}
export const depositedIn = (movs: Movimento[], ym: string, exceptId?: string) =>
  movs.reduce((s, m) => (m.kind === 'versamento' && monthOf(m.date) === ym && m.id !== exceptId ? s + m.amount : s), 0);
