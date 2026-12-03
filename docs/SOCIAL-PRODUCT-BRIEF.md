# K Scorm: brief di prodotto per la comunicazione social

Documento per un agente AI che scrive post (LinkedIn, Instagram, X, Facebook, YouTube Shorts, newsletter). Contiene cosa fa il prodotto, come funziona, quali numeri si possono citare e cosa non si deve dire.

Tutte le affermazioni nella sezione 3 e 4 sono verificate sul codice a novembre 2026. Quelle nella sezione 8 sono vietate o richiedono conferma umana.

---

## 1. Istruzioni per l'agente

**Obiettivo dei post:** fare scoprire che oggi un corso e-learning professionale si può produrre in una frazione del tempo e del costo tradizionali, senza perdere il controllo editoriale.

**Tono richiesto:** d'impatto, diretto, con ganci forti e frasi brevi. Il "sensazionalistico" si ottiene con contrasto, specificità e immagini concrete, non con numeri o promesse inventate. Un post che esagera e poi viene smentito da un cliente danneggia il brand.

**Regole fisse**
1. Usa solo fatti della sezione 3 e 4. Se un numero non c'è, non inventarlo.
2. Non nominare mai il fornitore dei video con avatar né altri fornitori tecnici (vedi sezione 8).
3. Non citare costi in dollari né margini. Il cliente vede solo crediti.
4. Mantieni sempre il messaggio "l'AI genera, l'umano approva". Non scrivere che il corso si pubblica senza revisione.
5. Lingua di default: italiano. Per LinkedIn: 1 gancio, 3-6 righe corte, 1 call to action, massimo 3 hashtag.
6. Non promettere date di funzioni non elencate qui.

**Struttura consigliata di un post**
- Gancio (una riga che ferma lo scroll).
- Il problema, con una scena concreta.
- La soluzione, con 1 o 2 funzioni specifiche.
- Una prova (un numero o un dettaglio verificabile).
- Call to action.

---

## 2. Cos'è

K Scorm è una piattaforma SaaS multi-azienda che genera corsi e-learning completi con l'intelligenza artificiale e li esporta come pacchetti SCORM, importabili nei principali LMS aziendali. Fa parte della famiglia di prodotti Knowkube (K Scorm, K Live, K Manager, K Dataroom), con login unico e un wallet di crediti condiviso.

Nell'interfaccia l'intestazione riporta il marchio **K Coach**. Il nome da usare nei post va deciso dal marketing (vedi sezione 9).

**Per chi è:** aziende, enti di formazione, società sportive e chiunque debba formare persone su normative, procedure, onboarding, compliance, soft skill.

**Il problema che risolve:** produrre un corso SCORM richiede settimane tra autori, grafici, video e revisioni. I contenuti invecchiano, le versioni si moltiplicano, il materiale esistente (PDF, registrazioni, slide) resta inutilizzato.

---

## 3. Funzionalità di prodotto

### 3.1 Generazione del corso
- Si parte da un **brief** (titolo, obiettivi, pubblico, livello, durata, tono) oppure da materiale esistente.
- **Generazione automatica in un clic:** dopo il preventivo, il sistema costruisce struttura, contenuti, test, copertina ed extra. Il lavoro riprende da dove si è fermato se si interrompe. Si può annullare, e c'è una schermata di avanzamento animata.
- **Preventivo garantito prima di partire:** il cliente vede il costo in crediti prima di generare e oltre il preventivo serve una conferma. Con saldo insufficiente la generazione non parte.
- **Revisione facoltativa della struttura** prima dei contenuti.
- Il modello linguistico gira su Amazon Bedrock, dietro un'astrazione che evita il vincolo a un solo fornitore.

### 3.2 Quattro formati di corso
| Formato | Cos'è | Durata tipica |
|---|---|---|
| **Pillole** | Micro-lezioni lineari: gancio video, concetto, verifica rapida, riepilogo | 2-4 minuti |
| **Pillole interattive** | Stile libro-game: scene brevi, l'utente sceglie, ogni scelta ha una conseguenza con punteggio e porta a una scena diversa | brevi |
| **Video-lezione** | Un video portante con pannello interattivo laterale, trascrizione che segue il parlato, verifiche intermedie | 8-15 minuti |
| **Completo** | Testo, immagini, schemi, widget interattivi, quiz | 3-7 minuti di lettura più interazioni |

I formati si basano sul **richiamo attivo distribuito**: micro-domande durante il contenuto e non solo a fine corso, perché si ricorda meglio.

### 3.3 Video con avatar
- **Avatar del catalogo:** presentatori virtuali che parlano il copione del corso.
- **Digital twin:** il cliente registra un breve video di sé **direttamente dal browser**, con un **gobbo** (testo da leggere a schermo) e una fase di revisione. Poi il proprio gemello digitale presenta i corsi. La creazione richiede un **consenso esplicito**.
- Le **voci** possono essere cambiate e si può definire un **glossario di pronuncia** per nomi e sigle. Le clip interessate si rigenerano senza rifare tutto.

### 3.4 Dalle slide al video, in automatico
- Si carica un **PDF di slide**.
- Il sistema legge ogni pagina, **scrive un copione per slide** confrontandolo con la knowledge del cliente (segnala contraddizioni e argomenti non coperti), genera le clip dell'avatar e **monta il video finale**.
- Il copione è **modificabile dopo la generazione**. Più modifiche si applicano in blocco con un solo preventivo.
- **Regia per slide:** layout presentatore, affiancato, focus o discreto. L'avatar si ridimensiona, cambia forma, bordo e ombra, con anteprima dal vivo. Le transizioni sono animate e i colori vengono dal brand.
- **Copertina e schermata finale** personalizzabili. **Sottotitoli** attivabili dal player e trascrizione.
- Un modulo per sezione, ciascuno con video, riepilogo e quiz, più un test finale.
- Aggiornare il PDF o cambiare avatar non obbliga a rifare tutto: si **rimonta** il video.
- I video si possono produrre anche **senza un corso**, nella libreria video, con download e player.

### 3.5 Dal video registrato al corso
- Si carica un **video già esistente** (webinar, lezione registrata, intervento). Il sistema lo trascrive, lo usa come capitolo del corso, scrive il copione per video e monta il corso con il video al posto della slide.
- Il caricamento avviene **a pezzi con ripresa automatica**, quindi regge file grandi e connessioni instabili.
- Video oltre il Full HD (1080p) vengono rifiutati con un messaggio chiaro.

### 3.6 Cartoon animati generati da codice (pillole)
- Mini-video animati con **voce narrante sintetica sincronizzata parola per parola** e sottotitoli in stile karaoke.
- Sono prodotti **per programma**, con grafica vettoriale nitida e costo di pochi centesimi a scena, invece dei modelli di video generativo, molto più costosi.
- Componenti animati: testi che appaiono, elenchi, diagrammi a catena, statistiche con icona, frecce di flusso, schede di sezione.

### 3.7 Knowledge base e RAG
- Il corso si basa sui **documenti del cliente**, non su conoscenza generica: documenti, sottotitoli (SRT/VTT), RTF, trascrizioni JSON (da Amazon Transcribe) e **feed RSS**.
- La knowledge può essere **aziendale** (per tutti i corsi) o **specifica del corso**.
- Il sistema può **strutturare la knowledge** da documenti e trascrizioni.
- Le fonti sono citate e possono essere confrontate con i copioni.

### 3.8 Interazioni e quiz
**12 tipi di blocchi didattici:** testo ricco, flashcard, fisarmonica e tab, timeline, drag and drop (abbinamento e riordino), clic per rivelare, scenario a bivi, hotspot su immagine, carosello a passi, classificazione in categorie, checkpoint video.

**7 tipi di domanda nei test:** scelta singola, scelta multipla, vero/falso, abbinamento, riordino, completamento di frasi, domande su blocchi interattivi.

Nei test: soglia di superamento, test intermedi per modulo e test finale, feedback per domanda, **risposte mescolate** per evitare che l'ordine riveli la soluzione. Il pulsante Avanti si sblocca solo dopo il superamento, così si garantisce che le persone abbiano davvero completato il percorso.

Le domande generate vengono controllate automaticamente (per esempio, una scelta singola deve avere una sola risposta giusta). Se non passano, vengono rigenerate.

### 3.9 Chiedi al corso (assistente dentro il pacchetto)
Ogni pacchetto esportato può includere un assistente di ricerca che risponde sulle domande del corso e porta alla lezione giusta. Funziona **offline dentro l'LMS**, senza chiamare servizi esterni e senza inviare dati fuori. Può usare un modello di ricerca semantica incluso nel pacchetto.

### 3.10 Brand e personalizzazione
- Più **brand** per azienda: logo, colori, font. Il corso e il pacchetto usano il tema scelto, con un brand predefinito.
- Copertina del corso e dei moduli generate o scelte da immagini stock.
- **Docente** del corso con nome e ruolo in testata.
- Un'anteprima nell'editor che rispecchia l'export. Il motore di rendering è condiviso, quindi ciò che si vede è ciò che si esporta.

### 3.11 Revisione umana (human-in-the-loop)
- Ogni contenuto ha uno stato editoriale (bozza, approvato). L'export standard richiede l'approvazione.
- Citazioni delle fonti, audit di azioni (chi, cosa, quando) e ruoli (proprietario, amministratore, editor, lettore).

### 3.12 Export SCORM
- **SCORM 2004 4th Edition** (primario) e **SCORM 1.2**.
- Un solo file `.zip`, **autonomo e funzionante offline** nell'LMS.
- Comunica con l'LMS per completamento, superamento, punteggio e ripresa dal punto in cui si era rimasti.
- Il manifest viene validato prima dell'export. Il contenuto HTML viene sanificato contro XSS.
- Pacchetti versionati e scaricabili, per azienda, corso e brand.
- Progettato per i principali LMS aziendali (obiettivo di compatibilità dichiarato nei requisiti: Moodle, Cornerstone, SuccessFactors, Docebo). Vedi sezione 8 per come formularlo.

### 3.13 Account, crediti e collaborazione
- **Multi-azienda** con separazione dei dati per azienda.
- **Wallet a crediti:** ogni generazione riserva crediti e addebita il costo reale. Ricarica con carta. Esiste anche un **wallet personale** per chi si registra da solo.
- **Registrazione pubblica** con protezioni anti-bot.
- **Login unico** d'ecosistema Knowkube. Inviti utenti.
- **Corsi organizzati in cartelle** e tab, con autore visibile.

---

## 4. Funzionalità tecniche (per post rivolti a CTO, IT, L&D tecnici)

- **Architettura:** monorepo TypeScript. Backend NestJS, frontend Next.js, database PostgreSQL con pgvector.
- **AI:** Amazon Bedrock per modelli linguistici ed embeddings, dietro interfacce astratte (LLM, embeddings, vector store, storage, coda job). Cambiare fornitore non richiede toccare la logica di dominio.
- **Residenza dei dati:** infrastruttura primaria in **UE (Irlanda, eu-west-1)**, scelta per il GDPR.
- **Sicurezza:** cifratura a riposo e in transito, URL firmati a scadenza per file e pacchetti, sanificazione degli input e dell'HTML, isolamento per tenant (con sicurezza a livello di riga nel database).
- **Video:** rendering con Remotion, anche su AWS Lambda per il montaggio. Trascrizione con Amazon Transcribe. Voce di sintesi con Amazon Polly.
- **Job lunghi:** ripresa dopo interruzione, anche durante un deploy.
- **Contratti condivisi:** schemi Zod per corsi, blocchi, domande e video. Ogni output dell'AI viene **validato** e corretto prima di essere salvato.
- **Un solo renderer** per anteprima ed export: niente divergenze tra ciò che l'autore vede e ciò che arriva nell'LMS.
- **Osservabilità:** log strutturati con correlation id, tracciamento del consumo per azienda, audit.
- **Integrazione d'ecosistema:** autenticazione OIDC centralizzata, entitlement e wallet governati da un servizio unico (Manager), provisioning al primo accesso.

---

## 5. Numeri e fatti citabili

| Fatto | Valore |
|---|---|
| Durata di una pillola | 2-4 minuti |
| Durata di una video-lezione | 8-15 minuti |
| Formati di corso | 4 |
| Tipi di blocco interattivo | 12 |
| Tipi di domanda | 7 |
| Profili SCORM | 2 (2004 4th Edition e 1.2) |
| Soglia di superamento predefinita dei test | 80% |
| Regione dati | UE (Irlanda) |
| Cartoon da codice | "pochi centesimi a scena" (usare solo questa formula) |

Per i confronti tempo/costo rispetto a un corso tradizionale servono dati reali di un cliente. Finché non ci sono, usare formule qualitative ("da settimane a ore" è un'ipotesi da confermare, non scriverla come fatto).

---

## 6. Messaggi chiave

1. **Dal materiale che hai già al corso pronto.** PDF, webinar registrati e documenti diventano corsi.
2. **Il tuo volto, i tuoi corsi.** Il digital twin presenta al posto tuo, con il tuo consenso.
3. **Non è un generatore a caso.** Il corso nasce dalla knowledge del cliente, con fonti e revisione umana.
4. **Funziona dove già lavori.** SCORM standard, offline, sul tuo LMS.
5. **Prezzo chiaro prima di iniziare.** Preventivo in crediti, nessuna sorpresa.
6. **Imparare davvero, non solo cliccare.** Richiamo attivo, test con soglia, avanzamento condizionato al superamento.

---

## 7. Esempi di ganci (da adattare)

- "Hai 40 slide e nessun tempo per girare un video. Caricale: ogni slide ha il suo copione e un presentatore."
- "Il tuo ultimo webinar dorme su un server. Può diventare un corso SCORM con quiz e punteggio."
- "Registri te stesso una volta. Poi il tuo gemello digitale presenta ogni corso al posto tuo."
- "Un corso di compliance che nessuno finisce. Uno che non ti fa avanzare finché non hai capito."
- "L'AI scrive. Tu approvi. Niente esce senza il tuo ok."
- "Il pacchetto SCORM che si porta dietro l'assistente: chiedi al corso, risponde, anche offline."
- "Quiz in cui l'ordine delle risposte non ti regala la soluzione."

---

## 8. Cosa NON dire

1. **Fornitori tecnici di video con avatar:** non nominarli. Il prodotto li omette di proposito. Dire "avatar" e "digital twin".
2. **Costi in dollari, margini, prezzi per minuto in valuta:** il cliente vede solo crediti.
3. **"Senza revisione umana", "pubblica in automatico":** falso. Il flusso prevede approvazione.
4. **"Certificato per Moodle/Docebo/…":** non c'è una certificazione. Dire "pacchetti SCORM standard, progettati per i principali LMS" e invitare a una prova sul proprio LMS.
5. **"Conforme GDPR garantito":** dire solo "dati ospitati in UE".
6. **Numeri di lingue supportate:** non c'è un elenco fisso verificato. Dire "corsi in italiano" o "anche in altre lingue" solo dopo conferma.
7. **Tempi di generazione precisi** (es. "in 5 minuti"): dipendono da formato e durata. Evitarli.
8. **Clienti, loghi e casi studio** non elencati qui: non inventarli. Il corso "Child Safeguarding" per una società sportiva è un uso interno, non un caso pubblicabile senza autorizzazione.
9. **Funzioni future:** non promettere nulla che non sia nella sezione 3.
10. **Digital twin senza consenso:** non suggerire mai di clonare terzi. Il consenso è parte del prodotto e va raccontato come un punto di forza.

---

## 9. Da confermare con il marketing prima di pubblicare

- Nome pubblico: K Scorm o K Coach.
- Livelli di piano e prezzi pubblici (qui non indicati).
- Disponibilità dell'avatar e del digital twin per tutte le aziende. L'accesso ai digital twin ha un numero massimo di posti.
- Casi cliente pubblicabili e metriche reali di risparmio.
- Link e call to action ufficiali (demo, prova gratuita, sito).
- Eventuali lingue da promuovere.

---

## 10. Formati di post

**LinkedIn (professionale)**
> Gancio.
> Problema in una riga.
> Cosa cambia, con 1-2 funzioni.
> Prova concreta.
> CTA. #elearning #SCORM #AI

**Instagram / Reels / Shorts (script 20-30 s)**
> 0-3 s: gancio sul problema.
> 3-20 s: demo visiva (PDF in ingresso, avatar che parla, quiz).
> 20-30 s: promessa e CTA.

**X (breve)**
> Una funzione, un beneficio, un link.

**Newsletter**
> Un caso d'uso in 150 parole, con un passo per passo (carica il PDF, rivedi i copioni, scegli l'avatar, esporta lo SCORM).

**Serie consigliate:** un post per formato di corso; "dal PDF al corso"; "i tuoi video diventano corsi"; "dietro le quinte della sicurezza dei dati"; "quiz fatti bene".
