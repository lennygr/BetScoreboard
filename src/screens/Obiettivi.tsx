import { useState } from 'react';
import type { Ctx } from '../App';
import { cap, dayLabel, money, monthName, monthOf, nowLocal, parseMoney } from '../lib/format';
import { isCap, perMonth, potBalance, progress } from '../lib/goals';
import type { Obiettivo, Salvadanaio, TipoObiettivo } from '../lib/types';
import { Segments, Sheet } from '../ui';

const str = (c: number) => (c / 100).toFixed(2).replace('.', ',');
const today = () => nowLocal().slice(0, 10);
const days = (n: number) => (n === 1 ? '1 giorno' : `${n} giorni`);
const TITLE: Record<TipoObiettivo, string> = { preleva: 'Prelevare', perdita: 'Perdite massime del mese', puntate: 'Puntate massime del mese', pausa: 'Pausa dal gioco' };

const Bar = ({ r }: { r: number }) => <div className="track"><i style={{ width: `${Math.max(0, Math.min(100, r * 100))}%` }} /></div>;

export function PotRow({ ctx, p, onClick }: { ctx: Ctx; p: Salvadanaio; onClick: () => void }) {
  const b = potBalance(p, ctx.movs), t = today();
  const done = p.target !== null && b >= p.target;
  const late = !done && !!p.due && t > p.due;
  const pm = perMonth(p, b, t);
  const sub = p.target === null ? '' : done ? 'Traguardo raggiunto' : late ? `Scaduto il ${dayLabel(p.due!, true)}, mancano ${money(p.target - b)}`
    : `Mancano ${money(p.target - b)}${p.due ? ` entro il ${dayLabel(p.due, true)}` : ''}${pm && pm < p.target - b ? `, circa ${money(pm)} al mese` : ''}`;
  return (
    <button className={`goal ${done ? 'done' : late ? 'late' : ''}`} onClick={onClick}>
      <span className="head"><b>{p.name}</b><span className="num">{money(b)}{p.target !== null && <small> di {money(p.target)}</small>}</span></span>
      {p.target !== null && <><Bar r={b / p.target} /><small>{sub}</small></>}
    </button>
  );
}

export function GoalRow({ ctx, g, onClick }: { ctx: Ctx; g: Obiettivo; onClick: () => void }) {
  const p = progress(g, ctx.movs, ctx.conto, today());
  const fmt = g.type === 'pausa' ? String : money;
  const month = monthName(monthOf(today()), false);
  const left = g.target - p.value;
  const sub = isCap(g)
    ? p.state === 'over' ? `Tetto superato di ${money(-left)}. Fermati fino al mese prossimo.` : left === 0 ? 'Tetto raggiunto: fermati qui per questo mese.' : `${p.state === 'near' ? 'Attenzione, restano solo' : 'Restano'} ${money(left)} per ${month}`
    : p.state === 'done' ? 'Obiettivo raggiunto'
    : p.state === 'late' ? `Scaduto il ${dayLabel(g.due!, true)}`
    : g.type === 'pausa' ? `Ancora ${days(left)}. Una nuova giocata fa ripartire il conto.` : `Mancano ${money(left)}${g.due ? ` entro il ${dayLabel(g.due, true)}` : ''}`;
  return (
    <button className={`goal ${p.state}`} onClick={onClick}>
      <span className="head"><b>{TITLE[g.type]}</b><span className="num">{fmt(p.value)}<small> di {g.type === 'pausa' ? days(g.target) : money(g.target)}</small></span></span>
      <Bar r={g.target ? p.value / g.target : p.value ? 1 : 0} /><small>{sub}</small>
    </button>
  );
}

export function Obiettivi({ ctx }: { ctx: Ctx }) {
  const { pots, goals } = ctx.settings;
  const [pot, setPot] = useState<string | null>(null);
  const [editPot, setEditPot] = useState<Salvadanaio | 'new' | null>(null);
  const [goal, setGoal] = useState<Obiettivo | 'new' | null>(null);
  const open = pots.find((p) => p.id === pot);
  return (
    <>
      <h1 className="title">Obiettivi</h1>
      <section style={{ marginTop: 6 }}>
        <h2>Salvadanai</h2>
        {pots.length > 0 && <p className="total">{money(pots.reduce((s, p) => s + potBalance(p, ctx.movs), 0))}</p>}
        <p className="hint">{pots.length ? 'Soldi già fuori da bet365, messi da parte.' : 'Dividi quello che prelevi: un viaggio, una spesa, gli imprevisti. Quando registri un prelievo scegli in quale salvadanaio va.'}</p>
        <div className="rows">{pots.map((p) => <PotRow key={p.id} ctx={ctx} p={p} onClick={() => setPot(p.id)} />)}</div>
        <button className="ghost" onClick={() => setEditPot('new')}>Nuovo salvadanaio</button>
      </section>
      <section>
        <h2>Obiettivi</h2>
        {!goals.length && <p className="hint">Un tetto a perdite o puntate, una cifra da prelevare, dei giorni di pausa.</p>}
        <div className="rows">{goals.map((g) => <GoalRow key={g.id} ctx={ctx} g={g} onClick={() => setGoal(g)} />)}</div>
        <button className="ghost" onClick={() => setGoal('new')}>Nuovo obiettivo</button>
      </section>
      {open && <PotSheet ctx={ctx} p={open} close={() => setPot(null)} edit={() => setEditPot(open)} />}
      {editPot && <PotForm ctx={ctx} old={editPot === 'new' ? null : editPot} close={() => setEditPot(null)} />}
      {goal && <GoalForm ctx={ctx} old={goal === 'new' ? null : goal} close={() => setGoal(null)} />}
    </>
  );
}

function PotSheet({ ctx, p, close, edit }: { ctx: Ctx; p: Salvadanaio; close: () => void; edit: () => void }) {
  const [v, setV] = useState('');
  const [err, setErr] = useState('');
  const b = potBalance(p, ctx.movs);
  const history = [
    ...p.moves.map((m) => ({ ...m, label: m.amount > 0 ? 'Aggiunti a mano' : 'Tolti', manual: true })),
    ...ctx.movs.flatMap((m) => (m.kind === 'prelievo' && m.pot === p.id ? [{ id: m.id, date: m.date, amount: m.amount, label: 'Prelievo da bet365', manual: false }] : [])),
  ].sort((x, y) => (x.date < y.date ? 1 : -1));
  const update = (moves: Salvadanaio['moves']) => ctx.setSettings({ pots: ctx.settings.pots.map((x) => (x.id === p.id ? { ...x, moves } : x)) });
  const move = (sign: 1 | -1) => {
    const c = parseMoney(v);
    if (!c || c < 0) return setErr('Scrivi un importo maggiore di zero, per esempio 20,00.');
    if (sign < 0 && c > b) return setErr(`Nel salvadanaio ci sono solo ${money(b)}.`);
    setErr('');
    void update([...p.moves, { id: crypto.randomUUID(), date: nowLocal(), amount: sign * c }]).then(() => { setV(''); ctx.toast(sign > 0 ? `${money(c)} aggiunti` : `${money(c)} tolti`); }, () => undefined);
  };
  return (
    <Sheet title={p.name} close={close}>
      <PotRow ctx={ctx} p={p} onClick={edit} />
      <form onSubmit={(e) => { e.preventDefault(); move(1); }}>
        <label>Importo<span className="euro"><input inputMode="decimal" autoComplete="off" placeholder="0,00" value={v} onChange={(e) => setV(e.target.value)} /></span></label>
        {err && <p className="err hint" role="alert">{err}</p>}
        <div className="two"><button type="button" className="ghost" onClick={() => move(-1)}>Togli</button><button className="ghost">Aggiungi</button></div>
      </form>
      <p className="hint">Il saldo di bet365 non cambia. Per un prelievo nuovo usa il tasto + e scegli questo salvadanaio.</p>
      <section><h2>Movimenti</h2><div className="rows">
        {history.map((h) => (
          <div className="row" key={h.id}><span className="grow"><b>{h.label}</b><small>{dayLabel(h.date, true)}</small></span><span className="num">{h.amount < 0 ? '−' : '+'}{money(Math.abs(h.amount))}</span>
            {h.manual && <button className="link" aria-label={`Annulla ${h.label.toLowerCase()} ${money(Math.abs(h.amount))}`} onClick={() => void update(p.moves.filter((x) => x.id !== h.id)).then(() => ctx.toast('Movimento annullato'), () => undefined)}>Annulla</button>}</div>
        ))}
        {!history.length && <p className="nodata">Ancora vuoto.</p>}
      </div></section>
      <button className="ghost" onClick={edit}>Modifica salvadanaio</button>
    </Sheet>
  );
}

function PotForm({ ctx, old, close }: { ctx: Ctx; old: Salvadanaio | null; close: () => void }) {
  const [name, setName] = useState(old?.name ?? '');
  const [target, setTarget] = useState(old?.target ? str(old.target) : '');
  const [due, setDue] = useState(old?.due ?? '');
  const [err, setErr] = useState('');
  const [del, setDel] = useState(false);
  const { pots } = ctx.settings;
  const save = () => {
    const t = target.trim() ? parseMoney(target) : null;
    if (!name.trim()) return setErr('Dai un nome al salvadanaio.');
    if (target.trim() && (!t || t < 0)) return setErr('Scrivi un traguardo valido, per esempio 400, oppure lascialo vuoto.');
    if (due && !t) return setErr('Per avere una scadenza serve un traguardo.');
    if (due && due !== old?.due && due <= today()) return setErr('Scegli una scadenza futura.');
    const p: Salvadanaio = { id: old?.id ?? crypto.randomUUID(), name: name.trim(), target: t, due: due || null, moves: old?.moves ?? [] };
    void ctx.setSettings({ pots: old ? pots.map((x) => (x.id === p.id ? p : x)) : [...pots, p] }).then(() => { ctx.toast(old ? 'Modifiche salvate' : 'Salvadanaio creato'); close(); }, () => undefined);
  };
  const remove = () => {
    if (!del) return setDel(true);
    void ctx.setSettings({ pots: pots.filter((x) => x.id !== old!.id) }).then(() => { ctx.toast('Salvadanaio eliminato'); close(); }, () => undefined);
  };
  return (
    <Sheet title={old ? 'Modifica salvadanaio' : 'Nuovo salvadanaio'} close={close} footer={<>{err && <p className="err" role="alert">{err}</p>}<button className="primary" onClick={save}>{old ? 'Salva modifiche' : 'Crea salvadanaio'}</button></>}>
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        <label>Nome<input autoComplete="off" maxLength={40} placeholder="Viaggio" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label>Traguardo, facoltativo<span className="euro"><input inputMode="decimal" autoComplete="off" placeholder="400,00" value={target} onChange={(e) => setTarget(e.target.value)} /></span></label>
        <label>Entro il, facoltativo<input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></label>
        {old && <button type="button" className="danger" onClick={remove}>{del ? 'Tocca ancora per eliminare' : 'Elimina salvadanaio'}</button>}
        {del && <p className="hint">I prelievi collegati restano nei movimenti.</p>}
      </form>
    </Sheet>
  );
}

const HELP: Record<TipoObiettivo, string> = {
  perdita: 'Riparte ogni mese. Conta il risultato netto: vincite meno perdite.',
  puntate: 'Riparte ogni mese. Conta tutte le puntate registrate, bonus esclusi.',
  preleva: 'Somma i prelievi registrati da oggi in poi.',
  pausa: 'Conta i giorni senza giocate registrate, a partire da oggi.',
};
function GoalForm({ ctx, old, close }: { ctx: Ctx; old: Obiettivo | null; close: () => void }) {
  const [type, setType] = useState<TipoObiettivo>(old?.type ?? 'perdita');
  const [v, setV] = useState(old ? (old.type === 'pausa' ? String(old.target) : str(old.target)) : '');
  const [due, setDue] = useState(old?.due ?? '');
  const [err, setErr] = useState('');
  const [del, setDel] = useState(false);
  const { goals } = ctx.settings;
  const save = () => {
    const t = type === 'pausa' ? (/^\d{1,3}$/.test(v.trim()) ? Number(v) : null) : parseMoney(v);
    if (!t || t < 0) return setErr(type === 'pausa' ? 'Scrivi quanti giorni, per esempio 7.' : 'Scrivi un importo maggiore di zero, per esempio 50,00.');
    if (type === 'preleva' && due && due !== old?.due && due <= today()) return setErr('Scegli una scadenza futura.');
    if (isCap({ type } as Obiettivo) && goals.some((g) => g.type === type && g.id !== old?.id)) return setErr('Hai già un tetto di questo tipo: modifica quello.');
    const g: Obiettivo = { id: old?.id ?? crypto.randomUUID(), type, target: t, start: old?.start ?? today(), due: type === 'preleva' && due ? due : null };
    void ctx.setSettings({ goals: old ? goals.map((x) => (x.id === g.id ? g : x)) : [...goals, g] }).then(() => { ctx.toast(old ? 'Modifiche salvate' : 'Obiettivo creato'); close(); }, () => undefined);
  };
  return (
    <Sheet title={old ? cap(TITLE[type]) : 'Nuovo obiettivo'} close={close} footer={<>{err && <p className="err" role="alert">{err}</p>}<button className="primary" onClick={save}>{old ? 'Salva modifiche' : 'Crea obiettivo'}</button></>}>
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        {!old && <Segments label="Tipo di obiettivo" value={type} onChange={(t) => { setType(t); setV(''); setErr(''); }} options={[['perdita', 'Perdite'], ['puntate', 'Puntate'], ['preleva', 'Prelievi'], ['pausa', 'Pausa']]} />}
        <p className="hint">{HELP[type]}</p>
        {type === 'pausa'
          ? <label>Giorni senza giocare<input inputMode="numeric" autoComplete="off" placeholder="7" value={v} onChange={(e) => setV(e.target.value)} /></label>
          : <label>{type === 'preleva' ? 'Quanto vuoi prelevare' : 'Massimo al mese'}<span className="euro"><input inputMode="decimal" autoComplete="off" placeholder="50,00" value={v} onChange={(e) => setV(e.target.value)} /></span></label>}
        {type === 'preleva' && <label>Entro il, facoltativo<input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></label>}
        {old && <button type="button" className="danger" onClick={() => { if (!del) return setDel(true); void ctx.setSettings({ goals: goals.filter((g) => g.id !== old.id) }).then(() => { ctx.toast('Obiettivo eliminato'); close(); }, () => undefined); }}>{del ? 'Tocca ancora per eliminare' : 'Elimina obiettivo'}</button>}
      </form>
    </Sheet>
  );
}
