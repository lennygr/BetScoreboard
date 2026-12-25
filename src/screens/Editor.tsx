import { useState } from 'react';
import type { Ctx } from '../App';
import { depositedIn } from '../lib/calc';
import { dec, money, monthName, monthOf, nowLocal, parseMoney, parseOdds } from '../lib/format';
import { betReturn } from '../lib/parse';
import { ESITO_LABEL, type Esito, type Kind, type Movimento } from '../lib/types';
import { Segments, Sheet } from '../ui';

const str = (c: number) => (c / 100).toFixed(2).replace('.', ',');

export function Editor({ ctx, initial, close, onSave }: { ctx: Ctx; initial: Movimento | { kind: Kind }; close: () => void; onSave?: (m: Movimento) => void }) {
  const old = 'id' in initial ? initial : null;
  const g = old?.kind === 'giocata' ? old : null;
  const [kind, setKind] = useState<Kind>(initial.kind);
  const [amount, setAmount] = useState(old ? str(old.kind === 'giocata' ? old.stake : old.amount) : '');
  const [odds, setOdds] = useState(g?.odds ? String(g.odds).replace('.', ',') : '');
  const [status, setStatus] = useState<Esito>(g?.status ?? 'aperta');
  const [ret, setRet] = useState(g && (g.status === 'vinta' || g.status === 'cashout') && g.ret ? str(g.ret) : '');
  const [bonus, setBonus] = useState(g?.bonus ?? false);
  const [note, setNote] = useState(old?.note ?? '');
  const [date, setDate] = useState(old?.date ?? nowLocal());
  const [settled, setSettled] = useState(g?.settled ?? '');
  const [pot, setPot] = useState((old?.kind === 'prelievo' && ctx.settings.pots.some((p) => p.id === old.pot) && old.pot) || '');
  const [err, setErr] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  const [del, setDel] = useState(false);
  const [busy, setBusy] = useState(false);

  const cents = parseMoney(amount);
  const od = odds.trim() ? parseOdds(odds) : undefined;
  const auto = cents && od ? betReturn(cents, od, bonus) : null;
  const needsRet = status === 'vinta' || status === 'cashout';
  const { limit } = ctx.settings;
  const after = kind === 'versamento' && cents ? depositedIn(ctx.movs, monthOf(date || nowLocal()), old?.id) + cents : 0;
  const over = limit !== null && after > limit;
  const near = limit !== null && !over && after >= limit * 0.8;

  const submit = async () => {
    setErr(null);
    if (cents === null || cents < 0 || (cents === 0 && kind !== 'saldo')) return setErr(kind === 'saldo' ? 'Scrivi il saldo, per esempio 120,50.' : 'Scrivi un importo maggiore di zero, per esempio 10,00.');
    if (!date) return setErr('Scegli data e ora.');
    if (date > nowLocal(new Date(Date.now() + 60_000))) return setErr('La data è nel futuro.');
    const base = { id: old?.id ?? crypto.randomUUID(), seq: old && !onSave ? old.seq : Date.now(), date: date.slice(0, 16), note: note.trim() || undefined };
    let m: Movimento;
    if (kind === 'giocata') {
      if (od === null) return setErr('La quota deve essere almeno 1, per esempio 2,10.');
      const r = ret.trim() ? parseMoney(ret) : status === 'vinta' ? auto : null;
      if (needsRet && (r === null || r < 0)) return setErr(status === 'cashout' ? 'Scrivi quanto hai incassato con il cash out.' : 'Scrivi la quota oppure l’importo incassato.');
      const when = status === 'aperta' ? undefined : (settled || (old ? date : nowLocal())).slice(0, 16);
      if (when && when < base.date) return setErr('La chiusura non può venire prima della giocata.');
      m = { ...base, kind, stake: cents, odds: od, status, bonus: bonus || undefined, settled: when, closedSeq: status === 'aperta' ? undefined : (g && g.status !== 'aperta' && g.closedSeq) || Date.now(), ret: needsRet ? r! : status === 'annullata' && !bonus ? cents : 0 };
    } else if (kind === 'prelievo') m = { ...base, kind, amount: cents, pot: pot || undefined };
    else m = { ...base, kind, amount: cents };
    if (over && !sure && !onSave) return setSure(true);
    if (onSave) return onSave(m);
    setBusy(true);
    try {
      await ctx.save([m]);
      ctx.toast(old ? 'Modifiche salvate' : `${{ versamento: 'Versamento registrato', prelievo: 'Prelievo registrato', saldo: 'Saldo aggiornato', giocata: 'Giocata registrata' }[kind]}`);
      close();
    } catch { setBusy(false); }
  };

  return (
    <Sheet title={old ? 'Modifica movimento' : 'Nuovo movimento'} close={close} footer={
      <>
        {err && <p className="err" role="alert">{err}</p>}
        {over && !onSave && <p className="err" role="alert">Con questo versamento arrivi a {money(after)}: superi di {money(after - limit!)} il limite di {monthName(monthOf(date), false)}.</p>}
        {near && !onSave && <p className="warn">Dopo questo versamento restano {money(limit! - after)} del limite mensile.</p>}
        <button className="primary" disabled={busy} onClick={() => void submit()}>{sure && over ? 'Registra comunque' : onSave ? 'Conferma' : old ? 'Salva modifiche' : 'Registra'}</button>
      </>
    }>
      <form onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <Segments label="Tipo" value={kind} onChange={(k) => { setKind(k); setErr(null); }} options={[['giocata', 'Giocata'], ['versamento', 'Versato'], ['prelievo', 'Prelevato'], ['saldo', 'Saldo']]} />
        {kind === 'saldo' && <p className="hint">Copia il saldo mostrato da bet365. Se è diverso da quello calcolato ({money(ctx.conto.balance)}), la differenza conta come vinta o persa. Così puoi seguire il conto anche senza segnare ogni giocata.</p>}
        <label>{kind === 'giocata' ? 'Puntata' : kind === 'saldo' ? 'Saldo attuale' : 'Importo'}
          <span className="euro"><input inputMode="decimal" autoComplete="off" enterKeyHint="done" placeholder="0,00" value={amount} onChange={(e) => { setAmount(e.target.value); setSure(false); }} /></span></label>
        {kind === 'giocata' && <>
          <label>Quota<input inputMode="decimal" autoComplete="off" placeholder="2,10" value={odds} onChange={(e) => setOdds(e.target.value)} /></label>
          <label>Evento o nota<input autoComplete="off" placeholder="Inter - Napoli, 1" maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} /></label>
          <fieldset><legend>Esito</legend><div className="chips">{(Object.keys(ESITO_LABEL) as Esito[]).map((s) => <button type="button" key={s} aria-pressed={status === s} onClick={() => setStatus(s)}>{ESITO_LABEL[s]}</button>)}</div></fieldset>
          {needsRet && <label>Totale incassato, puntata compresa<span className="euro"><input inputMode="decimal" autoComplete="off" placeholder={status === 'vinta' && auto ? dec(auto / 100) : '0,00'} value={ret} onChange={(e) => setRet(e.target.value)} /></span></label>}
          <label className="check"><input type="checkbox" checked={bonus} onChange={(e) => setBonus(e.target.checked)} /><span>Puntata con bonus<small>Non esce dal saldo; se vince si incassa solo la vincita</small></span></label>
        </>}
        <label>{kind === 'giocata' ? 'Giocata il' : 'Data e ora'}<input type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        {kind === 'giocata' && status !== 'aperta' && <label>Chiusa il<input type="datetime-local" value={settled || (old ? date : nowLocal())} onChange={(e) => setSettled(e.target.value)} /></label>}
        {kind === 'prelievo' && ctx.settings.pots.length > 0 && <label>Metti in un salvadanaio
          <select value={pot} onChange={(e) => setPot(e.target.value)}><option value="">Nessuno</option>{ctx.settings.pots.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
        {kind !== 'giocata' && <label>Nota<input autoComplete="off" maxLength={120} placeholder="Facoltativa" value={note} onChange={(e) => setNote(e.target.value)} /></label>}
        {old && !onSave && <button type="button" className="danger" onClick={() => { if (!del) return setDel(true); void ctx.remove(old.id).then(() => { ctx.toast('Movimento eliminato'); close(); }, () => undefined); }}>{del ? 'Tocca ancora per eliminare' : 'Elimina movimento'}</button>}
      </form>
    </Sheet>
  );
}
