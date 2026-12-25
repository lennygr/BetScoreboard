import type { Ctx } from '../App';
import { depositedIn, monthTotals } from '../lib/calc';
import { summaryRows, toPdf } from '../lib/export';
import { addMonths, cap, dayLabel, monthName, monthOf, nowLocal, signed } from '../lib/format';
import { Sheet, Signed, share, tone } from '../ui';
import { Limite } from './Riepilogo';

export function MeseSheet({ ctx, ym, close }: { ctx: Ctx; ym: string; close: () => void }) {
  const t = monthTotals(ctx.movs, ctx.conto, ym), prev = addMonths(ym, -1), p = monthTotals(ctx.movs, ctx.conto, prev);
  const d = t.net - p.net;
  const hasPrev = p.bets > 0 || p.net !== 0;
  return (
    <Sheet title={cap(monthName(ym))} close={close} footer={<button className="primary" onClick={() => share(toPdf(ctx.movs, ym), ctx)}>Condividi in PDF</button>}>
      <p className={`big ${tone(t.net)}`}>{signed(t.net)}</p>
      <p className="under">{hasPrev ? `${signed(d)} rispetto a ${monthName(prev, false)}` : 'Nessun mese precedente da confrontare'}</p>
      <table className="plain"><tbody>
        {summaryRows(t).slice(1).map(([k, v]) => <tr key={k}><th scope="row">{k}</th><td>{v}</td></tr>)}
        {t.best && <tr><th scope="row">Giorno migliore<small>{dayLabel(t.best.day)}</small></th><td><Signed v={t.best.net} /></td></tr>}
        {t.worst && <tr><th scope="row">Giorno peggiore<small>{dayLabel(t.worst.day)}</small></th><td><Signed v={t.worst.net} /></td></tr>}
      </tbody></table>
      {ctx.settings.limit !== null && ym === monthOf(nowLocal()) && <Limite used={depositedIn(ctx.movs, ym)} limit={ctx.settings.limit} />}
    </Sheet>
  );
}
