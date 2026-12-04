# Design — Social «Tormentone»

## Dati
- `SocialPost.style` (`classic` | `jingle`, default `classic`) e `SocialPost.premium` (bool, default false).
- `SocialSeries.madeWith` (bool, default true).
- Migrazione `0069_social_jingle` (solo colonne con default: nessun dato toccato).

## Contratti (`packages/contracts`)
- `SocialStyle`. `SocialScene` + `shout` (bool) e `intensity` (1-4). `SocialMaster` + `shout { text, spoken }`,
  `ctaButton`, `ctaUrl`; massimo scene 8 → 12 (il classico resta a 8 nel prompt e nell'interfaccia).
- Le battute urlo sono scene come le altre: copioni, immagini per scena (`mediaKey`), rigenera/carica, copie e
  copertine funzionano senza percorsi nuovi.
- `SocialJingleSpec` (in `social-video.ts`): canvas, palette, brand, gancio, segmenti `{ kind: line|shout, startMs,
  endMs, media, onScreen, emphasis, level }`, `speechEndMs`, cta `{ line, button, url }`, `madeWith`.
  `socialJingleTimeline()` dà durata e fine del parlato. Parole dei sottotitoli a parte (solo le frasi).
- Viste: `SocialPostView.style/premium`, `SocialSeriesView.madeWith`, capacità `premiumImages`.

## Audio (API, `social-jingle-audio.ts`)
- Frasi: `synthesizeWithMarks` una per frase. Urli: `synthesize` con `voiceEngine: 'elevenlabs_v3'` e il tag
  dell'intensità (`[confident]`, `[excited]`, `[excited]` MAIUSCOLO, `[shouting]` con pausa).
- Montaggio con gli strumenti del podcast (`podcast-mix.ts`: decodifica a 24 kHz, taglio silenzi, `mixPcm` senza
  stanza, `masterToMp3` con loudnorm). Colpo e whoosh sintetizzati in codice (deterministici).
- Tempi: ogni frase riceve tanti tempi quante le parole del testo (se la voce ne dà un numero diverso si
  ridistribuiscono sulla durata); ogni urlo riceve i tempi delle sue parole sulla durata della clip. Così
  `audioMarks` resta un elenco di parole e i confini delle scene si ricalcolano dal numero di parole.

## Immagini
- Provider premium (`PREMIUM_IMAGE_PROVIDER`, Bedrock con `PREMIUM_IMAGE_MODEL_ID`, default Stable Image Ultra; vuoto
  = spento). Con `premium` si usa per tutte le immagini; se fallisce si ripiega sul modello normale.
- Urli: prompt fisso per intensità con il colore d'accento del brand (niente traduzione LLM).
- Addebito: `image_generation` con unità 3,5 per le immagini Premium riuscite.

## Video (`packages/video`)
- Composizione `SocialJingle` (dal pilota): misure in proporzione al lato corto, margini uguali, colori del brand,
  logo dell'urlo = logo per le immagini (o per il colore principale), firma K.Coach incorporata (data URL).
- `renderSocialJingle` / `renderSocialJingleOnLambda`. Su Lambda serve ripubblicare il sito
  (`node scripts/remotion-lambda.mjs`) e aggiornare `CARTOON_LAMBDA_SERVE_URL`.

## Impronte
- `videoHash` per i tormentoni include `premium` e `madeWith`; per i classici non cambia (nessun video esistente da
  rifare). La voce si rifà se cambiano testi, pronuncia o intensità (sono nel master).

## Interfaccia
- Nuova uscita: scelta Classico / Tormentone.
- Copione del tormentone: urlo (testo + pronuncia), battute con «Urlo» e intensità, pulsante e indirizzo.
- Video: casella «Immagini Premium» con il prezzo nel preventivo; nota sui link non cliccabili.
- Filone: casella «Firma "Creato con K.Coach" nei tormentoni».
