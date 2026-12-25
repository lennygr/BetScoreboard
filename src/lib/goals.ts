import { cost, monthTotals, type Conto } from './calc';
import { addDays, monthOf } from './format';
import type { Movimento, Obiettivo, Salvadanaio } from './types';

/** Contenuto di un salvadanaio: prelievi assegnati più spostamenti fatti a mano. */
export const potBalance = (p: Salvadanaio, movs: Movimento[]) =>
  p.moves.reduce((s, m) => s + m.amount, 0) + movs.reduce((s, m) => (m.kind === 'prelievo' && m.pot === p.id ? s + m.amount : s), 0);

export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00Z`) - Date.parse(`${a}T12:00Z`)) / 86_400_000);

/** Quanto mettere da parte al mese per arrivare in tempo (null se non calcolabile). */
export function perMonth(p: Salvadanaio, balance: number, today: string): number | null {
  if (!p.target || !p.due || balance >= p.target || p.due <= today) return null;
  return Math.ceil((p.target - balance) / Math.max(1, daysBetween(today, p.due) / 30.44));
}

export interface Progresso {
  value: number;
  /** ok: in corso; near: tetto quasi raggiunto; over: tetto superato; done: traguardo raggiunto; late: scaduto */
  state: 'ok' | 'near' | 'over' | 'done' | 'late';
}
export const isCap = (g: Obiettivo) => g.type === 'perdita' || g.type === 'puntate';

export function progress(g: Obiettivo, movs: Movimento[], conto: Conto, today: string): Progresso {
  if (isCap(g)) {
    const ym = monthOf(today);
    const value = g.type === 'perdita'
      ? Math.max(0, -monthTotals(movs, conto, ym).net)
      : movs.reduce((s, m) => (m.kind === 'giocata' && m.status !== 'annullata' && monthOf(m.date) === ym ? s + cost(m) : s), 0);
    return { value, state: value > g.target ? 'over' : value >= g.target * 0.8 && value > 0 ? 'near' : 'ok' };
  }
  let value: number;
  if (g.type === 'preleva') value = movs.reduce((s, m) => (m.kind === 'prelievo' && m.date.slice(0, 10) >= g.start && (!g.due || m.date.slice(0, 10) <= g.due) ? s + m.amount : s), 0);
  else {
    // pausa: giorni interi trascorsi senza giocate, si riparte dal giorno dopo l'ultima
    const last = movs.reduce((d, m) => (m.kind === 'giocata' && m.date.slice(0, 10) > d ? m.date.slice(0, 10) : d), '');
    const from = last && last >= g.start ? addDays(last, 1) : g.start;
    value = Math.max(0, daysBetween(from, today));
  }
  return { value, state: value >= g.target ? 'done' : g.due && today > g.due ? 'late' : 'ok' };
}
