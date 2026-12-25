const eur = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' as never });
const eur0 = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0, useGrouping: 'always' as never });
export const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

/** 123456 → "1.234,56 €" */
export const money = (c: number) => `${c < 0 ? '−' : ''}${eur.format(Math.abs(c) / 100)} €`;
export const signed = (c: number) => `${c > 0 ? '+' : c < 0 ? '−' : ''}${eur.format(Math.abs(c) / 100)} €`;
export const short = (c: number) => {
  const a = Math.abs(c) / 100;
  return `${c > 0 ? '+' : c < 0 ? '−' : ''}${a >= 10000 ? `${eur0.format(a / 1000)}k` : a < 10 && a % 1 ? eur.format(a) : eur0.format(a)}`;
};
export const pct = (x: number | null, sign = false) =>
  x === null ? 'n.d.' : `${sign && x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x * 100).toFixed(1).replace('.', ',')}%`;
export const dec = (x: number | null) => (x === null ? 'n.d.' : eur.format(x));

/** Accetta "1.234,56", "1234.56", "50", "€ 1,234.50". Restituisce centesimi. */
export function parseMoney(s: string): number | null {
  let t = s.replace(/[€\s\u00a0]|EUR|euro/gi, '').replace(/[−–]/g, '-');
  if (!/^-?[\d.,]+$/.test(t) || !/\d/.test(t)) return null;
  const c = t.lastIndexOf(',');
  const p = t.lastIndexOf('.');
  if (c >= 0 && p >= 0) t = c > p ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  else if (c >= 0) t = /^-?\d{1,3}(,\d{3}){2,}$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}
export function parseOdds(s: string): number | null {
  const n = Number(s.trim().replace(',', '.'));
  return Number.isFinite(n) && n >= 1 && n < 100000 ? n : null;
}

const p2 = (n: number) => String(n).padStart(2, '0');
export const isoDay = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const nowLocal = (d = new Date()) => `${isoDay(d)}T${p2(d.getHours())}:${p2(d.getMinutes())}`;
export const monthOf = (iso: string) => iso.slice(0, 7);
export const monthName = (ym: string, withYear = true) => `${MONTHS[Number(ym.slice(5, 7)) - 1]}${withYear ? ` ${ym.slice(0, 4)}` : ''}`;
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const addMonths = (ym: string, n: number) => {
  const d = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + n, 1);
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}`;
};
export const addDays = (day: string, n: number) => {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return isoDay(new Date(y, m - 1, d + n));
};
export const dayLabel = (iso: string, withYear = false) =>
  `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]!.slice(0, 3)}${withYear ? ` ${iso.slice(0, 4)}` : ''}`;
