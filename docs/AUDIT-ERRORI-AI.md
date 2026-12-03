# Audit: errori delle generazioni AI e avatar HeyGen

Data: 3 dicembre 2026. Codice: `main` a `beb9211`. Solo lettura: nessuna modifica al codice.
Il report parte dai punti letti nel codice. Quelli che ho riletto di persona sono marcati **(verificato)**; gli altri vengono dall'analisi dei sub-agent e vanno controllati prima di correggere.

## 1. Cosa decide la priorità

Un cliente in test non deve restare bloccato. Un blocco è insuperabile quando succede una di queste cose:

1. Lo stato resta «in elaborazione» per sempre e non c'è un pulsante per ripartire.
2. L'errore è muto («Internal server error») e l'utente non sa cosa fare.
3. Un tentativo ripetuto non può riuscire (errore permanente) o costa due volte.

## 2. Bloccanti per un cliente in test (P0)

| # | Problema | Dove | Cosa vede il cliente | Fix |
|---|---|---|---|---|
| P0-1 | **Nessun filtro globale degli errori.** Gli errori degli adapter (`ProviderUnavailableError`, `UnsupportedFormatError`, …) escono come 500 «Internal server error». La causa vera (throttling, prompt troppo lungo, filtro contenuti, voce non valida) resta solo nei log. **(verificato)**: nessun `@Catch` né `useGlobalFilters` in `apps/api/src`. | `packages/domain/src/errors.ts`, tutti i controller | `API 500: {"statusCode":500,"message":"Internal server error"}` | Aggiungere `kind` agli errori degli adapter (`rate_limited`, `too_long`, `content_filtered`, `access_denied`, `timeout`, `bad_input`) e un filtro globale che li trasforma in 429/503/422 con un testo italiano che dice cosa fare. |
| P0-2 | **Narrazione della lezione senza spezzare il testo.** `generateLessonNarration` chiama `synthesize` con tutto il testo; `synthesize` di Polly non lo spezza (lo fa solo `synthesizeWithMarks`). Oltre ~3.000 caratteri Polly rifiuta. **(verificato)** | `media.service.ts:484`, `polly-speech-provider.ts:93` | 500 muto su quasi ogni lezione normale | Usare lo stesso spezzettamento di `synthesizeWithMarks` e unire gli MP3. |
| P0-3 | **Upload video: se l'avvio della trascrizione fallisce, resta «in elaborazione» per sempre.** Il `catch` lascia `jobRef` vuoto, poi il codice imposta `transcriptStatus='processing'` e non parte nessun polling. Il recupero al riavvio richiede un `jobRef`, quindi non lo riprende. **(verificato)** | `media.service.ts:~575-603` | Spinner infinito sulla trascrizione | Nel `catch` scrivere `failed` con il messaggio tradotto; non scrivere mai `processing` senza `jobRef`. |
| P0-4 | **Scene cartoon (pillole) dopo un riavvio dell'API.** Il recupero all'avvio riprende solo i video HeyGen e le trascrizioni, non le scene cartoon. Il provider Remotion tiene i job solo in memoria. La scena resta `processing`, non viene ripresa e non si può rigenerare (esclusa dai candidati). La riserva crediti resta appesa. **(verificato)** | `media.service.ts:617-657`, `:1906`, `:1940` | Pillola «in generazione» per sempre; deploy durante una generazione = blocco | Salvare la riserva sulla scena; all'avvio segnare `failed` («Interrotto da un riavvio: riprova») le scene `processing` rimaste senza lavoro attivo e rilasciare la riserva. |
| P0-5 | **Knowledge strutturata: dopo un riavvio il documento resta `PROCESSING` per sempre**, con la riserva persa. Nessun recupero (podcast e social lo hanno, questo no). **(verificato)** | `knowledge-structure.service.ts:~121-150` | Documento con spinner infinito | Salvare riserva e lease sul documento; recupero all'avvio come nei podcast. |
| P0-6 | **PDF scansionati: il documento risulta `READY` con 0 pezzi**, senza avviso. Il corso poi non usa mai quel documento. **(verificato)**: `chunks.length === 0` porta a `markReady`; il lettore PDF non controlla il testo vuoto. In più la scheda del documento non mostra `doc.error`. | `ingestion.service.ts:81-84`, `pdf-extractor.ts`, `knowledge-doc-card.tsx` | «Pronto» ma inutilizzabile | Testo estratto vuoto = `FAILED` con «Nessun testo leggibile (PDF scansionato?). Carica una versione con testo». Mostrare l'errore nella scheda e nascondere «Riprocessa» per errori permanenti. |
| P0-7 | **Errori passeggeri trattati come definitivi (con doppia spesa dal fornitore).** `fetchJob` di HeyGen restituisce `failed` per qualunque errore di rete, 429 o 5xx. **(verificato)** Il video continua e HeyGen lo fattura, ma il cliente lo vede fallito e rigenerando paga di nuovo. Nelle clip delle slide il tentativo successivo azzera `jobRef` e parte un job nuovo (anche dopo un timeout). Stesso schema per Transcribe e per il polling del render su Lambda. | `heygen-provider.ts:354-368`, `slide-clips.service.ts:~461-476`, `transcribe-provider.ts`, `render-lambda.ts:~100-113` | «Generazione fallita», poi un secondo addebito | `fetchJob` deve distinguere «transitorio» (ritenta con attesa) da «fallito davvero». Non scartare il `jobRef` sui timeout. |
| P0-8 | **Generazioni lunghe in una sola richiesta, senza timeout.** Immagini e narrazione girano dentro la richiesta HTTP; il browser non ha timeout; dietro un proxy aziendale o l'ALB (~60 s) arriva un 504 mentre il server finisce e addebita. Il web mostra errori grezzi (`API 500: {...}`, `Failed to fetch`), in 4 varianti diverse. | `http-client.ts:85-113`, `course-builder.tsx:1167-1175` | Errore, ritenta, doppia spesa | Un solo `ApiError` + `userMessage()` in italiano per rete assente, 401, 402, 408, 413, 429, 5xx. Timeout con messaggio «controlla tra poco i contenuti prima di rifare». Le operazioni lunghe vanno su job con polling (già così per i corsi). |

## 3. Importanti (P1)

**Adattatore LLM Bedrock** (`bedrock-llm-provider.ts`)
- Tutti gli errori AWS diventano «Provider non disponibile: bedrock» **(verificato)**: contesto troppo lungo, throttling, accesso negato e filtro contenuti sono indistinguibili.
- Nessun timeout e nessuna attesa/riprova nostra: dopo i 3 tentativi dell'SDK una raffica di richieste fallisce. Una chiamata sospesa tiene il job in `RUNNING`.
- `stopReason` non viene controllato dall'adattatore: un output troncato dal limite di token passa come JSON. Solo alcuni chiamanti lo controllano.

**Generazione corso** (`generation.service.ts`)
- L'outline non ha tentativi né controllo del troncamento (righe ~588-598).
- Throttling e provider non disponibile non vengono ritentati (righe ~1283-1286).
- `recoverStaleJobs` gira solo all'avvio: un job sospeso resta `RUNNING` finché non riavvii.
- Dopo un errore `executeJob` chiude l'addebito e rilancia: se la coda riconsegna il messaggio, il job riparte senza riserva.
- Quiz e immagini automatici falliscono in silenzio (solo log): il corso esce senza e il cliente non lo sa.

**Podcast, social, slide, video spec, RSS**
- `JSON.parse` senza controllo del troncamento e senza un secondo tentativo: podcast (copione), social (`callLlm`), proposta sezioni e riepiloghi delle slide, RSS. L'utente vede «Unexpected end of JSON input».
- Input non limitati: elenco slide e knowledge nel prompt delle slide, deck senza tetto sul numero di slide.
- `video-spec.generator`: se l'output è troncato, la «riparazione» rimanda lo stesso testo con lo stesso limite.

**Video e voce**
- `applyVideoGenResult` salva `ready` e toglie la riserva prima di registrare consumo e addebito; se uno dei due fallisce, la riserva resta appesa e lo stato diventa `failed` pur con il video salvato (`media.service.ts:~1541-1670`).
- Il messaggio degli errori cartoon non viene tradotto (compaiono «Render Lambda fallito: …», «job sconosciuto») e per le scene di pillola l'interfaccia non mostra il motivo, solo «Clip da generare».
- Render in-process senza timeout; il provider cartoon non svuota mai la mappa `jobs` (MP4 in memoria).
- Il polling cartoon (20 min) può scadere prima della fine di LLM + voce + immagini + render. Timeout Lambda 300 s e memoria non hanno messaggi dedicati.
- «Rigenera trascrizione» manda sempre `video/mp4`, anche per file WebM.
- Download del video generato senza timeout né limite.
- `describeVideoGenError`: qualunque messaggio con «limit» diventa «Limite del servizio video raggiunto», anche per file troppo grandi; non distingue crediti finiti da limite di piano.
- I messaggi di quota dicono «passa a un piano a pagamento» e «alza CARTOON_VIDEO_MONTHLY_QUOTA» (nome di variabile interna) a un cliente.

**Immagini**
- Il filtro dei contenuti di Stability scatta su temi sensibili (sicurezza, salute): oggi l'utente non sa perché. I `warnings` ci sono nella risposta ma il web li ignora. Il prompt non viene troncato.
- Foto stock (Pexels): errori come `Error` nudi, quindi 500 muto; 429 senza messaggio.

**Knowledge / import**
- Embedding sequenziali, senza limite di token per pezzo e senza attesa sul throttling: un errore a metà butta il lavoro.
- Il limite del file si controlla dopo averlo letto tutto in memoria.

**Interfaccia**
- Polling senza tetto: job, documenti, podcast e avatar `pending_consent` interrogano il server per sempre se lo stato non cambia, e continuano anche con l'API giù.
- Le schermate di errore non mostrano un riferimento da dare all'assistenza.

## 4. Meno urgenti (P2)

Metering con `void` (volutamente non bloccante); l'avvio legge tutte le lezioni di tutti i tenant per ritrovare i job in sospeso; lingue senza voce dedicata usano una voce inglese senza avviso; `recover()` del social rilascia anche i formati già resi (a favore del cliente).

## 5. Cosa regge già

Riserva e rilascio dei crediti sui flussi principali; recupero all'avvio con lease per podcast, social, clip e montaggio delle slide; tentativi di qualità (3) su lezioni e quiz; pulsanti «Riprova» per clip, montaggio, trascrizione, audio podcast e video social.

## 6. Avatar personali per un utente nuovo: stato reale

### Account HeyGen (letto con una chiamata di sola lettura, 3 dic 2026)
- Fatturazione **a portafoglio** (pay-as-you-go), saldo **50,82 USD**, **ricarica automatica spenta**.
- 1 solo avatar privato nell'account.
- Conseguenze: il saldo è **unico per tutti i clienti**. Se finisce, ogni funzione HeyGen fallisce per tutti con un errore che il cliente legge come «Limite del servizio video raggiunto». Il pay-as-you-go ha **10 lavori contemporanei** (oltre: 429 con `Retry-After`), che il codice oggi non gestisce con attesa.
- Non sono verificabili dal codice né dalla chiamata: quanti **posti per digital twin** ha l'account (l'errore è già riconosciuto: «avatar group slot» / «verified avatar») e se il portafoglio API li concede.

### Cosa può fare oggi un utente nuovo (tenant cliente)
- **Avatar da foto** (JPG/PNG, max 32 MB) e **da descrizione**: sì, ma solo se ADMIN o OWNER. Costo una tantum (foto ~1,32 USD al fornitore), crediti prenotati prima e rilasciati se HeyGen rifiuta. Resta privato del suo tenant.
- **Digital twin**: **no**. Il server risponde 403 e la pagina non mostra l'opzione; è riservato al tenant `knowkube`.
- Avatar stock del catalogo: sì, per tutti.
- Un membro non ADMIN non può creare avatar, solo usare quelli condivisi.

### Cosa non promettere
1. **Il digital twin ai clienti.** Oggi è bloccato, e la guida in-app («Avatar e voci») lo presenta invece come disponibile a tutti.
2. **I tempi** («pochi minuti», «qualche minuto» per addestramento e consenso): non garantiti.
3. **Qualunque numero di avatar**: i posti dell'account sono limitati e condivisi.
4. **Il formato MOV per il twin.** La documentazione HeyGen elenca solo MP4 e WebM, durata 15-600 s, lato lungo 640-4096 px, una sola persona sempre in quadro. Il nostro server accetta anche MOV e non controlla durata né risoluzione: il rifiuto arriva da HeyGen come errore generico, dopo aver caricato il file.
5. **Rimborsi:** se l'addestramento fallisce o il consenso viene rifiutato, il costo di creazione resta addebitato; non c'è un nuovo tentativo automatico, si ricrea l'avatar e si ricarica il video.
6. **Quota di video:** `HEYGEN_MONTHLY_QUOTA` (default 30 per tenant in `infra/variables.tf`; 3 se la variabile manca) limita i video avatar, non la creazione degli avatar. Quando si esaurisce il messaggio dice «passa a un piano a pagamento», che per un cliente in test è fuorviante.

Nota: `corso_juve/Elisa - Child.mov` pesa **5,1 GB**: va ridotto (circa 2 minuti, MP4, sotto i 150 MB) prima di qualunque prova di twin.

### Correzioni proposte per gli avatar
- Testi: nella guida e nella pagina Avatar togliere il digital twin e le promesse di tempo dove l'utente non può farlo; dire chi può creare cosa.
- Validare prima dell'invio: formato (solo MP4/WebM), peso, e durata/risoluzione nel browser per il twin.
- Errori: `describeVideoGenError` deve distinguere crediti del portafoglio finiti, limite di posti, file non valido e limite di richieste contemporanee (con attesa e nuovo tentativo).
- Avviso interno (non al cliente) quando il saldo HeyGen scende sotto una soglia, e ricarica automatica attiva per la fase di test.
- Se si decide di aprire il twin a un cliente: serve prima la conferma di HeyGen sul numero di posti e un flusso di consenso presidiato.

## 7. Piano proposto

1. **Fondamenta (P0-1, P0-8):** errori tipizzati negli adattatori, filtro globale, `ApiError` + messaggi italiani nel web, timeout.
2. **Blocchi che non si superano (P0-2…P0-6):** narrazione spezzata, trascrizione, scene cartoon e knowledge strutturata dopo un riavvio, PDF senza testo.
3. **Errori passeggeri e doppia spesa (P0-7):** attese e nuovi tentativi per HeyGen, Transcribe e Lambda; nessun `jobRef` scartato sui timeout.
4. **LLM (P1):** timeout e attese in Bedrock, controllo del troncamento, un secondo tentativo, limiti sugli input.
5. **Avatar:** testi, validazioni, messaggi.
6. Una prova controllata per ogni famiglia di errori (con provider simulati), poi gate e deploy.

## 8. Stato delle correzioni (branch `errori-ai`, non ancora in `main`)

Fatto e verificato (gate verde, migrazione 0065 provata su Postgres, test temporanei eliminati):
- **P0-1** errori dei provider con tipo e messaggio italiano, filtro globale (429/422/503/504 con `Retry-After`).
- **P0-2** narrazione lunga spezzata.
- **P0-3** trascrizione: avvio fallito = «non riuscita» con il motivo; «Rigenera trascrizione» rispetta WebM.
- **P0-4** scene cartoon appese dopo un riavvio: liberate dopo 30 minuti, crediti rilasciati, controllo ogni 10 minuti.
- **P0-5** knowledge strutturata: scadenza e riserva salvate (migrazione 0065), recupero dopo un riavvio.
- **P0-6** PDF senza testo = errore con istruzioni; l'errore compare nella scheda del documento.
- **P0-7** HeyGen, Transcribe e Lambda: errori passeggeri non fanno più fallire il lavoro; il job non viene scartato sui timeout.
- **P0-8** messaggio unico nel web (rete assente, timeout, 5xx, gateway), timeout delle richieste a 125 s.
- **P1 LLM** timeout e nuovi tentativi su Bedrock (testo e immagini), risposta troncata ritentata con più spazio (outline, podcast, social, sezioni slide, video spec), filtro contenuti riconosciuto, prompt immagini tagliato, deck e knowledge con tetto, messaggi di troncamento che dicono cosa fare.
- **P1 video** consumo/addebito che non rovesciano più un video salvato, download con timeout, messaggi Lambda comprensibili, messaggi di quota senza «piano a pagamento» né nomi di variabili.
- **Avatar** guida e pagina senza promesse sul twin, solo MP4/WebM, controllo di durata e risoluzione prima dell'invio.

Non ancora fatto (restano da decidere):
- Polling del web senza tetto di tempo (job, documenti, podcast, avatar in attesa di consenso).
- Render in-process senza timeout; mappa dei job cartoon mai svuotata.
- `recoverStaleJobs` dei corsi solo all'avvio; `executeJob` che rilancia dopo la chiusura dell'addebito.
- Embedding sequenziali e senza limite di token per pezzo.
- Foto stock (errori nudi), avvisi per quiz/immagini automatici falliti, `warnings` delle immagini ignorati dal web.
- Attesa e nuovo tentativo sul 429 di HeyGen all'avvio di un video (oggi si ritenta con pausa breve, massimo 3 volte).
