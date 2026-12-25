import { buildConto, monthTotals, monthsWithData, net, totals, type Totali } from './calc';
import { cap, dayLabel, dec, money, monthName, monthOf, nowLocal, pct, signed } from './format';
import { DEFAULT_SETTINGS, ESITO_LABEL, KIND_LABEL, type Movimento, type Settings } from './types';

const n2 = (c: number) => (c / 100).toFixed(2).replace('.', ',');
const cell = (s: string) => {
  const t = /^[=+@\t]/.test(s) ? `'${s}` : s;
  return /[";\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
const sorted = (m: Movimento[]) => [...m].sort((a, b) => (a.date < b.date ? -1 : 1));

export function toCsv(movs: Movimento[]): File {
  const { diffs } = buildConto(movs);
  const rows = [['Data', 'Ora', 'Tipo', 'Importo', 'Quota', 'Esito', 'Incasso', 'Risultato', 'Bonus', 'Nota']];
  for (const m of sorted(movs)) {
    const d = [m.date.slice(8, 10), m.date.slice(5, 7), m.date.slice(0, 4)].join('/');
    const g = m.kind === 'giocata' ? m : null;
    rows.push([
      d, m.date.slice(11, 16), KIND_LABEL[m.kind], n2(g ? g.stake : (m as { amount: number }).amount), g?.odds ? String(g.odds).replace('.', ',') : '',
      g ? ESITO_LABEL[g.status] : '', g && g.status !== 'aperta' ? n2(g.ret) : '',
      g ? (g.status === 'aperta' ? '' : n2(net(g))) : m.kind === 'saldo' ? n2(diffs[m.id] ?? 0) : '', g?.bonus ? 'sì' : '', m.note ?? '',
    ]);
  }
  return new File(['\uFEFF' + rows.map((r) => r.map(cell).join(';')).join('\r\n')], 'scoreboard-movimenti.csv', { type: 'text/csv' });
}

export function toBackup(movs: Movimento[], settings: Settings): File {
  return new File([JSON.stringify({ app: 'scoreboard', version: 1, exported: nowLocal(), movs, settings })], `scoreboard-backup-${nowLocal().slice(0, 10)}.json`, { type: 'application/json' });
}
const okDate = (d: unknown) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(d);
const okInt = (n: unknown) => Number.isInteger(n) && (n as number) >= 0;
export function fromBackup(text: string): { movs: Movimento[]; settings: Settings } {
  const j = JSON.parse(text);
  if (j?.app !== 'scoreboard' || !Array.isArray(j.movs)) throw new Error('non valido');
  for (const m of j.movs) {
    const base = m && typeof m.id === 'string' && okDate(m.date);
    const ok = m?.kind === 'giocata' ? okInt(m.stake) && okInt(m.ret) && m.status in ESITO_LABEL : m?.kind in KIND_LABEL && okInt(m.amount);
    if (!base || !ok) throw new Error('non valido');
  }
  const settings: Settings = { ...DEFAULT_SETTINGS, ...j.settings };
  const okDue = (d: unknown) => d === null || (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d));
  const potsOk = Array.isArray(settings.pots) && settings.pots.every((p) => typeof p?.id === 'string' && typeof p.name === 'string' && (p.target === null || okInt(p.target)) && okDue(p.due) && Array.isArray(p.moves) && p.moves.every((x) => Number.isInteger(x?.amount)));
  const goalsOk = Array.isArray(settings.goals) && settings.goals.every((g) => ['preleva', 'perdita', 'puntate', 'pausa'].includes(g?.type) && okInt(g.target) && typeof g.start === 'string' && okDue(g.due));
  if (!potsOk || !goalsOk) throw new Error('non valido');
  return { movs: j.movs, settings };
}

/* ---------- PDF: generatore minimo, senza librerie ---------- */
const enc = (s: string) =>
  [...s.replace(/−/g, '-').replace(/[’‘]/g, "'").replace(/\u00a0|\u202f/g, ' ')]
    .map((ch) => {
      const c = ch.codePointAt(0)!;
      if (ch === '€') return '\\200';
      if (ch === '(' || ch === ')' || ch === '\\') return `\\${ch}`;
      return c < 127 ? ch : c >= 160 && c <= 255 ? `\\${c.toString(8)}` : '?';
    })
    .join('');
const W: Record<string, number> = { ',': 278, '.': 278, ' ': 278, '-': 333, '−': 333, '+': 584, '%': 889, '/': 278, 'n': 556, 'd': 556 };
const width = (s: string, size: number) => ([...s].reduce((t, c) => t + (W[c] ?? 556), 0) * size) / 1000;

class Pdf {
  pages: string[][] = [[]];
  y = 800;
  text(x: number, s: string, size = 10, bold = false, gray = 0.1, right = false) {
    const px = right ? x - width(s, size) : x;
    this.pages[this.pages.length - 1]!.push(`BT /F${bold ? 2 : 1} ${size} Tf ${gray} g ${px.toFixed(1)} ${this.y.toFixed(1)} Td (${enc(s)}) Tj ET`);
  }
  line() {
    this.pages[this.pages.length - 1]!.push(`0.8 G 0.5 w 48 ${(this.y - 5).toFixed(1)} m 547 ${(this.y - 5).toFixed(1)} l S`);
  }
  next(dy: number, header?: () => void) {
    this.y -= dy;
    if (this.y < 60) {
      this.pages.push([]);
      this.y = 800;
      header?.();
    }
  }
  bytes(): ArrayBuffer {
    const objs: string[] = [];
    const kids = this.pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ');
    objs.push('<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Count ${this.pages.length} /Kids [${kids}] >>`);
    for (const f of ['Helvetica', 'Helvetica-Bold']) objs.push(`<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`);
    this.pages.forEach((p, i) => {
      const s = [...p, `BT /F1 8 Tf 0.5 g 48 32 Td (Scoreboard, pagina ${i + 1} di ${this.pages.length}) Tj ET`].join('\n');
      objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`, `<< /Length ${s.length} >>\nstream\n${s}\nendstream`);
    });
    let out = '%PDF-1.4\n';
    const off = objs.map((o, i) => {
      const at = out.length;
      out += `${i + 1} 0 obj\n${o}\nendobj\n`;
      return at;
    });
    const xref = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${off.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    return new TextEncoder().encode(out).buffer as ArrayBuffer;
  }
}

export const summaryRows = (t: Totali): Array<[string, string]> => [
  ['Risultato netto', signed(t.net)],
  ['Vincite', money(t.won)],
  ['Perdite', money(t.lost)],
  ['Versato', money(t.deposited)],
  ['Prelevato', money(t.withdrawn)],
  ['Scommesse chiuse', String(t.bets)],
  ['Scommesse vinte', pct(t.winRate)],
  ['ROI', pct(t.roi, true)],
  ['Quota media', dec(t.avgOdds)],
  ['Puntata media', t.avgStake === null ? 'n.d.' : money(t.avgStake)],
];

export function toPdf(movs: Movimento[], ym?: string): File {
  const conto = buildConto(movs);
  const t = ym ? monthTotals(movs, conto, ym) : totals(movs, conto);
  const p = new Pdf();
  p.text(48, ym ? `Riepilogo di ${monthName(ym)}` : 'Riepilogo completo', 20, true);
  p.next(18);
  p.text(48, `Generato il ${dayLabel(nowLocal(), true)}`, 9, false, 0.45);
  p.next(30);
  const rows = summaryRows(t);
  if (!ym) rows.splice(1, 0, ['Saldo attuale', money(conto.balance)], ['Giocate aperte', money(conto.openStakes)]);
  for (const [a, b] of rows) {
    p.text(48, a, 11, a === 'Risultato netto');
    p.text(300, b, 11, a === 'Risultato netto', 0.1, true);
    p.next(18);
  }
  if (!ym) {
    p.next(14);
    const head = () => {
      ['Mese', 'Vincite', 'Perdite', 'Netto', 'Versato', 'Prelevato'].forEach((h, i) => p.text(i ? 150 + i * 79 : 48, h, 9, true, 0.35, i > 0));
      p.line();
      p.next(18);
    };
    p.text(48, 'Mese per mese', 13, true);
    p.next(20);
    head();
    for (const m of monthsWithData(movs, conto).reverse()) {
      const x = monthTotals(movs, conto, m);
      p.text(48, cap(monthName(m)), 9);
      [money(x.won), money(x.lost), signed(x.net), money(x.deposited), money(x.withdrawn)].forEach((v, i) => p.text(229 + i * 79, v, 9, false, 0.1, true));
      p.next(15, head);
    }
  }
  p.next(14);
  p.text(48, 'Movimenti', 13, true);
  p.next(20);
  const head = () => {
    p.text(48, 'Data', 9, true, 0.35);
    p.text(118, 'Tipo', 9, true, 0.35);
    p.text(200, 'Dettaglio', 9, true, 0.35);
    p.text(470, 'Importo', 9, true, 0.35, true);
    p.text(547, 'Risultato', 9, true, 0.35, true);
    p.line();
    p.next(18);
  };
  head();
  const list = sorted(movs).filter((m) => !ym || monthOf(m.date) === ym || (m.kind === 'giocata' && m.settled && monthOf(m.settled) === ym));
  for (const m of list) {
    const g = m.kind === 'giocata' ? m : null;
    p.text(48, dayLabel(m.date, true), 9);
    p.text(118, KIND_LABEL[m.kind], 9);
    const det = g ? [ESITO_LABEL[g.status], g.odds ? `quota ${dec(g.odds)}` : '', g.bonus ? 'bonus' : '', m.note ?? ''].filter(Boolean).join(', ') : (m.note ?? '');
    p.text(200, det.length > 38 ? `${det.slice(0, 36)}...` : det, 9);
    p.text(470, money(g ? g.stake : (m as { amount: number }).amount), 9, false, 0.1, true);
    const r = g ? (g.status === 'aperta' ? null : net(g)) : m.kind === 'saldo' ? conto.diffs[m.id]! : null;
    if (r !== null) p.text(547, signed(r), 9, false, 0.1, true);
    p.next(14, head);
  }
  return new File([p.bytes()], ym ? `scoreboard-${ym}.pdf` : 'scoreboard-riepilogo.pdf', { type: 'application/pdf' });
}
