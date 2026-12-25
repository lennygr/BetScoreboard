import { describe, expect, it } from 'vitest';
import { buildConto } from '../src/lib/calc';
import { fromBackup, toBackup } from '../src/lib/export';
import { perMonth, potBalance, progress } from '../src/lib/goals';
import { DEFAULT_SETTINGS, type Movimento, type Obiettivo, type Salvadanaio } from '../src/lib/types';

const movs: Movimento[] = [
  { id: 'v', kind: 'versamento', date: '2026-11-20T10:00', amount: 20000 },
  { id: 'a', kind: 'giocata', date: '2026-12-02T10:00', stake: 3000, odds: 2, status: 'persa', ret: 0 },
  { id: 'b', kind: 'giocata', date: '2026-12-10T10:00', stake: 1000, odds: 2, status: 'aperta', ret: 0 },
  { id: 'c', kind: 'giocata', date: '2026-12-10T11:00', stake: 900, status: 'persa', ret: 0, bonus: true },
  { id: 'p', kind: 'prelievo', date: '2026-12-12T10:00', amount: 5000, pot: 'x' },
  { id: 'q', kind: 'prelievo', date: '2026-12-13T10:00', amount: 2000 },
];
const pot: Salvadanaio = { id: 'x', name: 'Viaggio', target: 10000, due: '2027-02-25', moves: [{ id: '1', date: '2026-12-14T10:00', amount: 1500 }, { id: '2', date: '2026-12-15T10:00', amount: -500 }] };
const goal = (type: Obiettivo['type'], target: number, start = '2026-12-01', due: string | null = null): Obiettivo => ({ id: 'g', type, target, start, due });
const run = (g: Obiettivo, today = '2026-12-15') => progress(g, movs, buildConto(movs), today);

describe('salvadanai', () => {
  it('somma prelievi assegnati e spostamenti a mano', () => expect(potBalance(pot, movs)).toBe(6000));
  it('calcola quanto serve al mese', () => {
    expect(perMonth(pot, 6000, '2026-12-25')).toBe(Math.ceil(4000 / (62 / 30.44)));
    expect(perMonth(pot, 10000, '2026-12-25')).toBeNull();
  });
  it('non tocca il saldo bet365', () => expect(buildConto(movs).balance).toBe(20000 - 3000 - 1000 - 7000));
});
describe('obiettivi', () => {
  it('tetti mensili', () => {
    expect(run(goal('perdita', 5000))).toEqual({ value: 3000, state: 'ok' });
    expect(run(goal('puntate', 5000))).toEqual({ value: 4000, state: 'near' });
    expect(run(goal('puntate', 3900))).toEqual({ value: 4000, state: 'over' });
    expect(run(goal('puntate', 3900), '2027-01-02')).toEqual({ value: 0, state: 'ok' });
  });
  it('prelievi dalla data di partenza', () => {
    expect(run(goal('preleva', 7000))).toEqual({ value: 7000, state: 'done' });
    expect(run(goal('preleva', 7000, '2026-12-13'))).toEqual({ value: 2000, state: 'ok' });
    expect(run(goal('preleva', 7000, '2026-12-01', '2026-12-12')).state).toBe('late');
  });
  it('pausa: riparte dopo ogni giocata', () => {
    expect(run(goal('pausa', 4))).toEqual({ value: 4, state: 'done' });
    expect(run(goal('pausa', 7, '2026-12-14')).value).toBe(1);
  });
});
it('backup: conserva i salvadanai e accetta quelli vecchi', async () => {
  const s = { ...DEFAULT_SETTINGS, pots: [pot], goals: [goal('pausa', 7)] };
  expect(fromBackup(await toBackup(movs, s).text()).settings).toEqual(s);
  const { pots: _p, goals: _g, ...old } = DEFAULT_SETTINGS;
  expect(fromBackup(await toBackup(movs, old as never).text()).settings.pots).toEqual([]);
});
