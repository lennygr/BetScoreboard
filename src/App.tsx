import { useCallback, useEffect, useMemo, useState } from 'react';
import { buildConto } from './lib/calc';
import * as db from './lib/db';
import { addMonths, monthName, monthOf, nowLocal } from './lib/format';
import { DEFAULT_SETTINGS, type Kind, type Movimento, type Settings } from './lib/types';
import { usePwaUpdate } from './lib/usePwaUpdate';
import { sample, sampleGoals } from './lib/sample';
import { Icon, type IconName } from './ui';
import { Riepilogo } from './screens/Riepilogo';
import { Movimenti } from './screens/Movimenti';
import { Analisi } from './screens/Analisi';
import { Altro } from './screens/Altro';
import { Obiettivi } from './screens/Obiettivi';
import { Editor } from './screens/Editor';
import { Importa } from './screens/Importa';
import { MeseSheet } from './screens/Mese';

export type Tab = 'riepilogo' | 'movimenti' | 'analisi' | 'obiettivi' | 'altro';
export interface Ctx {
  movs: Movimento[];
  conto: ReturnType<typeof buildConto>;
  settings: Settings;
  save: (list: Movimento[]) => Promise<void>;
  remove: (id: string) => Promise<void>;
  setSettings: (p: Partial<Settings>) => Promise<void>;
  restore: (movs: Movimento[], s: Settings) => Promise<void>;
  edit: (m: Movimento | { kind: Kind }) => void;
  openImport: () => void;
  openMonth: (ym: string) => void;
  toast: (s: string) => void;
}

const TABS: Array<[Tab, string, IconName]> = [['riepilogo', 'Riepilogo', 'chart'], ['movimenti', 'Movimenti', 'list'], ['analisi', 'Analisi', 'calendar'], ['obiettivi', 'Obiettivi', 'pig']];

export function App() {
  const [data, setData] = useState<{ movs: Movimento[]; settings: Settings } | null>(null);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<Tab>('riepilogo');
  const [editing, setEditing] = useState<Movimento | { kind: Kind } | null>(null);
  const [importing, setImporting] = useState(false);
  const [month, setMonth] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const { needRefresh, apply } = usePwaUpdate();

  useEffect(() => {
    db.load().then(setData, () => setFailed(true));
  }, []);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 3200);
    return () => clearTimeout(t);
  }, [msg]);
  useEffect(() => { window.scrollTo(0, 0); }, [tab]);

  const movs = data?.movs;
  const conto = useMemo(() => buildConto(movs ?? []), [movs]);

  const guard = useCallback(async (fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (e) {
      setMsg('Salvataggio non riuscito: controlla lo spazio libero sul telefono.');
      throw e;
    }
  }, []);

  if (failed) return <main className="empty"><h1>Archivio non disponibile</h1><p>Il browser blocca il salvataggio sul dispositivo. Esci dalla navigazione privata e riapri l’app.</p></main>;
  if (!data) return null;
  const { settings } = data;

  const ctx: Ctx = {
    movs: data.movs, conto, settings,
    save: (list) => guard(async () => {
      await db.putMovs(list);
      const ids = new Set(list.map((m) => m.id));
      setData((d) => d && { ...d, movs: [...d.movs.filter((m) => !ids.has(m.id)), ...list] });
    }),
    remove: (id) => guard(async () => {
      await db.delMov(id);
      setData((d) => d && { ...d, movs: d.movs.filter((m) => m.id !== id) });
    }),
    setSettings: (p) => guard(async () => {
      const s = { ...settings, ...p };
      await db.putSettings(s);
      setData((d) => d && { ...d, settings: s });
    }),
    restore: (m, s) => guard(async () => {
      await db.replaceAll(m, s);
      setData({ movs: m, settings: s });
    }),
    edit: (m) => { setMsg(null); setEditing(m); }, openImport: () => { setMsg(null); setImporting(true); }, openMonth: setMonth, toast: setMsg,
  };

  const prev = addMonths(monthOf(nowLocal()), -1);
  const summaryReady = settings.seenSummary !== prev && data.movs.some((m) => monthOf(m.date) === prev);

  return (
    <>
      {needRefresh && <button className="banner" onClick={() => void apply()}>È disponibile una nuova versione. <b>Aggiorna</b></button>}
      {settings.demo && <button className="banner" onClick={() => void ctx.restore([], DEFAULT_SETTINGS)}>Stai guardando dati inventati. <b>Cancellali e inizia</b></button>}
      {data.movs.length === 0 && tab !== 'altro' && tab !== 'obiettivi' ? (
        <main className="empty">
          <Gear on={false} go={setTab} />
          <svg viewBox="0 0 320 120" aria-hidden="true"><path d="M0 74H320" className="zero" /><path d="M0 74L44 96L88 74" className="ln loss" /><path d="M88 74L132 48L176 62L236 26L276 40L320 8" className="ln gain" /></svg>
          <h1>Scoreboard</h1>
          <p>Parti dal saldo che vedi adesso su bet365. Da lì ogni versamento, prelievo e giocata aggiorna il conto. I dati restano su questo telefono.</p>
          <button className="primary" onClick={() => setEditing({ kind: 'saldo' })}>Inserisci il saldo di oggi</button>
          <button className="ghost" onClick={() => setImporting(true)}>Importa da screenshot o file</button>
          <button className="link" onClick={() => void ctx.restore(sample(), { ...DEFAULT_SETTINGS, ...sampleGoals(), demo: true, limit: 10000 })}>Guarda un esempio con dati inventati</button>
        </main>
      ) : (
        <main>
          <Gear on={tab === 'altro'} go={setTab} />
          {tab === 'riepilogo' && <p className="brand">Scoreboard</p>}
          {tab === 'riepilogo' && summaryReady && (
            <button className="notice" onClick={() => { setMonth(prev); void ctx.setSettings({ seenSummary: prev }); }}>
              <Icon name="calendar" /><span>Il riepilogo di {monthName(prev, false)} è pronto</span><Icon name="next" />
            </button>
          )}
          {tab === 'riepilogo' && <Riepilogo ctx={ctx} seeAll={() => setTab('movimenti')} seeGoals={() => setTab('obiettivi')} />}
          {tab === 'obiettivi' && <Obiettivi ctx={ctx} />}
          {tab === 'movimenti' && <Movimenti ctx={ctx} />}
          {tab === 'analisi' && <Analisi ctx={ctx} />}
          {tab === 'altro' && <Altro ctx={ctx} />}
        </main>
      )}
      <nav className="tabs">
        {TABS.slice(0, 2).map((t) => <TabBtn key={t[0]} t={t} on={tab === t[0]} go={setTab} />)}
        <button className="plus" aria-label="Aggiungi movimento" onClick={() => ctx.edit({ kind: 'giocata' })}><Icon name="plus" /></button>
        {TABS.slice(2).map((t) => <TabBtn key={t[0]} t={t} on={tab === t[0]} go={setTab} />)}
      </nav>
      {month && <MeseSheet ctx={ctx} ym={month} close={() => setMonth(null)} />}
      {importing && <Importa ctx={ctx} close={() => setImporting(false)} />}
      {editing && <Editor key={'id' in editing ? editing.id : 'new'} ctx={ctx} initial={editing} close={() => setEditing(null)} />}
      <div className="toast" role="status" data-on={!!msg}>{msg}</div>
    </>
  );
}

function TabBtn({ t, on, go }: { t: [Tab, string, IconName]; on: boolean; go: (t: Tab) => void }) {
  return <button aria-current={on ? 'page' : undefined} onClick={() => go(t[0])}><Icon name={t[2]} /><span>{t[1]}</span></button>;
}

function Gear({ on, go }: { on: boolean; go: (t: Tab) => void }) {
  return <button className="iconbtn gear" aria-label="Altro" aria-current={on ? 'page' : undefined} onClick={() => go('altro')}><Icon name="gear" /></button>;
}
