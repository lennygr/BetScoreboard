import { useEffect, useRef, type ReactNode } from 'react';
import { ShareError, shareFile } from './lib/share';
import { dayLabel, dec, money, signed } from './lib/format';
import { net } from './lib/calc';
import type { Ctx } from './App';
import { ESITO_LABEL, KIND_LABEL, type Movimento } from './lib/types';

const P = {
  chart: 'M3 17l5-5 4 3 8-9M3 21h18', list: 'M4 6h16M4 12h16M4 18h10', calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  more: 'M5 12h.01M12 12h.01M19 12h.01', plus: 'M12 5v14M5 12h14', close: 'M6 6l12 12M18 6L6 18', next: 'M9 6l6 6-6 6', prev: 'M15 6l-6 6 6 6',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4', file: 'M6 3h8l4 4v14H6zM14 3v4h4', in: 'M12 4v12M7 11l5 5 5-5M5 20h14', out: 'M12 16V4M7 9l5-5 5 5M5 20h14',
  pig: 'M5 12a7 5.5 0 0114 0c0 2-1 3.500-2.500 4.500V19h-3v-1.500h-3V19h-3v-2.500C6 15.500 5 14 5 12zM19 11h2M15.500 10.500h.01M9.500 9.500h3',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5a2 2 0 100 4 2 2 0 000-4zM9 15a2 2 0 100 4 2 2 0 000-4z',
  ticket: 'M4 7h16v3a2 2 0 000 4v3H4v-3a2 2 0 000-4zM14 7v10', wallet: 'M4 7h15v12H4zM4 7l11-3v3M15 13h.01',
} as const;
export type IconName = keyof typeof P;
export const Icon = ({ name }: { name: IconName }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={P[name]} /></svg>
);

export const tone = (n: number) => (n > 0 ? 'gain' : n < 0 ? 'loss' : '');
export const Signed = ({ v }: { v: number }) => <span className={tone(v)}>{signed(v)}</span>;

export function Sheet({ title, close, children, footer }: { title: string; close: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(close);
  cb.current = close;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    document.documentElement.classList.add('locked');
    const key = (e: KeyboardEvent) => e.key === 'Escape' && cb.current();
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('keydown', key);
      if (document.querySelectorAll('.sheet').length <= 1) document.documentElement.classList.remove('locked');
      before?.focus?.();
    };
  }, []);
  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
      <header><h2>{title}</h2><button className="iconbtn" aria-label="Chiudi" onClick={close}><Icon name="close" /></button></header>
      <div className="body">{children}</div>
      {footer && <footer>{footer}</footer>}
    </div>
  );
}

export function Segments<T extends string>({ value, options, onChange, label }: { value: T; options: Array<[T, string]>; onChange: (v: T) => void; label: string }) {
  return (
    <div className="segs" role="group" aria-label={label}>
      {options.map(([v, l]) => <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  );
}

export function share(file: File, ctx: Ctx, done?: () => void) {
  shareFile(file).then(
    (r) => {
      if (r === 'cancelled') return;
      ctx.toast(r === 'downloaded' ? `${file.name} scaricato` : 'File condiviso');
      done?.();
    },
    (e) => ctx.toast(e instanceof ShareError ? e.message : 'Condivisione non riuscita.'),
  );
}

const ICONS = { versamento: 'in', prelievo: 'out', giocata: 'ticket', saldo: 'wallet' } as const;

export function Row({ m, ctx }: { m: Movimento; ctx: Ctx }) {
  let title: string = KIND_LABEL[m.kind], sub = dayLabel(m.date), right: ReactNode, small = '';
  if (m.kind === 'giocata') {
    title = m.note || 'Giocata';
    sub += `, ${money(m.stake)}${m.odds ? ` a ${dec(m.odds)}` : ''}${m.bonus ? ', bonus' : ''}`;
    right = m.status === 'aperta' ? money(m.stake) : <Signed v={net(m)} />;
    small = ESITO_LABEL[m.status];
  } else if (m.kind === 'saldo') {
    const d = ctx.conto.diffs[m.id] ?? 0;
    right = money(m.amount);
    small = d ? signed(d) : 'Allineato';
    if (m.note) sub += `, ${m.note}`;
  } else {
    right = money(m.amount);
    const pot = ctx.settings.pots.find((p) => p.id === m.pot);
    if (pot) small = `in ${pot.name}`;
    if (m.note) sub += `, ${m.note}`;
  }
  return (
    <button className="row" onClick={() => ctx.edit(m)}>
      <Icon name={ICONS[m.kind]} />
      <span className="grow"><b>{title}</b><small>{sub}</small></span>
      <span className="num">{right}<small>{small}</small></span>
    </button>
  );
}
