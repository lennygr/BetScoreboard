import { nowLocal, parseMoney, parseOdds } from './format';
import type { Esito, Giocata, Movimento } from './types';

export interface Candidato {
  mov: Movimento;
  source: string;
  key?: string;
  duplicate: boolean;
  dateFound: boolean;
}

const uid = () => crypto.randomUUID();
const p2 = (n: number | string) => String(n).padStart(2, '0');
const MON: Record<string, number> = { gen: 1, jan: 1, feb: 2, mar: 3, apr: 4, mag: 5, may: 5, giu: 6, jun: 6, lug: 7, jul: 7, ago: 8, aug: 8, set: 9, sep: 9, ott: 10, oct: 10, nov: 11, dic: 12, dec: 12 };

function build(y: number, m: number, d: number, rest: string): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  if (y < 100) y += 2000;
  const t = rest.match(/^[^\d]{0,12}(\d{1,2})[:.](\d{2})(?!\d)/);
  const h = t && Number(t[1]) < 24 && Number(t[2]) < 60 ? `${p2(t[1]!)}:${t[2]}` : '12:00';
  return `${y}-${p2(m)}-${p2(d)}T${h}`;
}
/** Riconosce 2026-12-25T18:30, 25/12/2026 18:30, 25 dic 2026 alle 18:30. */
export function parseDate(s: string): string | null {
  let m = s.match(/(20\d{2})-(\d{2})-(\d{2})/);
  if (m) return build(+m[1]!, +m[2]!, +m[3]!, s.slice(m.index! + m[0].length));
  m = s.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](20\d{2}|\d{2})\b/);
  if (m) return build(+m[3]!, +m[2]!, +m[1]!, s.slice(m.index! + m[0].length));
  m = s.match(/\b(\d{1,2})\s+([a-zà]{3})[a-zà]*\.?\s+(20\d{2})\b/i);
  const mon = m && MON[m[2]!.toLowerCase()];
  if (m && mon) return build(+m[3]!, mon, +m[1]!, s.slice(m.index! + m[0].length));
  return null;
}

const NUM = String.raw`\d{1,3}(?:[.\s]\d{3})+(?:,\d{2})?|\d+(?:[.,]\d{2})?`;
const AMT = new RegExp(String.raw`(?:€|EUR|euro)\s?(${NUM})(?!\d)|(?<![\w.,])(${NUM})\s?(?:€|EUR|euro)`, 'gi');
export const amounts = (s: string): number[] =>
  [...s.matchAll(AMT)].map((m) => parseMoney((m[1] ?? m[2])!)).filter((x): x is number => x !== null && x > 0);

const DEP = /versament|deposit|ricaric/i;
const WD = /preliev|withdraw/i;
const IN = /accredit|ricevut|rimbors|bonifico in entrata|in arrivo|ti ha inviato/i;
const MERCHANT = /bet\s?365|hillside/i;

const near = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) <= 10 * 60_000;
function isDup(m: Movimento, others: Movimento[]): boolean {
  return others.some((o) => {
    if (o.kind !== m.kind) return false;
    if (m.kind === 'giocata' && o.kind === 'giocata') return o.stake === m.stake && o.odds === m.odds && near(o.date, m.date) && (o.note ?? '') === (m.note ?? '');
    return 'amount' in o && 'amount' in m && o.amount === m.amount && near(o.date, m.date);
  });
}
function finish(list: Array<Omit<Candidato, 'duplicate'>>, existing: Movimento[]): Candidato[] {
  const seen: Movimento[] = [...existing];
  return list.map((c) => {
    const duplicate = isDup(c.mov, seen);
    seen.push(c.mov);
    return { ...c, duplicate };
  });
}

export function betReturn(stake: number, odds: number | undefined, bonus?: boolean): number {
  return odds ? Math.round(stake * (bonus ? odds - 1 : odds)) : 0;
}

/**
 * File scritto da Comandi Rapidi. Una voce per riga:
 *   data | versamento | 50      data | prelievo | 80      data | saldo | 120
 *   data | giocata | 10 | 2,50 | Inter       data | notifica | testo della notifica
 */
export function parseShortcutFile(text: string, existing: Movimento[], imported: string[]) {
  const records: string[] = [];
  for (const line of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const head = line.split('|')[0]!;
    if (line.includes('|') && parseDate(head)) records.push(line.trim());
    else if (line.trim() && records.length) records[records.length - 1] += ` ${line.trim()}`;
  }
  const known = new Set(imported);
  const out: Array<Omit<Candidato, 'duplicate'>> = [];
  let ignored = 0, already = 0;
  for (const rec of new Set(records)) {
    if (known.has(rec)) { already++; continue; }
    const f = rec.split('|').map((x) => x.trim());
    const date = parseDate(f[0]!)!;
    const type = (f[1] ?? '').toLowerCase();
    const push = (mov: Movimento) => out.push({ mov, source: rec, key: rec, dateFound: true });
    if (type === 'versamento' || type === 'prelievo' || type === 'saldo') {
      const a = parseMoney(f[2] ?? '');
      if (a !== null && a >= 0 && (a > 0 || type === 'saldo')) push({ id: uid(), kind: type, date, amount: a });
      else ignored++;
    } else if (type === 'giocata') {
      const a = parseMoney(f[2] ?? '');
      if (a) push({ id: uid(), kind: 'giocata', date, stake: a, odds: parseOdds(f[3] ?? '') ?? undefined, status: 'aperta', ret: 0, note: f[4] || undefined });
      else ignored++;
    } else {
      const body = f.slice(1).join(' ');
      const a = amounts(body.replace(/bet\s?365/gi, 'bet'))[0];
      // solo notifiche che citano bet365 (sull'estratto conto può comparire "Hillside", la società)
      if (!a || !MERCHANT.test(body)) { ignored++; continue; }
      const kind = WD.test(body) || (IN.test(body) && !DEP.test(body)) ? 'prelievo' : 'versamento';
      push({ id: uid(), kind, date, amount: a });
    }
  }
  return { items: finish(out, existing), ignored, already };
}

const BET_HEAD = /\b(singol[ae]|doppi[ae]|tripl[ae]|quadrupl[ae]|multipl[ae]|sistema|bet builder|crea scommessa|single|double|treble|accumulator|\d+ (?:selezioni|eventi))\b/i;
const STAKE = /puntata|importo|giocat[ao]|stake/i;
const RETURN = /ritorno|vincita|rendimento|incasso|pagamento|return/i;
const ST: Array<[Esito, RegExp]> = [
  ['cashout', /cash\s?-?out|incassat[ao]/i],
  ['annullata', /annullat|rimborsat|\bvoid\b|refund/i],
  ['persa', /\bpers[ao]\b|perdent|\blost\b/i],
  ['vinta', /\bvint[ao]\b|vincent|\bwon\b/i],
];

function parseBet(lines: string[]): Omit<Candidato, 'duplicate'> | null {
  const all = lines.join('\n');
  let stake: number | undefined, ret: number | undefined;
  const loose: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    const a = amounts(l);
    const s = l.search(STAKE), r = l.search(RETURN);
    if (s >= 0 && r >= 0) {
      // intestazioni "Puntata … Ritorno" con importi sulla stessa riga o su quella sotto
      const v = a.length ? a : amounts(lines[i + 1] ?? '');
      if (!a.length) i++;
      stake ??= v[s < r ? 0 : 1];
      ret ??= v[s < r ? 1 : 0];
    } else if (r >= 0 && a.length) ret ??= a[a.length - 1];
    else if (s >= 0 && a.length) stake ??= a[0];
    else loose.push(...a);
  }
  stake ??= loose[0];
  if (!stake) return null;
  const statusText = all.replace(/(vincita|ritorno) (potenziale|possibile)/gi, '');
  let status: Esito = ST.find(([, re]) => re.test(statusText))?.[0] ?? 'aperta';
  if (status === 'aperta' && ret !== undefined && /ritorno|incasso|return/i.test(all) && !/potenzial|possibil|in corso|apert/i.test(all)) status = 'vinta';
  let odds: number | undefined;
  for (const l of lines) {
    if (parseDate(l)) continue;
    const o = l.replace(AMT, ' ').match(/(?:^|[\s@])(\d{1,4}[.,]\d{2})(?=\s|$)/);
    if (o && !odds) odds = parseOdds(o[1]!) ?? undefined;
  }
  const note = lines.find((l) => /[a-zà]{3}/i.test(l) && !BET_HEAD.test(l) && !parseDate(l) && !STAKE.test(l) && !RETURN.test(l) && !ST.some(([, re]) => re.test(l)))
    ?.replace(AMT, '').replace(/[@\s]*\d{1,4}[.,]\d{2}\s*$/, '').trim().slice(0, 80);
  const date = lines.map(parseDate).find(Boolean) ?? null;
  const g: Giocata = { id: uid(), kind: 'giocata', date: date ?? nowLocal(), stake, odds, status, ret: 0, note: note || undefined };
  if (status === 'vinta' || status === 'cashout') g.ret = ret ?? (status === 'vinta' ? betReturn(stake, odds) : 0);
  else if (status === 'annullata') g.ret = stake;
  return { mov: g, source: all, dateFound: !!date };
}

/** Interpreta il testo letto da uno screenshot (cassa o scommesse). Tutto va confermato a mano. */
export function parseScreenshot(text: string, existing: Movimento[]): Candidato[] {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const out: Array<Omit<Candidato, 'duplicate'>> = [];
  if (!lines.some((l) => BET_HEAD.test(l) || /puntata|stake/i.test(l))) {
    const idx = lines.flatMap((l, i) => (DEP.test(l) || WD.test(l) ? [i] : []));
    // la data sta sopra o sotto la voce: si decide guardando se precede la prima
    const firstDate = lines.findIndex((l) => parseDate(l));
    const above = idx.length > 0 && firstDate >= 0 && firstDate < idx[0]!;
    idx.forEach((i, n) => {
      const end = idx[n + 1] ?? lines.length;
      const block = lines.slice(i, end);
      const a = block.flatMap(amounts)[0];
      if (!a) return;
      let date = parseDate(lines[i]!);
      if (!date && above) for (let j = i - 1; j >= 0 && !date; j--) date = parseDate(lines[j]!);
      if (!date) date = block.map(parseDate).find(Boolean) ?? null;
      out.push({
        mov: { id: uid(), kind: WD.test(lines[i]!) ? 'prelievo' : 'versamento', date: date ?? nowLocal(), amount: a },
        source: block.join('\n'), dateFound: !!date,
      });
    });
    return finish(out, existing);
  }
  let heads = lines.flatMap((l, i) => (BET_HEAD.test(l) && !/^\W*(tutte|filtr)/i.test(l) ? [i] : []));
  if (!heads.length) {
    // nessuna intestazione: ogni blocco finisce con la riga del ritorno
    heads = [0];
    lines.forEach((l, i) => { if (RETURN.test(l) && i + 1 < lines.length) heads.push(amounts(l).length ? i + 1 : i + 2); });
  }
  heads.forEach((h, n) => {
    const c = parseBet(lines.slice(h, heads[n + 1] ?? lines.length));
    if (c) out.push(c);
  });
  return finish(out, existing);
}
