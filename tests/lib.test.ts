import { describe, expect, it } from 'vitest';
import { buildConto, depositedIn, monthTotals, series, totals } from '../src/lib/calc';
import { money, parseMoney, signed } from '../src/lib/format';
import { fromBackup, toBackup, toCsv, toPdf } from '../src/lib/export';
import { amounts, parseDate, parseScreenshot, parseShortcutFile } from '../src/lib/parse';
import { sample } from '../src/lib/sample';
import { DEFAULT_SETTINGS, type Movimento } from '../src/lib/types';

const dep = (id: string, date: string, amount: number): Movimento => ({ id, kind: 'versamento', date, amount });
const movs: Movimento[] = [
  dep('a', '2026-10-01T10:00', 10000),
  { id: 'b', kind: 'giocata', date: '2026-10-02T10:00', stake: 1000, odds: 2.5, status: 'vinta', ret: 2500, settled: '2026-10-02T22:00' },
  { id: 'c', kind: 'giocata', date: '2026-10-30T10:00', stake: 2000, odds: 1.8, status: 'persa', ret: 0, settled: '2026-11-01T22:00' },
  { id: 'd', kind: 'giocata', date: '2026-11-03T10:00', stake: 500, odds: 3, status: 'vinta', ret: 1000, bonus: true },
  { id: 'e', kind: 'giocata', date: '2026-11-04T10:00', stake: 700, status: 'annullata', ret: 700 },
  { id: 'f', kind: 'giocata', date: '2026-11-05T10:00', stake: 1500, odds: 2, status: 'aperta', ret: 0 },
  { id: 'g', kind: 'prelievo', date: '2026-11-06T10:00', amount: 3000 },
];

describe('conto', () => {
  it('calcola saldo, risultati e statistiche', () => {
    const c = buildConto(movs);
    expect(c.balance).toBe(10000 + 1500 - 2000 + 1000 - 1500 - 3000);
    expect(c.openStakes).toBe(1500);
    const t = totals(movs, c);
    expect([t.net, t.won, t.lost, t.deposited, t.withdrawn]).toEqual([500, 2500, 2000, 10000, 3000]);
    expect(t.bets).toBe(3);
    expect(t.winRate).toBeCloseTo(2 / 3);
    expect(t.roi).toBeCloseTo(500 / 3000);
    expect(t.avgOdds).toBeCloseTo((2.5 + 1.8 + 3) / 3);
  });
  it('attribuisce le giocate al mese di chiusura', () => {
    const c = buildConto(movs);
    expect(monthTotals(movs, c, '2026-10').net).toBe(1500);
    expect(monthTotals(movs, c, '2026-11').net).toBe(-1000);
  });
  it('un saldo rilevato riallinea il conto e crea un risultato non dettagliato', () => {
    const m: Movimento[] = [dep('a', '2026-10-01T10:00', 10000), { id: 's', kind: 'saldo', date: '2026-10-05T10:00', amount: 7000 }];
    const c = buildConto(m);
    expect([c.balance, c.diffs.s, totals(m, c).net]).toEqual([7000, -3000, -3000]);
  });
  it('il primo saldo è un saldo iniziale, non una vincita', () => {
    const m: Movimento[] = [{ id: 's', kind: 'saldo', date: '2026-10-05T10:00', amount: 7000 }];
    const c = buildConto(m);
    expect([c.initial, totals(m, c).net]).toEqual([7000, 0]);
  });
  it('nello stesso minuto vale l’ordine di inserimento', () => {
    const at = '2026-10-05T10:00';
    const m: Movimento[] = [
      { id: 'g', kind: 'giocata', date: at, stake: 1000, odds: 2, status: 'vinta', ret: 2000, settled: at, seq: 2, closedSeq: 3 },
      { id: 's', kind: 'saldo', date: at, amount: 10000, seq: 1 },
    ];
    const c = buildConto(m);
    expect([c.initial, c.balance, totals(m, c).net]).toEqual([10000, 11000, 1000]);
  });
  it('i conti quadrano sempre: netto = prelevato + saldo + aperte − versato − iniziale', () => {
    for (const m of [movs, sample(new Date(2026, 11, 25)), [...movs, { id: 'z', kind: 'saldo', date: '2026-11-20T10:00', amount: 4321 } as Movimento]]) {
      const c = buildConto(m);
      const t = totals(m, c);
      expect(t.net).toBe(t.withdrawn + c.balance + c.openStakes - t.deposited - c.initial);
      expect(t.net).toBe(t.won - t.lost);
      expect(series(c, '0000', '9999').at(-1)!.cum).toBe(t.net);
    }
  });
  it('somma i versamenti del mese per il limite', () => expect(depositedIn(movs, '2026-10')).toBe(10000));
});

describe('importi e date', () => {
  it.each([['1.234,56', 123456], ['1,234.56', 123456], ['50', 5000], ['50,5', 5050], ['€ 12.30', 1230], ['1.000', 100000], ['abc', null], ['', null]])('%s', (s, v) => expect(parseMoney(s)).toBe(v));
  it('formatta', () => {
    expect(money(123456)).toBe('1.234,56 €');
    expect(signed(-50)).toBe('−0,50 €');
  });
  it.each([['25/12/2026 18:30', '2026-12-25T18:30'], ['2026-12-25T18:30:11+01:00', '2026-12-25T18:30'], ['25 dic 2026 alle 9:05', '2026-12-25T09:05'], ['25/12/26', '2026-12-25T12:00'], ['ciao', null]])('%s', (s, v) => expect(parseDate(s)).toBe(v));
  it('trova gli importi', () => expect(amounts('€10,00 e 1.250,00 € ma non 2,50')).toEqual([1000, 125000]));
});

describe('file di Comandi Rapidi', () => {
  const file = `2026-12-20T18:30:00+01:00 | versamento | 50
2026-12-21T18:30:00+01:00 | giocata | 10 | 2,50 | Inter
2026-12-22T09:00:00+01:00 | notifica | Pagamento
Hai pagato 20,00 € presso BET365
2026-12-22T09:03:00+01:00 | notifica | Wallet bet365 €20,00
2026-12-23T09:00:00+01:00 | notifica | Accredito ricevuto di 80,00 € da Hillside (New Media Malta)
2026-12-23T10:00:00+01:00 | notifica | Hai pagato 4,50 € presso Bar Sport`;
  it('riconosce le voci, unisce le notifiche su più righe, segnala i doppioni', () => {
    const r = parseShortcutFile(file, [], []);
    expect(r.items.map((i) => [i.mov.kind, 'amount' in i.mov ? i.mov.amount : i.mov.stake, i.duplicate])).toEqual([
      ['versamento', 5000, false], ['giocata', 1000, false], ['versamento', 2000, false], ['versamento', 2000, true], ['prelievo', 8000, false],
    ]);
    expect(r.ignored).toBe(1);
  });
  it('non ripropone le voci già importate', () => {
    const r = parseShortcutFile(file, [], []);
    const again = parseShortcutFile(file, [], r.items.map((i) => i.key!));
    expect(again.items).toHaveLength(0);
    expect(again.already).toBe(5);
  });
});

describe('screenshot', () => {
  it('legge la cassa con data sopra o sotto', () => {
    const a = parseScreenshot('20/12/2026 18:30\nVersamento €50,00\n22/12/2026 10:00\nPrelievo €80,00', []);
    expect(a.map((x) => [x.mov.kind, x.mov.date])).toEqual([['versamento', '2026-12-20T18:30'], ['prelievo', '2026-12-22T10:00']]);
    const b = parseScreenshot('Versamento €50,00\n20/12/2026 18:30\nPrelievo €80,00\n22/12/2026 10:00', []);
    expect(b.map((x) => x.mov.date)).toEqual(['2026-12-20T18:30', '2026-12-22T10:00']);
  });
  it('legge le scommesse', () => {
    const r = parseScreenshot('€10,00 Singola Vinta\nInter 2,50\nInter v Torino\n20/12/2026 20:45\nPuntata Ritorno\n€10,00 €25,00\n€5,00 Doppia Persa\nMilan + Roma 3,40\n21/12/2026 15:00\nPuntata €5,00 Ritorno €0,00', []);
    expect(r).toHaveLength(2);
    expect(r[0]!.mov).toMatchObject({ kind: 'giocata', stake: 1000, odds: 2.5, status: 'vinta', ret: 2500, note: 'Inter', date: '2026-12-20T20:45' });
    expect(r[1]!.mov).toMatchObject({ stake: 500, odds: 3.4, status: 'persa', ret: 0 });
  });
});

describe('esportazioni', () => {
  it('CSV', async () => {
    const t = await toCsv([...movs, { ...dep('x', '2026-11-07T10:00', 100), note: '=1;"a"' }]).text();
    expect(t.split('\r\n')).toHaveLength(9);
    expect(t).toContain('"\'=1;""a"""');
  });
  it('backup andata e ritorno, rifiuta file estranei', async () => {
    const b = fromBackup(await toBackup(movs, DEFAULT_SETTINGS).text());
    expect(b.movs).toEqual(movs);
    expect(() => fromBackup('{"app":"scoreboard","movs":[{"id":"1"}]}')).toThrow();
  });
  it('PDF', async () => expect((await toPdf(sample()).text()).startsWith('%PDF')).toBe(true));
});
