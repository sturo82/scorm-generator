# Tasks — Social «Tormentone»

> **Stato (4 dicembre 2026):** fatto e provato in locale con i servizi veri (contesto Nest, DB locale, S3, Bedrock,
> HeyGen): copione dall'AI, 4 urli ElevenLabs con intensità crescente, immagini, video 9:16 di 23 s, copertina, testi
> con la firma. Premium ha ripiegato su Stable Image Core (accordo AWS non ancora attivo), addebito al prezzo normale.

- [ ] 0. Prerequisito AWS (titolare dell'account): metodo di pagamento valido per AWS Marketplace. L'accordo per
      Stable Image Ultra (us-west-2) è già richiesto e resta `PENDING` finché manca.
- [x] 1. Contratti: stile, scene urlo, master, `SocialJingleSpec`, viste e input.
- [x] 2. Prisma: colonne e migrazione `0069_social_jingle` (applicata al DB locale).
- [x] 3. Video: composizione `SocialJingle`, firma K.Coach, render locale e Lambda.
- [x] 4. API: config e provider premium; prompt e scrittura del copione; audio; immagini; render; preventivo; firma
      nei testi.
- [x] 5. Web: nuova uscita, copione, Premium, firma nel filone, client reale e mock.
- [x] 6. Verifica: typecheck e lint di contracts, video, api e web; test esistenti; una produzione reale in locale.
- [ ] 7. Rilascio (non automatico):
  - migrazione `0069_social_jingle` sul database di produzione;
  - ripubblicare il sito Remotion su Lambda (`npm run build -w @scorm/video && node scripts/remotion-lambda.mjs`) e
    aggiornare `CARTOON_LAMBDA_SERVE_URL` su App Runner: senza, il render del tormentone fallisce con «composition not
    found» (i classici continuano a funzionare);
  - facoltativo: `PREMIUM_IMAGE_MODEL_ID` (default Stable Image Ultra; vuoto per spegnere l'opzione).

Note:
- Il montaggio audio usa ffmpeg con i filtri `highpass`, `acompressor`, `loudnorm` e `libmp3lame` (presenti nell'immagine
  Docker dell'API). Il ffmpeg incluso in Remotion non basta.
- Corretto anche un difetto dei classici: con un brand la voce si rifaceva (e si pagava) a ogni generazione, perché il
  piano confrontava l'impronta della voce con quella del video.
