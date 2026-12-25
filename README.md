# Scoreboard

Webapp per iPhone che tiene il conto di versamenti, prelievi, giocate e saldo. I dati restano sul dispositivo (IndexedDB): nessun server, nessun account, nessuna richiesta esterna. Non è collegata né affiliata a bet365.

## Comandi

- `npm ci` installa le dipendenze
- `npm run dev` avvia in locale
- `npm test` esegue i test su calcoli, importazione ed esportazioni
- `npm run build` crea `dist/`, pronta da pubblicare su qualsiasi hosting statico HTTPS

Con GitHub Pages attivo (Settings, Pages, Source: GitHub Actions) ogni push su `main` pubblica da solo. Su un repository privato Pages richiede un piano GitHub a pagamento.

## Come fa i conti

- Una giocata conta nel giorno in cui viene chiusa. Le puntate bonus non escono dal saldo.
- Un saldo rilevato riallinea il conto: la differenza rispetto al saldo calcolato conta come vinta o persa.
- Se il saldo è il primo movimento, vale come saldo iniziale.
- Verifica sempre vera: netto = prelevato + saldo + puntate aperte − versato − saldo iniziale.
