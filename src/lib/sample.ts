import { addDays, isoDay } from './format';
import { betReturn } from './parse';
import type { Movimento, Settings } from './types';

/** Dati inventati per provare l'app. Generatore con seme fisso: sempre lo stesso andamento. */
export function sample(today = new Date(), seed = 39595): Movimento[] {
  let s = seed;
  const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647);
  const out: Movimento[] = [];
  const start = addDays(isoDay(today), -230);
  const teams = ['Inter - Torino', 'Napoli - Lazio', 'Milan - Roma', 'Juventus - Bologna', 'Atalanta - Genoa', 'Fiorentina - Como', 'Sinner - Zverev', 'Olimpia - Virtus'];
  let n = 0;
  const id = () => `esempio-${n++}`;
  for (let d = 0; d <= 230; d++) {
    const day = addDays(start, d);
    if (d % 33 === 0) out.push({ id: id(), kind: 'versamento', date: `${day}T18:05`, amount: d % 66 ? 5000 : 10000 });
    if (d === 104 || d === 190) out.push({ id: id(), kind: 'prelievo', date: `${day}T10:20`, amount: d === 104 ? 8000 : 6000, pot: 'esempio-viaggio' });
    if (rnd() < 0.42 && d > 0) {
      const odds = Math.round((1.4 + rnd() * rnd() * 4.5) * 100) / 100;
      const stake = [300, 500, 500, 1000, 1000, 1500][Math.floor(rnd() * 6)]!;
      const open = d >= 229;
      const win = rnd() < 0.93 / odds;
      out.push({ id: id(), kind: 'giocata', date: `${day}T19:30`, stake, odds, status: open ? 'aperta' : win ? 'vinta' : 'persa', ret: !open && win ? betReturn(stake, odds) : 0, settled: open ? undefined : `${day}T22:45`, note: teams[Math.floor(rnd() * teams.length)] });
    }
  }
  const last = isoDay(today);
  out.push({ id: id(), kind: 'giocata', date: `${last}T00:01`, stake: 1000, odds: 2.1, status: 'aperta', ret: 0, note: 'Inter - Napoli' });
  return out;
}

export function sampleGoals(today = new Date()): Pick<Settings, 'pots' | 'goals'> {
  const day = isoDay(today);
  return {
    pots: [
      { id: 'esempio-viaggio', name: 'Viaggio', target: 40000, due: addDays(day, 180), moves: [{ id: 'esempio-m1', date: `${addDays(day, -20)}T09:00`, amount: 2500 }] },
      { id: 'esempio-imprevisti', name: 'Imprevisti', target: null, due: null, moves: [{ id: 'esempio-m2', date: `${addDays(day, -8)}T09:00`, amount: 3000 }] },
    ],
    goals: [
      { id: 'esempio-g1', type: 'perdita', target: 5000, start: addDays(day, -60), due: null },
      { id: 'esempio-g2', type: 'puntate', target: 8000, start: addDays(day, -60), due: null },
      { id: 'esempio-g3', type: 'pausa', target: 7, start: addDays(day, -10), due: null },
    ],
  };
}
