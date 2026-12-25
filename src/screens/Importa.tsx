import { useState, type ChangeEvent } from 'react';
import type { Ctx } from '../App';
import { dayLabel, dec, money } from '../lib/format';
import { parseScreenshot, parseShortcutFile, type Candidato } from '../lib/parse';
import { ESITO_LABEL, KIND_LABEL, type Movimento } from '../lib/types';
import { Icon, Sheet } from '../ui';
import { Editor } from './Editor';

type Item = Candidato & { on: boolean };
export function Importa({ ctx, close }: { ctx: Ctx; close: () => void }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [info, setInfo] = useState('');
  const [raw, setRaw] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const show = (c: Candidato[], i: string) => { setItems(c.map((x) => ({ ...x, on: !x.duplicate && x.dateFound }))); setInfo(i); };

  const shots = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = '';
    if (!files.length) return;
    setProgress(0);
    setInfo('');
    try {
      const { readScreenshots } = await import('../lib/ocr');
      const texts = await readScreenshots(files, setProgress);
      let known: Movimento[] = ctx.movs;
      const all: Candidato[] = [];
      for (const t of texts) {
        const c = parseScreenshot(t, known);
        all.push(...c);
        known = [...known, ...c.map((x) => x.mov)];
      }
      setRaw(texts.join('\n\n'));
      show(all, all.length ? 'Controlla ogni riga: la lettura può sbagliare cifre e date.' : 'Non ho riconosciuto movimenti. Prova uno screenshot intero dello storico, oppure inseriscili a mano.');
    } catch {
      setInfo('Lettura non riuscita. Riprova con uno screenshot in formato PNG o JPG.');
    } finally {
      setProgress(null);
    }
  };
  const file = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const r = parseShortcutFile(await f.text(), ctx.movs, ctx.settings.imported);
    const parts = [];
    if (r.already) parts.push(`${r.already} già importate`);
    if (r.ignored) parts.push(`${r.ignored} ignorate perché non riguardano bet365`);
    show(r.items, `${r.items.length ? 'Controlla e conferma.' : 'Nessuna voce nuova nel file.'}${parts.length ? ` Voci ${parts.join(', ')}.` : ''}`);
  };
  const chosen = items?.filter((i) => i.on) ?? [];
  const first = [...ctx.movs].sort((a, b) => (a.date < b.date ? -1 : 1))[0];
  const older = first?.kind === 'saldo' && chosen.some((i) => i.mov.date < first.date);
  const confirm = async () => {
    setBusy(true);
    try {
      await ctx.save(chosen.map((i) => i.mov));
      const keys = items!.flatMap((i) => (i.key && (i.on || i.duplicate) ? [i.key] : []));
      if (keys.length) await ctx.setSettings({ imported: [...ctx.settings.imported, ...keys] });
      ctx.toast(chosen.length === 1 ? '1 movimento importato' : `${chosen.length} movimenti importati`);
      close();
    } catch { setBusy(false); }
  };
  const patch = (i: number, p: Partial<Item>) => setItems((l) => l!.map((x, j) => (j === i ? { ...x, ...p } : x)));

  return (
    <>
      <Sheet title="Importa" close={close} footer={items?.length ? <button className="primary" disabled={!chosen.length || busy} onClick={() => void confirm()}>{chosen.length === 1 ? 'Importa 1 movimento' : `Importa ${chosen.length} movimenti`}</button> : undefined}>
        {progress !== null ? (
          <div className="reading" role="status"><p>Leggo lo screenshot sul telefono…</p><div className="track"><i style={{ width: `${Math.max(4, progress * 100)}%` }} /></div></div>
        ) : (
          !items?.length && <>
            <label className="action"><Icon name="image" /><span className="grow"><b>Screenshot</b><small>Dello storico di bet365: versamenti, prelievi o scommesse. Puoi sceglierne più di uno.</small></span><input type="file" accept="image/*" multiple onChange={(e) => void shots(e)} /></label>
            <label className="action"><Icon name="file" /><span className="grow"><b>File delle automazioni</b><small>scoreboard.txt, scritto da Comandi Rapidi in iCloud Drive. Le istruzioni sono in Altro, l’icona in alto a destra.</small></span><input type="file" accept=".txt,text/plain" onChange={(e) => void file(e)} /></label>
          </>
        )}
        {info && <p className="hint" role="status">{info}</p>}
        {older && <p className="hint warn">Alcune voci sono precedenti al saldo iniziale. Importa tutto lo storico, versamenti e prelievi compresi: se manca qualcosa, la differenza conta come vinta o persa.</p>}
        {items && items.length > 0 && <div className="rows">{items.map((i, n) => {
          const m = i.mov;
          return (
            <div className="cand" key={m.id}>
              <input type="checkbox" checked={i.on} aria-label="Includi" onChange={(e) => patch(n, { on: e.target.checked })} />
              <button className="grow" onClick={() => setEditing(n)}>
                <b>{m.kind === 'giocata' ? m.note || 'Giocata' : KIND_LABEL[m.kind]}</b>
                <small>{i.dateFound ? dayLabel(m.date, true) : 'Data non trovata'}{m.kind === 'giocata' ? `, ${ESITO_LABEL[m.status].toLowerCase()}${m.odds ? `, quota ${dec(m.odds)}` : ''}` : ''}</small>
                {i.duplicate && <small className="warn">Sembra già presente</small>}
              </button>
              <span className="num">{money(m.kind === 'giocata' ? m.stake : m.amount)}{m.kind === 'giocata' && m.ret > 0 && <small>incasso {money(m.ret)}</small>}</span>
            </div>
          );
        })}</div>}
        {raw && <details><summary>Testo letto</summary><pre>{raw}</pre></details>}
      </Sheet>
      {editing !== null && items && <Editor ctx={ctx} initial={items[editing]!.mov} close={() => setEditing(null)} onSave={(mov) => { patch(editing, { mov, on: true, dateFound: true }); setEditing(null); }} />}
    </>
  );
}
