import { useState, type ChangeEvent } from 'react';
import type { Ctx } from '../App';
import { fromBackup, toBackup, toCsv, toPdf } from '../lib/export';
import { dayLabel, money, nowLocal, parseMoney } from '../lib/format';
import { isStandalone } from '../lib/share';
import { DEFAULT_SETTINGS } from '../lib/types';
import { Icon, Sheet, share } from '../ui';

export function Altro({ ctx }: { ctx: Ctx }) {
  const [sheet, setSheet] = useState<'guida' | 'limite' | null>(null);
  const [wipe, setWipe] = useState(false);
  const [pending, setPending] = useState<ReturnType<typeof fromBackup> | null>(null);
  const has = ctx.movs.length > 0;
  const read = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const b = fromBackup(await f.text());
      if (has) setPending(b);
      else { await ctx.restore(b.movs, b.settings); ctx.toast('Backup ripristinato'); }
    } catch { ctx.toast('Questo file non è un backup di Scoreboard.'); }
  };
  const item = (title: string, sub: string, fn: () => void, disabled = false) => (
    <button className="row" disabled={disabled} onClick={fn}><span className="grow"><b>{title}</b><small>{sub}</small></span><Icon name="next" /></button>
  );
  const last = ctx.settings.lastBackup;
  return (
    <>
      <h1 className="title">Altro</h1>
      {!isStandalone() && <p className="notice static">Per installarla: apri questa pagina in Safari, tocca Condividi, poi «Aggiungi alla schermata Home». Fallo prima di inserire i dati: l’app installata parte da un archivio suo.</p>}
      <section><h2>Inserimento</h2><div className="rows">
        {item('Importa', 'Da screenshot o dal file delle automazioni', ctx.openImport)}
        {item('Automazioni iPhone', 'Pulsante in Home e lettura delle notifiche', () => setSheet('guida'))}
        {item('Limite mensile', ctx.settings.limit === null ? 'Nessun limite sui versamenti' : `${money(ctx.settings.limit)} di versamenti al mese`, () => setSheet('limite'))}
      </div></section>
      <section><h2>Esporta</h2><div className="rows">
        {item('Tutti i movimenti in CSV', 'Si apre con Excel e Numeri', () => share(toCsv(ctx.movs), ctx), !has)}
        {item('Riepilogo completo in PDF', 'Totali, mesi e movimenti', () => share(toPdf(ctx.movs), ctx), !has)}
      </div></section>
      <section><h2>Backup</h2>
        <p className="hint">I dati esistono solo su questo telefono. Se elimini l’app spariscono: salva ogni tanto un backup su File.</p>
        <div className="rows">
          {item('Salva backup', last ? `Ultimo: ${dayLabel(last, true)}` : 'Mai fatto', () => share(toBackup(ctx.movs, ctx.settings), ctx, () => void ctx.setSettings({ lastBackup: nowLocal() })), !has)}
          <label className="row"><span className="grow"><b>Ripristina backup</b><small>Sostituisce i dati attuali</small></span><Icon name="next" /><input type="file" accept=".json,application/json" onChange={(e) => void read(e)} /></label>
          {pending && <div className="ask"><p>Sostituire {ctx.movs.length} movimenti con i {pending.movs.length} del backup?</p><button className="pill" onClick={() => setPending(null)}>Annulla</button><button className="pill win" onClick={() => void ctx.restore(pending.movs, pending.settings).then(() => { setPending(null); ctx.toast('Backup ripristinato'); })}>Sostituisci</button></div>}
        </div>
        {has && <button className="danger" onClick={() => { if (!wipe) return setWipe(true); void ctx.restore([], DEFAULT_SETTINGS).then(() => { setWipe(false); ctx.toast('Dati cancellati'); }); }}>{wipe ? 'Tocca ancora: non si può annullare' : 'Cancella tutti i dati'}</button>}
      </section>
      <p className="fine">Se il gioco pesa, il Telefono Verde dell’Istituto Superiore di Sanità è gratuito e anonimo: <a href="tel:800558822">800 558822</a>, da lunedì a venerdì, 10–16.</p>
      <p className="fine">Versione {__APP_VERSION__}. App personale, non collegata né affiliata a bet365.</p>
      {sheet === 'guida' && <Guida close={() => setSheet(null)} />}
      {sheet === 'limite' && <LimiteSheet ctx={ctx} close={() => setSheet(null)} />}
    </>
  );
}

function LimiteSheet({ ctx, close }: { ctx: Ctx; close: () => void }) {
  const [v, setV] = useState(ctx.settings.limit === null ? '' : (ctx.settings.limit / 100).toFixed(2).replace('.', ','));
  const [err, setErr] = useState(false);
  const save = () => {
    const c = parseMoney(v);
    if (c === null || c < 0) return setErr(true);
    void ctx.setSettings({ limit: c }).then(() => { ctx.toast('Limite salvato'); close(); });
  };
  return (
    <Sheet title="Limite mensile" close={close} footer={<>{err && <p className="err" role="alert">Scrivi un importo, per esempio 100.</p>}<button className="primary" onClick={save}>Salva limite</button></>}>
      <label>Versamenti massimi al mese<span className="euro"><input inputMode="decimal" placeholder="100,00" value={v} onChange={(e) => setV(e.target.value)} /></span></label>
      <p className="hint">L’app avvisa all’80% e prima di registrare un versamento che supera il limite. Non può bloccare il conto: per un blocco vero imposta anche il limite di deposito dentro bet365.</p>
      {ctx.settings.limit !== null && <button className="danger" onClick={() => void ctx.setSettings({ limit: null }).then(close)}>Togli il limite</button>}
    </Sheet>
  );
}

function Guida({ close }: { close: () => void }) {
  return (
    <Sheet title="Automazioni iPhone" close={close}>
      <div className="guide">
        <p>L’app Comandi Rapidi di Apple scrive ogni movimento in un file, <code>scoreboard.txt</code> in iCloud Drive. Ogni tanto apri Importa e scegli quel file: le voci già importate vengono saltate.</p>
        <h3>Pulsante in Home per versamenti e prelievi</h3>
        <p>Un tocco, scrivi l’importo, fatto: senza aprire Scoreboard.</p>
        <ol>
          <li>In Comandi Rapidi crea un comando e chiamalo «Versamento».</li>
          <li>Aggiungi «Richiedi input», tipo Numero, domanda «Quanto?».</li>
          <li>Aggiungi «Testo» e scrivi: <code>Data attuale | versamento | Input fornito</code>. «Data attuale» e «Input fornito» sono variabili: sceglile sopra la tastiera. Tocca «Data attuale» e imposta il formato ISO 8601 con l’ora.</li>
          <li>Aggiungi «Aggiungi a file di testo»: file <code>scoreboard.txt</code> in iCloud Drive, con «Crea nuova riga» attivo.</li>
          <li>Dal menu Condividi del comando scegli «Aggiungi alla schermata Home».</li>
        </ol>
        <p>Per i prelievi duplica il comando e scrivi <code>prelievo</code>.</p>
        <h3>Pulsante per le giocate</h3>
        <p>Stessi passi, con due domande (puntata e quota) e questo testo: <code>Data attuale | giocata | Puntata | Quota</code>. L’esito lo segni poi in Movimenti.</p>
        <h3>Lettura automatica delle notifiche</h3>
        <p>Serve iOS 27 e va provata: dipende da come la tua banca scrive le notifiche.</p>
        <ol>
          <li>In Comandi Rapidi apri Automazione, tocca +, scegli «Notifica» e poi l’app della banca o Wallet.</li>
          <li>Scegli «Esegui immediatamente», se compare.</li>
          <li>Aggiungi «Testo»: <code>Data attuale | notifica | Titolo Corpo</code>. Titolo e Corpo si prendono da «Input del comando».</li>
          <li>Aggiungi «Aggiungi a file di testo» come sopra.</li>
        </ol>
        <p>Scoreboard considera solo le notifiche che contengono «bet365» o «Hillside», la società che gestisce il sito. Tutte le altre vengono ignorate.</p>
      </div>
    </Sheet>
  );
}
