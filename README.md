# Riscontro

Riscontro è una web app in italiano per cercare notizie giudiziarie pubbliche su personaggi noti. Gestisce gli omonimi, collega gli articoli originali e mostra gli esiti e le date quando le fonti li documentano. Il sito si adatta a computer, tablet e smartphone.

## Prova in locale

Serve Node.js 24.

```sh
npm run dev
```

Apri `http://127.0.0.1:3000`. La modalità locale ascolta solo sul tuo computer. La ricerca richiede Internet e usa Wikipedia per identificare la persona.

## Salva il progetto su GitHub

Per un nuovo progetto, crea un repository vuoto su GitHub con il nome `riscontro`. Scegli la visibilità in base a chi deve poter accedere al codice. La disponibilità di GitHub Pages per i repository privati dipende dal piano GitHub. Dal terminale nella cartella del progetto, usa questi comandi sostituendo `TUO_UTENTE` con il tuo nome utente GitHub.

```sh
git remote add origin https://github.com/TUO_UTENTE/riscontro.git
git push -u origin main
```

Se hai copiato i file senza la cartella `.git`, esegui prima `git init -b main`, `git add .` e `git commit -m "Prima versione di Riscontro"`.

## Apri il sito con GitHub Pages

1. Estrai lo ZIP e carica il suo contenuto nella radice del repository sul branch `main`. Nella scheda **Code** di GitHub devi vedere `index.html`, `static/` e `worker/` allo stesso livello. Se usi **Add file → Upload files**, carica i file estratti e conferma con **Commit changes**.
2. In **Settings → Pages**, seleziona **Deploy from a branch**, poi `main` e `/ (root)`. Premi **Save**.
3. Attendi che il deployment di Pages in **Actions** sia completato. Apri l’indirizzo indicato in **Settings → Pages**. Per il repository `FFelluga/Anonime` è `https://ffelluga.github.io/Anonime/`.

Su GitHub Pages l’app cerca automaticamente tra le fonti pubbliche citate da Wikipedia. Nei risultati trovi anche due collegamenti per ampliare la ricerca su Google News in italiano e in inglese. La copertura dipende dalle fonti consultabili. Chi può accedere alla pagina può usare questa modalità.

## Pubblicazione con ricerca più ampia e accesso privato

Quando vuoi pubblicarlo, puoi collegare il repository privato a **Cloudflare Workers**. GitHub ospita il sorgente. Un Worker esegue le richieste di ricerca online dell’app.

1. In Cloudflare apri **Workers & Pages**, crea un Worker e scegli di importare un repository GitHub. Seleziona `riscontro` e il branch `main`.
2. Usa la radice del repository e imposta `npm run build` come comando di build e `npx wrangler deploy` come comando di deploy. Il file `wrangler.jsonc` punta all’output della build.
3. Nelle impostazioni del Worker, aggiungi il segreto di esecuzione `RISCONTRO_PASSWORD`. Scegli una password di almeno 16 caratteri. Il nome utente è `riscontro`. Puoi cambiarlo impostando la variabile `RISCONTRO_USER`.
4. Apri l’indirizzo HTTPS fornito da Cloudflare su un computer o su uno smartphone. Inserisci il nome utente e la password. L’app richiede l’accesso anche per le API di ricerca.

Il sito usa le fonti disponibili al momento della ricerca. Le segnalazioni si salvano nel browser in cui le invii.

- [Documentazione GitHub per impostare il branch di pubblicazione](https://docs.github.com/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
- [Documentazione Cloudflare per collegare un repository GitHub](https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/github-integration/)
- [Documentazione Cloudflare per i segreti del Worker](https://developers.cloudflare.com/workers/configuration/secrets/)
