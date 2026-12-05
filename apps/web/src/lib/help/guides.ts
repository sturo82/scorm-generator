/**
 * Contenuto della Guida in-app. I testi seguono le etichette reali dell'interfaccia: quando
 * cambia un'etichetta, va aggiornata anche qui.
 *
 * Marcatori nei testi:
 *  - `**Etichetta**`   → nome di un pulsante, scheda o campo (si vede come "chip");
 *  - `__parola__`      → enfasi nel testo (grassetto);
 *  - `[[id|testo]]`    → rimando a un'altra guida.
 */
export type GuideIcon =
  | 'compass'
  | 'layers'
  | 'coins'
  | 'topic'
  | 'files'
  | 'slides'
  | 'video'
  | 'library'
  | 'podcast'
  | 'avatar'
  | 'reopen'
  | 'edit'
  | 'knowledge'
  | 'test'
  | 'script'
  | 'timeline'
  | 'director'
  | 'publish'
  | 'brand'
  | 'help';

export interface HelpStep {
  text: string;
  /** Spiegazione in più, sotto il passo. */
  detail?: string;
}

export type HelpBlock =
  | { kind: 'text'; text: string }
  | { kind: 'steps'; title?: string; items: HelpStep[] }
  | { kind: 'list'; title?: string; items: string[] }
  | { kind: 'table'; head: string[]; rows: string[][] }
  | { kind: 'callout'; tone: 'tip' | 'warn' | 'cost' | 'info'; title?: string; text: string };

export interface HelpGuide {
  id: string;
  category: string;
  title: string;
  /** Una frase: a cosa serve questa guida. */
  summary: string;
  icon: GuideIcon;
  /** Tempo indicativo di lettura/esecuzione. */
  time?: string;
  cost?: 'free' | 'credits';
  /** Cosa serve prima di iniziare. */
  needs?: string[];
  blocks: HelpBlock[];
  /** Pulsante «Vai a …» che porta alla pagina giusta. */
  action?: { label: string; href: string };
  related?: string[];
  /** Parole che l'utente potrebbe cercare e che non compaiono nel testo. */
  keywords?: string[];
}

export interface HelpCategory {
  id: string;
  title: string;
  hint: string;
}

export const HELP_CATEGORIES: HelpCategory[] = [
  { id: 'start', title: 'Per iniziare', hint: 'La mappa della piattaforma e come scegliere.' },
  { id: 'create', title: 'Creare', hint: 'Corsi, video con avatar e podcast, passo per passo.' },
  { id: 'edit', title: 'Modificare e rigenerare', hint: 'Rientrare, cambiare, rifare solo ciò che serve.' },
  { id: 'video', title: 'Studio video', hint: 'Copioni, linea del tempo e regia dei video con avatar.' },
  { id: 'publish', title: 'Pubblicare', hint: 'Anteprima, SCORM, brand.' },
  { id: 'help', title: 'Se qualcosa non va', hint: 'I messaggi più comuni e cosa fare.' },
];

/** «Cosa vuoi fare?»: le richieste più frequenti, ognuna porta a una guida. */
export const HELP_TASKS: Array<{ label: string; guide: string }> = [
  { label: 'Creare un corso da un argomento', guide: 'corso-argomento' },
  { label: 'Creare un corso con i miei documenti', guide: 'corso-materiale' },
  { label: 'Trasformare le mie slide in un video con avatar', guide: 'video-slide' },
  { label: 'Creare un video con avatar dai miei video', guide: 'video-video' },
  { label: 'Rientrare in un corso o video per modificarlo', guide: 'rientrare' },
  { label: 'Rigenerare una lezione', guide: 'modifica-lezione' },
  { label: 'Usare o cambiare la knowledge', guide: 'knowledge' },
  { label: 'Esportare il corso in SCORM', guide: 'pubblica' },
];

export const HELP_GUIDES: HelpGuide[] = [
  // ---------------------------------------------------------------- Per iniziare
  {
    id: 'mappa',
    category: 'start',
    title: 'Come è fatta la piattaforma',
    summary: 'Cosa trovi in ogni voce del menu a sinistra.',
    icon: 'compass',
    time: '2 min',
    cost: 'free',
    blocks: [
      {
        kind: 'table',
        head: ['Voce del menu', 'A cosa serve'],
        rows: [
          ['**Dashboard**', 'Le scorciatoie (**Crea**, **Carica un video**, **Crea un avatar**), gli ultimi corsi e i contatori.'],
          ['**Crea**', 'Il pulsante in alto nel menu: da qui parte ogni creazione (corso, video con avatar, podcast), sempre con gli stessi passi.'],
          ['**Corsi**', 'Tutti i tuoi corsi. Rientri in quelli esistenti per modificarli, organizzati in cartelle.'],
          ['**Knowledge**', 'I tuoi documenti (PDF, Word, PowerPoint…) che l’AI usa come fonte per scrivere corsi e copioni.'],
          ['**Media**', 'La libreria di video e immagini del team. **Video**: file caricati, link esterni (YouTube, Vimeo, Twitch) e i video con avatar. **Immagini**: quelle caricate e quelle nate nei corsi (generate con l’AI o foto stock), con dimensioni, peso e dove sono usate. Si eliminano solo se nessun corso le usa.'],
          ['**Podcast**', 'Serie di podcast con voci generate, puntate e feed per Spotify e Apple Podcasts.'],
          ['**Brand**', 'Colori e logo da applicare ai corsi e ai pacchetti.'],
          ['**Utilizzo**', 'I consumi e le funzionalità del tuo piano.'],
          ['**Wallet**', 'I crediti con cui si paga ciò che l’AI genera. Compare solo se i crediti sono attivi.'],
          ['**Audit**', 'Il registro delle operazioni fatte.'],
          ['**Impostazioni**', 'Gli **Avatar** e gli **Utenti** (solo per gli amministratori).'],
        ],
      },
      {
        kind: 'callout',
        tone: 'info',
        title: 'Puoi chiudere la pagina',
        text: 'Le generazioni lunghe (corsi, clip con avatar, montaggi) girano sul server. Chiudi pure il browser e torna dopo: ritrovi il lavoro dove era arrivato.',
      },
    ],
    related: ['scegliere', 'crediti'],
    keywords: ['menu', 'navigazione', 'sidebar', 'iniziare', 'primo accesso'],
  },
  {
    id: 'scegliere',
    category: 'start',
    title: 'Quale tipo di corso o lezione scelgo?',
    summary: 'Le tre strade per creare un corso e i quattro formati di lezione, a confronto.',
    icon: 'layers',
    time: '3 min',
    cost: 'free',
    blocks: [
      {
        kind: 'table',
        head: ['Hai…', 'Scegli', 'Cosa ottieni'],
        rows: [
          ['Solo un’idea o un tema', '**Da un argomento**', 'Cerchiamo le fonti migliori (notizie, testate autorevoli, Wikipedia, materiali didattici aperti) e prepariamo il corso.'],
          ['Documenti tuoi (manuali, procedure, presentazioni)', '**Dal mio materiale**', 'Il corso nasce dai tuoi documenti della Knowledge, o da quelli che carichi sul momento.'],
          ['Slide in PDF oppure dei video', '**Video-lezione con avatar**', 'Un avatar racconta ogni slide o ogni video, con copioni che puoi rivedere.'],
        ],
      },
      {
        kind: 'table',
        head: ['Formato di lezione', 'Durata', 'Cosa produce'],
        rows: [
          ['**Lezione di studio**', '10-15 min', 'Testi brevi con immagini, slide scorrevoli, schemi, box di approfondimento e verifiche vicino al contenuto. Nessun video.'],
          ['**Lezione con video**', '8-15 min', 'Spazio per un video portante con capitoli e trascrizione, domande durante il video, quiz e punti chiave. Il video lo aggiungi dopo: lo carichi o lo crei con un avatar.'],
          ['**Pillola**', '2-4 min', 'Un mini-video cartoon di aggancio, spiegazione sintetica, verifica rapida e riepilogo. Il cartoon arriva qualche minuto dopo il testo.'],
          ['**Pillola interattiva**', '3-6 min', 'Una storia a bivi con 2-3 decisioni, le conseguenze di ogni scelta e un finale con la lezione da ricordare. Una clip cartoon per ogni scena.'],
        ],
      },
      {
        kind: 'callout',
        tone: 'tip',
        title: 'Non è una scelta definitiva',
        text: 'Il formato si sceglie per tutto il corso e si può cambiare lezione per lezione, anche dopo. Se non sai cosa scegliere, parti da **Lezione di studio** e cambia le singole lezioni dove serve.',
      },
    ],
    related: ['corso-argomento', 'corso-materiale', 'video-slide', 'video-video'],
    keywords: ['formato', 'pillola', 'interattiva', 'cartoon', 'differenza', 'quale'],
  },
  {
    id: 'crediti',
    category: 'start',
    title: 'Crediti, preventivo e wallet',
    summary: 'Come capire quanto costa una generazione prima di avviarla.',
    icon: 'coins',
    time: '3 min',
    cost: 'free',
    blocks: [
      {
        kind: 'list',
        title: 'Le regole da ricordare',
        items: [
          'Creare un corso o un podcast __non costa nulla__: i crediti si usano quando generi struttura, lezioni, test, copioni, clip o audio.',
          'Prima di generare vedi sempre un __massimo__ (es. «Al massimo N crediti»). Paghi solo quanto viene usato davvero.',
          'Accanto ai pulsanti di generazione compare il prezzo massimo («· max N»).',
          'Se i crediti non bastano, il pulsante resta bloccato e compare **Ricarica**, che porta al **Wallet**.',
          'Se i crediti finiscono a metà lavoro, ricarica e riprendi: si riparte da dove ci si era fermati e ciò che è già fatto non si paga di nuovo.',
          'Se annulli una generazione paghi solo quello che era già stato generato.',
        ],
      },
      {
        kind: 'steps',
        title: 'Dove vedere e gestire i crediti',
        items: [
          { text: 'Apri **Wallet** dal menu: trovi il **Wallet personale** e il **Wallet azienda** con i relativi movimenti.' },
          { text: 'Per ricaricare usa **Ricarica con carta**. La ricarica è riservata al titolare dell’azienda.', detail: 'Se il menu non mostra **Wallet**, i crediti non sono attivi per il tuo account.' },
          { text: 'Per il costo di un corso già creato apri il corso e vai alla scheda **Pubblica**, poi **Crediti usati per questo corso**.' },
        ],
      },
    ],
    action: { label: 'Apri il Wallet', href: '/wallet' },
    related: ['problemi'],
    keywords: ['costo', 'prezzo', 'ricarica', 'saldo', 'budget', 'quanto costa', 'pagare'],
  },

  // ---------------------------------------------------------------- Creare
  {
    id: 'corso-argomento',
    category: 'create',
    title: 'Creare un corso da un argomento',
    summary: 'Scrivi di cosa parla il corso: il resto lo prepara la piattaforma.',
    icon: 'topic',
    time: '5 min + generazione',
    cost: 'credits',
    needs: ['Un argomento (basta una frase)'],
    blocks: [
      {
        kind: 'steps',
        items: [
          { text: 'Premi **Crea** nel menu e scegli **Corso** (oppure **Nuovo corso** dall’elenco dei corsi).' },
          { text: 'Nel passo **Sorgente** scegli **Da un argomento**.' },
          {
            text: 'Nel passo **Dettagli** scrivi **Di cosa parla il corso?** (massimo 300 caratteri).',
            detail: 'Sono facoltativi: **A chi è rivolto?**, **Tono di voce**, **Taglio del corso** e **Lingua** (Italiano, English, Español, Français, Deutsch). Più sei preciso, più il corso è su misura.',
          },
          {
            text: 'Se vuoi controllare le fonti, apri **Opzioni avanzate**: **Titolo**, **N. fonti** (da 1 a 25, di solito 12) e **Dove cercare** («Ovunque» oppure «Solo i miei feed»).',
          },
          {
            text: 'Premi **Continua**: compare l’anteprima con il titolo proposto, i **Concetti chiave**, le fonti e le lezioni suggerite.',
            detail: 'Non ti convince? **Rigenera anteprima** la rifà. Cambiando argomento, l’anteprima si invalida.',
          },
          { text: 'Nel passo **Formato e conferma** scegli il **Formato di default** delle lezioni.', detail: 'Vedi [[scegliere|Quale formato scelgo?]].' },
          {
            text: 'In **Lezioni e formato** riscrivi i titoli, togli le lezioni che non servono (cestino) o aggiungine con **Aggiungi lezione**. Cambia il formato di una singola lezione solo dove serve.',
          },
          { text: 'Scegli i **Test del corso** (uno a fine modulo e/o il test finale).' },
          {
            text: 'In **Da aggiungere dopo (facoltativo)** puoi includere **Voce narrante per ogni lezione**, **Un video con avatar per ogni lezione** e **Copertina per ogni modulo**.',
            detail: 'Se li spunti entrano nel preventivo massimo. Se non li spunti puoi generarli più avanti con un clic.',
          },
          { text: 'Controlla il preventivo. Se vuoi approvare la struttura prima dei testi, spunta **Voglio rivedere la struttura prima dei contenuti**.' },
          { text: 'Premi **Crea e genera il corso**. Vedrai la schermata di avanzamento: puoi chiudere la pagina e tornare quando vuoi.' },
        ],
      },
      {
        kind: 'callout',
        tone: 'cost',
        title: 'Costi',
        text: 'L’anteprima costa una piccola operazione di testo. La generazione completa mostra un massimo prima di partire; se il saldo non basta il pulsante è bloccato (vedi [[crediti|Crediti e wallet]]).',
      },
      {
        kind: 'callout',
        tone: 'tip',
        title: 'Dopo la generazione',
        text: 'Il corso si apre sulla **Panoramica**: leggi le lezioni, guarda l’anteprima e modifica ciò che non ti convince. Vedi [[rientrare|Rientrare in un corso]] e [[modifica-lezione|Modificare e rigenerare una lezione]].',
      },
    ],
    action: { label: 'Crea un corso', href: '/courses/new/' },
    related: ['scegliere', 'rientrare', 'modifica-lezione'],
    keywords: ['nuovo corso', 'rss', 'fonti', 'wizard', 'creare'],
  },
  {
    id: 'corso-materiale',
    category: 'create',
    title: 'Creare un corso dai tuoi documenti',
    summary: 'Parti da manuali, procedure o presentazioni che hai già.',
    icon: 'files',
    time: '5 min + generazione',
    cost: 'credits',
    needs: ['Uno o più documenti (PDF, Word, PowerPoint, Excel, testo…)'],
    blocks: [
      {
        kind: 'steps',
        items: [
          { text: 'Premi **Crea** → **Corso**, poi nel passo **Sorgente** scegli **Dal mio materiale**.' },
          {
            text: 'Nel passo **Dettagli**, sotto **Scegli i documenti**, spunta i documenti della tua Knowledge già pronti.',
            detail: 'Ne hai di nuovi? Trascinali nel riquadro qui sotto: si caricano, si elaborano e si selezionano da soli appena sono pronti.',
          },
          { text: 'Compila, se vuoi, **A chi è rivolto?**, **Tono di voce**, **Taglio del corso** e **Lingua**, poi premi **Continua** per vedere l’anteprima.' },
          { text: 'Prosegui come per il corso da argomento: formato, lezioni, test, preventivo e **Crea e genera il corso**.', detail: 'Tutti i passi sono nella guida [[corso-argomento|Creare un corso da un argomento]].' },
        ],
      },
      {
        kind: 'list',
        title: 'Formati accettati',
        items: ['PDF, Word (.docx), PowerPoint (.pptx), Excel (.xlsx)', 'Testo (.txt, .md, .html, .csv, .json, .rtf)', 'Sottotitoli (.srt, .vtt)'],
      },
      {
        kind: 'callout',
        tone: 'info',
        title: 'Elaborazione dei documenti',
        text: 'Ogni documento passa da **In coda** a **Elaborazione** a **Pronto** prima di poter essere usato: finché non è **Pronto** non puoi selezionarlo. Se compare **Errore**, apri la pagina **Knowledge** e premi **Riprocessa documento**.',
      },
    ],
    action: { label: 'Crea un corso', href: '/courses/new/' },
    related: ['knowledge', 'corso-argomento'],
    keywords: ['documenti', 'pdf', 'upload', 'carica', 'manuale', 'materiale'],
  },
  {
    id: 'video-slide',
    category: 'create',
    title: 'Video con avatar da un PDF di slide',
    summary: 'Un avatar racconta ogni slide: copioni, clip, montaggio, riepilogo e quiz.',
    icon: 'slides',
    time: '10 min + generazione',
    cost: 'credits',
    needs: ['Un PDF di slide (max 50 MB, una pagina per slide)', 'Un avatar già pronto (vedi [[avatar-voci|Avatar e voci]])'],
    blocks: [
      {
        kind: 'steps',
        items: [
          { text: 'Premi **Crea** → **Video con avatar**. Al passo **Dove** scegli **Nella libreria video** oppure **In un nuovo corso**.' },
          {
            text: 'Nel passo **Dettagli** scrivi il **Titolo del corso** e scegli la **Lingua del corso**.',
            detail: 'I copioni saranno scritti in questa lingua, anche se le slide sono in un’altra.',
          },
          {
            text: 'Nel passo **Materiale e avatar** trascina il PDF delle slide.',
            detail: 'Il PDF viene convertito in immagini. Con molte pagine può volerci qualche minuto: non chiudere la pagina. Quando è pronto vedi «N slide pronte».',
          },
          { text: 'In **2. Chi le racconta** scegli l’avatar, la qualità e la voce.' },
          {
            text: 'In **3. Arricchisci con la tua knowledge** (facoltativo) spunta i documenti che l’AI può usare per completare i copioni.',
            detail: 'Compare solo se hai documenti pronti. Vedi [[knowledge|Usare la knowledge]].',
          },
          {
            text: 'Lascia spuntato **Voglio rivedere i copioni prima di generare i video**: le clip con l’avatar sono la parte che costa di più, meglio controllare prima i testi.',
          },
          { text: 'Per presentazioni lunghe spunta **Dividi in sezioni, ognuna con il suo quiz**.' },
          { text: 'Leggi il preventivo («Al massimo N crediti per circa X min di video») e premi **Crea e genera il corso**.', detail: 'Il pulsante dice **Scegli un avatar** finché non ne hai scelto uno.' },
          {
            text: 'Quando la generazione si ferma per la revisione leggi i copioni, correggili e premi **Continua con i video**.',
          },
        ],
      },
      {
        kind: 'callout',
        tone: 'tip',
        title: 'Cosa succede dopo',
        text: 'Il server scrive i copioni, genera una clip con l’avatar per ogni slide, monta il video e prepara riepilogo e quiz. Alla fine lo trovi nell’anteprima del corso, pronto da rivedere e modificare nello [[studio-copioni|Studio video]].',
      },
    ],
    action: { label: 'Crea un video con avatar', href: '/videos/new/' },
    related: ['studio-copioni', 'studio-regia', 'avatar-voci'],
    keywords: ['pdf', 'slide', 'powerpoint', 'avatar', 'copioni', 'heygen', 'presentazione'],
  },
  {
    id: 'video-video',
    category: 'create',
    title: 'Video con avatar dai tuoi video',
    summary: 'Ogni video diventa un capitolo raccontato dall’avatar, anche senza audio e con knowledge per capitolo.',
    icon: 'video',
    time: '10 min + generazione',
    cost: 'credits',
    needs: ['Uno o più video MP4, WebM o MOV (fino a 1080p e 150 MB ciascuno)', 'Un avatar già pronto'],
    blocks: [
      {
        kind: 'steps',
        items: [
          { text: 'Premi **Crea** → **Video con avatar** e scegli dove vuoi il video (vedi [[video-libreria|Dove vive il video]]).' },
          { text: 'Dopo titolo e lingua, nel passo **Materiale e avatar** trascina i video. Il tipo di file viene riconosciuto da solo.' },
          {
            text: 'Ogni video diventa un __capitolo__. Mettili nell’ordine in cui vanno raccontati con **Sposta su** e **Sposta giù**; **Togli il capitolo** lo elimina.',
            detail: 'Al massimo 40 capitoli.',
          },
          {
            text: 'Per ogni capitolo scegli come nasce il copione:',
            detail: '**L’AI guarda il video**: scrive dal contenuto, funziona anche senza audio. **Indicazione per l’AI**: scrivi due righe su cosa deve dire. **Scrivo io**: scrivi il copione esatto, e una barra ti dice se sta nella durata.',
          },
          {
            text: 'In **Audio originale del video** scegli **Muto** (si sente solo l’avatar) oppure **In sottofondo** (l’audio del video resta a volume basso sotto la voce).',
            detail: 'Se il video non ha audio, la piattaforma lo rileva e lo scrive: la scelta non serve. Se il rilevamento sbaglia, usa **Ha l’audio**.',
          },
          {
            text: 'Se il video ha il parlato, spunta **Usa il parlato del video per scrivere il copione**: il video viene trascritto e l’AI riformula ciò che dice.',
            detail: 'La trascrizione si paga in crediti, al minuto di video, e compare nel preventivo.',
          },
          {
            text: 'Apri **Knowledge del capitolo** per scegliere documenti solo per quel capitolo, oppure premi **Carica un documento** per aggiungerne uno al volo.',
            detail: 'I documenti del capitolo sostituiscono quelli generali per quel capitolo. Il documento caricato si seleziona da solo appena è pronto.',
          },
          {
            text: 'Con **Tratto usato** scegli la parte del video da usare: trascina i cursori, oppure ferma il video e premi **Inizia qui** / **Finisci qui**.',
            detail: 'Per usare altre parti dello stesso file premi **Aggiungi spezzone**: il file si carica una sola volta.',
          },
          { text: 'Premi **Carica e continua**. Poi scegli l’avatar, la knowledge generale (facoltativa) e **Crea e genera il corso**.' },
        ],
      },
      {
        kind: 'table',
        head: ['La barra dei copioni dice…', 'Significa'],
        rows: [
          ['Verde', 'Voce e video finiscono insieme.'],
          ['Gialla', 'Il copione è troppo corto: l’avatar finisce prima del video.'],
          ['Rossa', 'Il copione è troppo lungo: va accorciato (con **Scrivo io**) o ritarato.'],
        ],
      },
      {
        kind: 'callout',
        tone: 'warn',
        title: 'Capitoli lunghi',
        text: 'Un capitolo può durare al massimo 4 minuti. Un video più lungo viene diviso da solo in parti da circa 3 minuti: puoi sempre cambiare i tratti. Il video deve essere al massimo 1080p; se è più grande, esportalo in 1080p e ricaricalo.',
      },
      {
        kind: 'callout',
        tone: 'info',
        title: 'Se voce e video non coincidono',
        text: 'Se la differenza è piccola (entro il 10%), il video rallenta o accelera appena per finire insieme alla voce. Se è maggiore, il video si ferma sull’ultimo fotogramma (più corto) o viene tagliato (più lungo).',
      },
    ],
    action: { label: 'Crea un video con avatar', href: '/videos/new/' },
    related: ['studio-timeline', 'knowledge', 'video-libreria'],
    keywords: ['video', 'audio', 'sottofondo', 'muto', 'trascrizione', 'capitolo', 'spezzone', 'taglio', 'trim'],
  },
  {
    id: 'video-libreria',
    category: 'create',
    title: 'Dove vive un video con avatar',
    summary: 'Nella libreria video oppure in un nuovo corso: la scelta e come riusare un video in un corso esistente.',
    icon: 'library',
    time: '3 min',
    cost: 'free',
    blocks: [
      {
        kind: 'table',
        head: ['Scelta al passo «Dove»', 'Cosa ottieni'],
        rows: [
          ['**Nella libreria video**', 'Un video da guardare e scaricare in MP4. Lo ritrovi in **Media** → **Video**, con il pulsante **Modifica**, e lo puoi collegare a una lezione.'],
          ['**In un nuovo corso**', 'Una video-lezione con riepilogo e quiz, pronta da esportare in SCORM. Lo ritrovi in **Corsi**.'],
        ],
      },
      {
        kind: 'table',
        head: ['In «Aggiungi video» scegli', 'Cosa fa'],
        rows: [
          ['**Carica un file**', 'Salva un tuo video MP4 o WebM (fino a 200 MB) e lo trascrive in automatico.'],
          ['**Collega da YouTube, Vimeo o Twitch**', 'Salva solo il link: il video resta sul sito originale.'],
          ['**Crea con un avatar**', 'Apre la creazione guidata (vedi sotto): un avatar racconta le tue slide o i tuoi video.'],
        ],
      },
      {
        kind: 'steps',
        title: 'Creare il video',
        items: [
          { text: 'Premi **Crea** → **Video con avatar**.' },
          { text: 'Scegli dove (**Dove**), poi scrivi il titolo e la lingua (**Dettagli**).' },
          { text: 'In **Materiale e avatar** carica un PDF di slide oppure i tuoi video e segui i passi di [[video-slide|Video da un PDF di slide]] o [[video-video|Video dai tuoi video]].' },
          { text: 'Premi **Crea e genera**: si apre lo **Studio video** con l’avanzamento.' },
        ],
      },
      {
        kind: 'steps',
        title: 'Usare un video della libreria in un corso già fatto',
        items: [
          { text: 'Apri il corso: scheda **Contenuti** → **Lezioni**, poi scegli la lezione nell’elenco a sinistra.' },
          { text: 'Sul blocco video apri il menu **⋮** e scegli **Dalla libreria**.' },
        ],
      },
      {
        kind: 'callout',
        tone: 'tip',
        title: 'Per ritrovarlo',
        text: 'In **Media** → **Video** ogni video con avatar ha il pulsante **Modifica**, sempre visibile: apre lo Studio a pagina intera.',
      },
    ],
    action: { label: 'Crea un video con avatar', href: '/videos/new/' },
    related: ['studio-copioni', 'studio-timeline', 'studio-regia'],
    keywords: ['libreria', 'scarica', 'mp4', 'fuori dal corso', 'nuovo corso', 'collegare'],
  },
  {
    id: 'podcast',
    category: 'create',
    title: 'Creare un podcast',
    summary: 'Una serie con conduttori virtuali, puntate scritte dall’AI e feed per Spotify e Apple.',
    icon: 'podcast',
    time: '10 min',
    cost: 'credits',
    blocks: [
      {
        kind: 'steps',
        title: 'Creare la serie',
        items: [
          { text: 'Apri **Podcast** e premi **Nuovo podcast**.' },
          { text: 'Compila **Il podcast**, la **Linea editoriale** (**Tema generale**, **Ritmo e stile della conversazione**, **Pubblico**) e i **Partecipanti**.', detail: 'Da 1 a 4 partecipanti, ognuno con il suo carattere e la sua voce: puoi ascoltare l’anteprima della voce.' },
          { text: 'Aggiungi la **Copertina** (JPEG o PNG, max 10 MB), la **Durata di una puntata (minuti)**, la **Categoria** e l’**Email di contatto**.' },
        ],
      },
      {
        kind: 'steps',
        title: 'Creare le puntate',
        items: [
          { text: 'Nella pagina del podcast usa **Nuova puntata** (oppure **Proponi idee** per farti suggerire gli argomenti).' },
          { text: 'Scrivi **Di cosa parla**, le **Indicazioni per il copione** (facoltative), la **Durata (minuti)** e, se vuoi, le **Fonti di questa puntata**.', detail: 'Con documenti o articoli la puntata si basa su quelli e non inventa oltre.' },
          { text: 'Leggi il copione e correggilo. Per rifarlo usa **Riscrivi il copione**.' },
          { text: 'Usa **Registra l’audio** per generare le voci. Se cambi il copione dopo, l’audio risulta «da rifare»: usa **Rigenera l’audio**.' },
          { text: 'Per pubblicare, apri **Feed RSS e pubblicazione**: scegli la visibilità (**Privato** o **Pubblico** per Spotify e Apple Podcasts), copia l’**Indirizzo del feed** e pubblica le puntate pronte.' },
        ],
      },
      {
        kind: 'callout',
        tone: 'cost',
        title: 'Costi',
        text: 'Creare il podcast non costa nulla: i crediti si usano quando scrivi un copione o registri l’audio.',
      },
      {
        kind: 'callout',
        tone: 'info',
        title: 'Voci',
        text: 'In **Le tue voci** (pulsante nella pagina Podcast) puoi creare nuove voci. La creazione può non essere disponibile su tutti gli account.',
      },
    ],
    action: { label: 'Apri i Podcast', href: '/podcasts/' },
    keywords: ['puntata', 'feed', 'spotify', 'voce', 'conduttori', 'episodio'],
  },
  {
    id: 'social',
    category: 'create',
    title: 'Creare contenuti per i social',
    summary: 'Un copione, un video per ogni formato, i testi di ogni piattaforma e il tuo brand. Approvi tu prima di pubblicare.',
    icon: 'podcast',
    time: '15 min',
    cost: 'credits',
    blocks: [
      {
        kind: 'text',
        text: 'In **Social** lavori per **filoni** (un tema o una rubrica) e ogni filone contiene le **uscite**: un’uscita è un video verticale breve con il testo del post per ciascuna piattaforma scelta. Niente viene pubblicato da solo: approvi e pubblichi tu.',
      },
      {
        kind: 'steps',
        title: '1 · Creare il filone',
        items: [
          { text: 'Apri **Social** e premi **Nuovo filone**: scegli il nome, l’obiettivo, a chi parli, il tono e la lingua.', detail: 'Il tono e il pubblico guidano idee, copione e testi.' },
          { text: 'Scegli i **Canali**: LinkedIn, Instagram Reels, TikTok, YouTube Shorts, Facebook, X. Si crea un video per ogni formato diverso, non uno per canale: Instagram, TikTok, YouTube Shorts e Facebook condividono il 9:16.' },
          { text: 'Facoltativo: scegli un corso o dei documenti di **Knowledge** da cui partire, così i contenuti si basano sui tuoi materiali.' },
          { text: 'Scegli il **Brand dei video** (vedi sotto) e la **Voce dei video**: con il pulsante di ascolto senti un’anteprima. Cambiando voce, la voce si rifà alla prossima generazione.' },
          { text: 'Dalle **Impostazioni** del filone puoi cambiare tutto in seguito. In ogni finestra i pulsanti di azione restano in fondo e si vedono sempre, anche da telefono.' },
        ],
      },
      {
        kind: 'steps',
        title: '2 · Trovare l’idea e creare l’uscita',
        items: [
          { text: 'Premi **Proponi idee**: l’AI suggerisce sei spunti, diversi da quelli che hai già. Costa come un testo breve.' },
          { text: 'Le idee restano **salvate nel filone** finché non le elimini tu. Con **Usa** crei l’uscita; l’idea usata resta segnata come tale.' },
          { text: 'In alternativa scrivi titolo e taglio in **Nuova uscita** e premi **Crea uscita**.' },
        ],
      },
      {
        kind: 'steps',
        title: '3 · Le quattro schede dell’uscita',
        items: [
          { text: '**Copione**: premi **Scrivi il copione**. Ottieni un gancio, da 2 a 8 battute (cosa dice la voce, cosa si vede, frase a schermo, parole da evidenziare) e l’invito finale. Correggi, sposta o elimina le battute e premi **Salva**.', detail: 'Il video dura in genere 20-40 secondi: sopra i 45 K Coach ti avvisa che il video perde ritmo.' },
          { text: 'In ogni battuta vedi l’**immagine** con la frase a schermo. **Rigenera** crea un’altra illustrazione (1 immagine di crediti); **Carica la tua** usa un tuo file JPG, PNG o WebP fino a 10 MB. Prima salva le modifiche al copione.', detail: 'Cambiare un’immagine rende da rifare i video già pronti.' },
          { text: '**Testi per piattaforma**: ogni piattaforma ha il suo testo, con i contatori e le regole (lunghezza, hashtag, titolo, primo commento). A destra vedi **come apparirà il post** con le tue modifiche. **Rigenera solo per questa piattaforma** rifà un testo solo.' },
          { text: '**Video**: premi **Genera i video**. Vedi un’anteprima per formato, per quali piattaforme vale e, se vuoi, le zone coperte dall’interfaccia delle app. **Rifai questo formato** ne rigenera uno solo.' },
          { text: '**Approva e pubblica**: vedi sotto.' },
        ],
      },
      {
        kind: 'callout',
        tone: 'info',
        title: 'Cosa ottieni per ogni piattaforma',
        text: 'In alto, «Cosa otterrai da questa uscita» riassume per ogni piattaforma il formato del video e la durata massima, se serve un titolo, i limiti del testo, gli hashtag, il primo commento e la copertina. Nel kit trovi una cartella per piattaforma con video, copertina, sottotitoli (.srt) e testo pronto da incollare.',
      },
      {
        kind: 'steps',
        title: 'Il brand nei video',
        items: [
          { text: 'Nelle **Impostazioni** del filone scegli un **Brand dei video** tra quelli che hai creato in **Brand** (colori e logo). Con **Nessun brand** si usano i colori di base e nessun logo.' },
          { text: 'Il brand dà i colori ai video e alle copertine: colore principale per la scheda iniziale e la chiusura, colore d’accento per frasi a schermo, parole evidenziate e barra di avanzamento. Il testo sopra i colori diventa chiaro o scuro da solo, per restare leggibile.' },
          { text: '**Apri il video con la scheda del brand**: il primo secondo è una scheda con il colore e il logo del brand, poi parte il gancio. È anche il primo fotogramma del video, quello che molte piattaforme usano come anteprima. Se la spegni, il video parte subito dal gancio.' },
          { text: '**Mostra il logo nel video**: il logo resta piccolo e fermo in alto a sinistra, ricompare nella chiusura e sulla copertina. Se lo spegni il logo non compare mai; la scheda iniziale mostra allora il nome del brand.' },
          { text: 'Il logo è quello principale del brand. Per leggersi sempre, sopra le immagini e sui colori scuri compare su una piccola targhetta bianca; su un colore chiaro compare senza targhetta. Funziona meglio con un logo su fondo trasparente.' },
        ],
      },
      {
        kind: 'callout',
        tone: 'warn',
        title: 'Cosa cambia quando cambi brand',
        text: 'Cambiando brand, logo o scheda iniziale del filone i video già fatti risultano **da rifare** (e le copertine si rifanno insieme). I testi e le immagini restano. Se invece modifichi i colori o il logo nel brand stesso, i video già pronti non si aggiornano da soli: usa **Rifai questo formato**. I font del brand non si usano nei video social: il carattere è quello di base.',
      },
      {
        kind: 'steps',
        title: 'Formato Tormentone',
        items: [
          { text: 'Nella scheda **Copione** scegli il formato **Tormentone: problema → urlo del brand** invece del classico.', detail: 'Il classico è una voce che spiega a scene rapide; il tormentone dura 15-25 secondi.' },
          { text: 'L’AI scrive 3 problemi di chi guarda, ognuno seguito dall’**urlo del brand** con il logo a tutto schermo e sempre più forte, poi una risposta, l’urlo finale e la chiusura con il pulsante. Poi correggi tu ogni battuta.', detail: 'Costa quanto un testo breve. Sopra i 30 secondi un tormentone perde efficacia: K Coach ti avvisa di accorciare.' },
          { text: 'Nelle **Impostazioni** del filone puoi attivare una piccola firma **«Creato con K.Coach»** nella chiusura del video e in fondo ai testi dei post (solo se ci sta nei limiti della piattaforma).' },
          { text: 'Dove è attivo, spunta **Immagini Premium** nell’anteprima: immagini più fotografiche e pulite, soprattutto negli sfondi degli urli. Ogni immagine Premium costa 3,5 immagini normali e vale solo per quelle ancora da fare.' },
        ],
      },
      {
        kind: 'steps',
        title: '4 · Approvare e pubblicare',
        items: [
          { text: 'Rileggi tutto e premi **Approva**. Servono il copione e il testo di tutte le piattaforme. Se modifichi copione, testi o immagini dopo, l’uscita torna in **Bozza** e va approvata di nuovo.' },
          { text: 'In **Approva e pubblica** scarica il **kit (ZIP)** o copia titolo, testo con hashtag e primo commento con i pulsanti dedicati. Prima dell’approvazione puoi scaricare un kit di prova.' },
          { text: 'Con un’integrazione configurata premi **Invia**: parte solo con il tuo clic e solo per le piattaforme pronte. Poi segna ogni piattaforma come **Pubblicato**, se vuoi con il link del post.' },
        ],
      },
      {
        kind: 'callout',
        tone: 'info',
        title: 'Integrazione (Make, Zapier, n8n)',
        text: 'Gli amministratori la impostano in **Impostazioni → Integrazioni**: indirizzo https e segreto di firma. I link ai file negli invii valgono 6 ore.',
      },
      {
        kind: 'callout',
        tone: 'cost',
        title: 'Costi',
        text: 'Idee, copione e testi costano come un testo breve. I video usano crediti per voce, immagini e minuti di video, per ogni formato: il preventivo sul pulsante **Genera i video** dice quanto prima di partire. La voce già fatta e le immagini già create non si pagano due volte; la scheda del brand non costa a parte. Rigenerare un’immagine costa 1 immagine (3,5 se è Premium).',
      },
      {
        kind: 'callout',
        tone: 'info',
        title: 'Immagini e video reali',
        text: 'Le battute usano illustrazioni create dall’AI. Gli spezzoni video reali sono disponibili solo se l’amministratore ha attivato la ricerca di video stock: se non c’è, la scelta non compare.',
      },
    ],
    action: { label: 'Apri i Social', href: '/social/' },
    related: ['brand', 'avatar-voci'],
    keywords: ['reel', 'tiktok', 'instagram', 'linkedin', 'shorts', 'facebook', 'post', 'webhook', 'make', 'zapier', 'logo', 'brand', 'colori', 'idee', 'immagini', 'copertina', 'kit', 'tormentone', 'jingle', 'urlo', 'premium'],
  },
  {
    id: 'avatar-voci',
    category: 'create',
    title: 'Avatar e voci',
    summary: 'Come creare l’avatar che racconta i tuoi video e quale tipo scegliere.',
    icon: 'avatar',
    time: '5 min',
    cost: 'credits',
    blocks: [
      {
        kind: 'steps',
        items: [
          { text: 'Apri **Impostazioni** → **Avatar** e premi **Crea un avatar**.' },
          { text: 'Scegli il tipo di avatar da creare (qui sotto). Solo gli amministratori dell’azienda possono crearne.' },
          { text: 'Segui le istruzioni e non chiudere la pagina finché non compare la conferma.' },
          { text: 'Segui lo stato dell’avatar: quando diventa **Pronto** puoi usarlo nei video. Se compare **Non riuscito**, crealo di nuovo con un’altra foto: il costo di creazione non viene rimborsato.' },
          { text: 'Alla voce **Appartiene a** decidi se l’avatar è per tutti gli utenti dell’azienda o solo per alcuni.' },
        ],
      },
      {
        kind: 'table',
        head: ['Tipo', 'Cosa serve', 'Note'],
        rows: [
          ['**Avatar da foto**', 'Una foto JPG o PNG, volto ben visibile e illuminato (max 32 MB).', 'Il modo più rapido. La persona ritratta deve aver dato il consenso.'],
          ['**Da descrizione**', 'Una descrizione scritta.', 'Personaggio sintetico, non ritrae una persona reale: nessun consenso da raccogliere.'],
        ],
      },
      {
        kind: 'callout',
        tone: 'info',
        title: 'Digital twin (avatar da video)',
        text: 'Il digital twin, cioè l’avatar addestrato su un tuo video, non è attivo per tutte le aziende: richiede un accordo con l’assistenza Coach. Se ti serve, scrivici.',
      },
      {
        kind: 'callout',
        tone: 'info',
        title: 'Scegliere la voce',
        text: 'Quando crei un video con avatar scegli la **Voce predefinita dell’avatar** e ascolta l’anteprima. Se l’avatar non ha una voce, scegline una nella lingua del corso.',
      },
    ],
    action: { label: 'Apri gli Avatar', href: '/settings/avatars/' },
    keywords: ['digital twin', 'consenso', 'foto', 'voce', 'clone'],
  },

  // ---------------------------------------------------------------- Modificare
  {
    id: 'rientrare',
    category: 'edit',
    title: 'Rientrare in un corso o in un video',
    summary: 'Dove si riapre ciò che hai già creato e come muoverti.',
    icon: 'reopen',
    time: '3 min',
    cost: 'free',
    blocks: [
      {
        kind: 'text',
        text: 'Ogni risorsa (corso, video con avatar, podcast) ha la stessa pagina, con le stesse schede: **Panoramica**, **Contenuti**, **Aspetto**, **Anteprima**, **Pubblica**. In alto vedi il tipo, lo stato e il prossimo passo consigliato.',
      },
      {
        kind: 'table',
        head: ['Scheda', 'Cosa trovi'],
        rows: [
          ['**Panoramica**', 'A che punto è il lavoro. Per un corso, moduli e lezioni con lo stato (**Da scrivere**, **Da rigenerare**, **Pronta**, **Approvata**) e **Modifica** su ognuna. Per un video con avatar, copioni, clip e montaggio.'],
          ['**Contenuti**', 'Le lezioni, i test, la struttura, le informazioni e obiettivi e le fonti del corso. Per un video con avatar, anche linea del tempo, copioni e clip.'],
          ['**Aspetto**', 'Copertina del corso e dei moduli, brand, docente, stile e voce. Per un video con avatar, anche la regia.'],
          ['**Anteprima**', 'Il risultato come lo vedrà chi lo segue.'],
          ['**Pubblica**', 'Esportazione SCORM per i corsi, MP4 per i video della libreria, feed per i podcast, e i crediti usati.'],
        ],
      },
      {
        kind: 'steps',
        title: 'Rientrare',
        items: [
          { text: 'Corsi: apri **Corsi** e clicca il corso. Video: apri **Media** → **Video** e premi **Modifica** sul video. Podcast: apri **Podcast** e clicca la serie.' },
          { text: 'Per cambiare una lezione, in **Panoramica** premi **Modifica** sulla riga: si apre nella scheda **Contenuti**.' },
          { text: 'Per cambiare struttura o test, usa la scheda **Contenuti**; per copertina, brand e docente la scheda **Aspetto**.' },
        ],
      },
      {
        kind: 'callout',
        tone: 'info',
        title: 'Generazione in corso?',
        text: 'Se il corso sta ancora generando, vedi la schermata di avanzamento. Puoi chiudere la pagina: al ritorno trovi lo stato aggiornato. **Annulla generazione** ferma il lavoro dopo il pezzo in corso e paghi solo quanto è già stato generato.',
      },
    ],
    action: { label: 'Apri i Corsi', href: '/courses/' },
    related: ['modifica-lezione', 'studio-copioni'],
    keywords: ['riaprire', 'modificare', 'schede', 'panoramica', 'lezioni', 'pagina del corso'],
  },
  {
    id: 'modifica-lezione',
    category: 'edit',
    title: 'Modificare e rigenerare una lezione',
    summary: 'Cambiare un testo, rifare una lezione, aggiungere immagini, voce e video.',
    icon: 'edit',
    time: '5 min',
    cost: 'credits',
    blocks: [
      {
        kind: 'steps',
        title: 'Aprire la lezione',
        items: [
          { text: 'Nella **Panoramica** del corso premi **Modifica** sulla lezione (oppure vai alla scheda **Contenuti**).' },
          { text: 'Apri il modulo e la lezione: vedi i blocchi che la compongono.' },
        ],
      },
      {
        kind: 'table',
        head: ['Voglio…', 'Come'],
        rows: [
          ['Correggere un testo o un blocco', 'Premi **Modifica** sul blocco, cambia e salva. Cambia solo quel blocco. Se chiudi senza salvare, l’app chiede conferma.'],
          ['Aggiungere, duplicare o togliere un blocco', '**Aggiungi contenuto** in fondo alla lezione (testo, interazioni, esercizi, video, scenario). **Duplica** ed **Elimina** sono nel menu **⋮** del blocco.'],
          ['Cambiare l’ordine dei blocchi', 'Trascina la maniglia a sinistra del blocco (da tastiera: Spazio, poi le frecce, poi Spazio).'],
          ['Rifare tutta la lezione', 'Premi **Rigenera** (accanto vedi il prezzo massimo). __Sovrascrive i contenuti attuali__.'],
          ['Dare un’indicazione alla rigenerazione', 'Scrivi nel campo **Istruzione opzionale (es. tono più formale)**, poi **Rigenera**.'],
          ['Cambiare il formato della lezione', 'Cambia il formato nel selettore della lezione: diventa **Da aggiornare**; premi **Rigenera** per applicarlo.'],
          ['Generare tutte le lezioni mancanti', 'Premi **Genera tutti i contenuti (N)** in cima ai moduli.'],
          ['Aggiungere o cambiare immagini', '**Genera immagini**, **Immagini stock**, oppure l’icona immagine sul singolo blocco: lì scegli da **La mia libreria** (immagini già caricate o generate), dalle **Foto stock** o carichi un file dal PC.'],
          ['Aggiungere la voce narrante', '**Genera narrazione** (voce impostata per il corso) oppure **Voce HD** (qualità superiore, più cara).'],
          ['Aggiungere un video alla lezione', '**Aggiungi contenuto** → **Video**; poi dal menu **⋮** del blocco **Carica video** (MP4/WebM), **Dalla libreria** o **Genera video avatar**. Per YouTube o Vimeo incolla l’indirizzo in **Modifica** → **Video**.'],
          ['Sistemare i sottotitoli del video', 'Dal menu **⋮** del blocco video: **Rigenera trascrizione** o **Modifica trascrizione**. Le singole righe si correggono anche in **Modifica** → **Trascrizione**.'],
          ['Approvare i contenuti', 'Segna ogni lezione come approvata, oppure premi **Approva tutto**.'],
          ['Aggiungere o togliere lezioni e moduli', 'Nella scheda **Contenuti** puoi aggiungere un modulo a mano, rigenerare la struttura o eliminare lezioni e moduli.'],
        ],
      },
      {
        kind: 'callout',
        tone: 'warn',
        title: 'Rigenera sovrascrive',
        text: 'Rigenerare una lezione la riscrive da capo: le modifiche manuali fatte a quella lezione si perdono. Se vuoi cambiare poco, usa **Modifica** sul singolo blocco.',
      },
      {
        kind: 'callout',
        tone: 'tip',
        title: 'Lezione «Da aggiornare»',
        text: 'Compare quando hai cambiato impostazioni o formato dopo aver generato: il contenuto esistente non è stato toccato. Premi **Rigenera** per allinearlo.',
      },
    ],
    action: { label: 'Apri i Corsi', href: '/courses/' },
    related: ['knowledge', 'test', 'rientrare'],
    keywords: ['rigenerare', 'rifare', 'cambiare formato', 'immagini', 'narrazione', 'voce', 'blocco', 'istruzione'],
  },
  {
    id: 'knowledge',
    category: 'edit',
    title: 'Usare e riapplicare la knowledge',
    summary: 'Caricare documenti, scegliere quali usare e farli pesare su corsi, copioni e capitoli.',
    icon: 'knowledge',
    time: '5 min',
    cost: 'free',
    blocks: [
      {
        kind: 'steps',
        title: '1. Caricare i documenti',
        items: [
          { text: 'Apri **Knowledge** e trascina i file nel riquadro (PDF, Word, PowerPoint, Excel, testo, sottotitoli).' },
          { text: 'Aspetta che il documento passi da **In coda** / **Elaborazione** a **Pronto**. Solo allora si può usare.', detail: 'Se compare **Errore**, premi **Riprocessa documento**.' },
          { text: 'Con **Knowledge globale (riusabile)** vedi i documenti disponibili per tutti i tuoi corsi; **Fonti del corso** mostra quelli legati a un corso.' },
        ],
      },
      {
        kind: 'steps',
        title: '2. Applicarla a un corso di testo',
        items: [
          { text: 'Apri il corso → scheda **Contenuti** → **Informazioni e obiettivi**.' },
          { text: 'In **Documenti knowledge per la generazione** spunta i documenti da usare, o caricane di nuovi nel riquadro: si selezionano da soli.', detail: 'Se non ne selezioni nessuno, la generazione usa tutta la knowledge pertinente del tuo account, non solo le fonti del corso: la pagina te lo segnala.' },
          { text: 'Salva, poi vai in **Contenuti** e premi **Rigenera** sulle lezioni che vuoi rifare (o **Genera tutti i contenuti**).', detail: 'Le lezioni già scritte non cambiano da sole: la nuova knowledge vale per le prossime generazioni.' },
          { text: 'Nella scheda **Contenuti** → **Fonti del corso** puoi scaricare, eliminare o riprocessare le fonti.', detail: 'Eliminare una fonte la toglie dalle future rigenerazioni; il contenuto già generato resta com’è.' },
        ],
      },
      {
        kind: 'steps',
        title: '3. Applicarla a un video con avatar',
        items: [
          { text: 'Da slide: nel passo **3. Arricchisci con la tua knowledge** spunta i documenti prima di generare.' },
          { text: 'Da video: oltre alla knowledge generale puoi scegliere documenti __per singolo capitolo__ (**Knowledge del capitolo**), anche caricandoli al volo.' },
          { text: 'Nei copioni generati vedi dove la knowledge è stata usata: «arricchita dalla knowledge», «Contraddizione tra slide e knowledge» (nel copione prevale la slide) e gli «Argomenti della knowledge non coperti dalle slide».' },
          { text: 'Per riscrivere un singolo copione, modificalo a mano nello [[studio-copioni|Studio video]] oppure usa **Adatta alla durata**.' },
        ],
      },
      {
        kind: 'callout',
        tone: 'warn',
        title: '«Knowledge troppo lunga»',
        text: 'Se i documenti sono troppo lunghi per essere usati nei copioni, crea prima una __knowledge strutturata__ dalla pagina **Knowledge**: un documento ordinato (sintesi, argomenti, glossario) ricavato dai tuoi file, e usa quello.',
      },
    ],
    action: { label: 'Apri la Knowledge', href: '/knowledge/' },
    related: ['corso-materiale', 'video-video', 'modifica-lezione'],
    keywords: ['documenti', 'fonti', 'riapplicare', 'rigenerare con knowledge', 'rag', 'capitolo', 'strutturata'],
  },
  {
    id: 'test',
    category: 'edit',
    title: 'Test e quiz del corso',
    summary: 'Creare, rifare o togliere i test intermedi e il test finale.',
    icon: 'test',
    time: '2 min',
    cost: 'credits',
    blocks: [
      {
        kind: 'steps',
        items: [
          { text: 'Apri il corso → scheda **Contenuti** e scorri fino a **Test del corso**.' },
          { text: 'Per generare tutti i test delle lezioni già scritte usa il pulsante di generazione in blocco; per un singolo modulo usa **Intermedio: nome del modulo**; per la verifica finale usa il pulsante del test finale.' },
          { text: 'Per togliere un test usa **Elimina test**. Poi puoi generarlo di nuovo.' },
        ],
      },
      {
        kind: 'callout',
        tone: 'tip',
        title: 'Test che mancano',
        text: 'La testata del corso ti avvisa quando mancano test (es. «Mancano 2 test») e ti porta qui.',
      },
    ],
    related: ['modifica-lezione'],
    keywords: ['quiz', 'verifica', 'assessment', 'domande'],
  },

  // ---------------------------------------------------------------- Studio video
  {
    id: 'studio-copioni',
    category: 'video',
    title: 'Studio video: copioni e clip',
    summary: 'Cambiare ciò che dice l’avatar e rifare solo le clip che servono.',
    icon: 'script',
    time: '5 min',
    cost: 'credits',
    blocks: [
      {
        kind: 'steps',
        items: [
          { text: 'Apri lo **Studio video** (dal corso, oppure **Media** → **Video** → **Modifica**) e vai alla scheda **Contenuti**.' },
          { text: 'Per ogni capitolo vedi miniatura, copione e stato della clip: **In attesa**, **Clip aggiornata**, **Da rigenerare**, **Clip con errore**, **Esclusa dal video**.' },
          { text: 'Modifica il testo che l’avatar pronuncia. Nei video la barra delle parole ti dice se sta nella durata.' },
          { text: 'Premi **Salva i copioni**. Le clip dei copioni cambiati diventano **Da rigenerare**.', detail: 'Salva sempre prima di usare **Adatta alla durata** su un capitolo: il pulsante non parte con modifiche non salvate.' },
          { text: 'In alto compare **Modifiche da applicare al video** con il costo. Premi **Applica modifiche**.', detail: 'Rigenera solo le clip cambiate e poi rimonta il video, anche se lasci la pagina.' },
        ],
      },
      {
        kind: 'table',
        head: ['Voglio…', 'Come'],
        rows: [
          ['Togliere un capitolo senza cancellarlo', 'Spunta **Escludi dal video** sul capitolo.'],
          ['Far stare un copione nella durata', 'Usa **Adatta alla durata**: l’AI riscrive il copione sulla durata del suo video (piccolo costo). Poi **Applica modifiche**.'],
          ['Controllare come combaciano voce e video', 'Sotto il copione vedi se il video verrà rallentato, accelerato, fermato o tagliato.'],
          ['Correggere la pronuncia di un nome o una sigla', 'Usa il glossario di pronuncia nel passo delle clip: vale solo per l’audio, e le clip interessate si rigenerano.'],
          ['Cambiare avatar o voce', 'Se la generazione si è fermata con un errore, la schermata di avanzamento offre **Cambia avatar o voce**.'],
        ],
      },
      {
        kind: 'callout',
        tone: 'cost',
        title: 'Nessuno spreco',
        text: 'Le clip con l’avatar sono la parte che costa di più, quindi si rifanno __solo__ se il copione cambia. Cambiare la regia o il tratto di un capitolo non rigenera nessuna clip: costa solo il rimontaggio.',
      },
    ],
    related: ['studio-timeline', 'studio-regia', 'knowledge'],
    keywords: ['clip', 'rigenera', 'applica modifiche', 'copione', 'adatta alla durata', 'pronuncia', 'glossario'],
  },
  {
    id: 'studio-timeline',
    category: 'video',
    title: 'Studio video: la linea del tempo',
    summary: 'Tagliare, dividere, duplicare, riordinare ed eliminare i capitoli.',
    icon: 'timeline',
    time: '4 min',
    cost: 'free',
    needs: ['Un video creato «da video»'],
    blocks: [
      {
        kind: 'text',
        text: 'Nella scheda **Contenuti** dello Studio, sopra l’elenco dei copioni, c’è la **Linea del tempo**: ogni capitolo è largo quanto dura. Il colore dice a che punto è: verde clip aggiornata, giallo da rifare, rosso errore, grigio escluso, azzurro senza copione.',
      },
      {
        kind: 'steps',
        title: 'Cambiare il tratto di un capitolo',
        items: [
          { text: 'Clicca un capitolo sulla linea del tempo: si apre il video sorgente.' },
          { text: 'Trascina i cursori **Inizio** e **Fine**, oppure ferma il video nel punto giusto e premi **Inizia qui** / **Finisci qui**. **Guarda il tratto** lo riproduce.' },
          { text: 'Premi **Salva il tratto**. Per tornare al video intero usa **Usa tutto il video**.' },
          { text: 'Il copione di quel capitolo viene ritarato sulla nuova durata: usa **Adatta alla durata** per riscriverlo. Poi **Applica modifiche**.' },
        ],
      },
      {
        kind: 'steps',
        title: 'Riordinare, dividere, duplicare, eliminare',
        items: [
          { text: 'Per riordinare: trascina un capitolo nella nuova posizione, oppure usa le frecce **Sposta prima** / **Sposta dopo**.' },
          { text: 'Per dividere: porta il video nel punto in cui vuoi tagliare e premi **Dividi qui**. Il capitolo diventa due; il secondo parte senza copione.' },
          { text: 'Per duplicare: premi **Duplica** per aggiungere subito dopo un capitolo con lo stesso tratto (e senza copione).' },
          { text: 'Per eliminare: premi **Elimina** e conferma. Il capitolo, il suo copione e la sua clip escono dal video e gli altri si rinumerano.' },
          { text: 'I capitoli nuovi hanno il bordo azzurro: scrivi il loro copione (o usa **Adatta alla durata**), poi **Salva i copioni** e **Applica modifiche**.' },
        ],
      },
      {
        kind: 'callout',
        tone: 'warn',
        title: 'Da sapere',
        text: 'Le clip dei capitoli che restano non si rifanno. Se il video è diviso in sezioni, i capitoli si spostano solo dentro la loro sezione. Un capitolo non può superare i 4 minuti. Il capitolo nato da una divisione usa le immagini del tratto originale per l’AI: per il suo copione è meglio scriverlo a mano.',
      },
      {
        kind: 'callout',
        tone: 'info',
        title: 'Se voce e tratto non coincidono',
        text: 'Se il tratto è molto diverso dalla durata della voce, il video rallenta, accelera o si ferma sull’ultimo fotogramma. La barra delle parole e **Adatta alla durata** servono a evitarlo.',
      },
    ],
    related: ['studio-copioni', 'video-video'],
    keywords: ['taglia', 'dividi', 'duplica', 'elimina', 'riordina', 'trascina', 'timeline', 'montaggio', 'capitoli'],
  },
  {
    id: 'studio-regia',
    category: 'video',
    title: 'Studio video: regia e aspetto',
    summary: 'Disposizione di slide e avatar, inquadratura, resa dell’immagine, copertina e sottotitoli.',
    icon: 'director',
    time: '5 min',
    cost: 'credits',
    blocks: [
      {
        kind: 'steps',
        items: [
          { text: 'Nello Studio apri la scheda **Aspetto** (disponibile quando il video è montato).' },
          { text: 'Scegli la disposizione: **Regia automatica** (alterna le disposizioni), **Presentatore**, **Affiancata** o **Sovrimpressione**.' },
          { text: 'Regola l’avatar: **Inquadratura personalizzata** (**Zoom sul volto**, trascina il volto), resa dell’immagine (**Originale**, **Migliora**, **Luminoso**, **Caldo**, **Freddo**, **Professionale**), forma, bordo e dimensione.' },
          {
            text: 'Scegli dove applicare le modifiche: **Tutte le slide** oppure una sola. Clicca la miniatura di una slide per lavorare solo su quella: la barra ti dice cosa cambierà.',
          },
          { text: 'Premi **Applica modifiche**: il video viene rimontato.' },
        ],
      },
      {
        kind: 'steps',
        title: 'Copertina, schermata finale, sottotitoli e brand',
        items: [
          { text: 'Sempre nella scheda **Aspetto**, apri **Copertina, schermata finale, sottotitoli e brand**.' },
          { text: 'Aggiungi una copertina all’inizio e una schermata finale (con sottotitolo facoltativo), scegli il **Brand** per colori e logo e decidi se incidere i sottotitoli nel video.' },
        ],
      },
      {
        kind: 'callout',
        tone: 'cost',
        title: 'Nessuna clip rifatta',
        text: 'La regia rimonta il video ma non rigenera le clip con l’avatar: costa solo il montaggio. Puoi provare quante volte vuoi.',
      },
    ],
    related: ['studio-copioni', 'pubblica'],
    keywords: ['regia', 'layout', 'disposizione', 'inquadratura', 'avatar', 'sottotitoli', 'copertina', 'brand', 'schermata finale'],
  },

  // ---------------------------------------------------------------- Pubblicare
  {
    id: 'pubblica',
    category: 'publish',
    title: 'Anteprima ed esportazione SCORM',
    summary: 'Guardare il corso come lo vedrà chi lo segue e portarlo nel tuo LMS.',
    icon: 'publish',
    time: '3 min',
    cost: 'free',
    blocks: [
      {
        kind: 'steps',
        items: [
          { text: 'Apri il corso e guarda la scheda **Anteprima**: è ciò che vedrà chi lo segue.' },
          { text: 'Controlla che le lezioni siano **Pronte** o **Approvate** (vedi **Approva tutto**).' },
          { text: 'Vai alla scheda **Pubblica** e premi **Esporta SCORM**.' },
          { text: 'Scegli il **Brand** (colori e logo del pacchetto).' },
          { text: 'Scegli il **Profilo SCORM**: **SCORM 2004 4th Edition** (consigliato) oppure **SCORM 1.2** se il tuo LMS è più datato.' },
          { text: 'Se vuoi esportare anche elementi non ancora approvati, spunta **Consenti export con elementi non approvati**.' },
          { text: 'Facoltativo: **Ricerca semantica nel widget «Chiedi al corso»** migliora le risposte del widget, funziona offline e pesa pochi KB in più.' },
          { text: 'Premi **Genera pacchetto**, aspetta **Pacchetto pronto** e poi **Scarica .zip**.' },
          { text: 'Carica il file .zip nel tuo LMS come pacchetto SCORM.' },
        ],
      },
      {
        kind: 'callout',
        tone: 'tip',
        title: 'Video della libreria',
        text: 'I video con avatar creati nella libreria non si esportano in SCORM: nello Studio, scheda **Pubblica**, scarichi l’MP4.',
      },
      {
        kind: 'callout',
        tone: 'info',
        title: 'Avvisi',
        text: 'Dopo la generazione, se compaiono avvisi sotto «Pacchetto pronto» leggili: indicano ad esempio contenuti non approvati inclusi.',
      },
    ],
    related: ['brand', 'rientrare'],
    keywords: ['scorm', 'lms', 'esporta', 'zip', 'pacchetto', 'pubblicare', 'anteprima', 'moodle'],
  },
  {
    id: 'brand',
    category: 'publish',
    title: 'Brand: colori e logo',
    summary: 'Dare ai corsi, ai pacchetti e ai video l’aspetto della tua azienda.',
    icon: 'brand',
    time: '3 min',
    cost: 'free',
    blocks: [
      {
        kind: 'steps',
        items: [
          { text: 'Apri **Brand** dal menu e premi **Nuovo brand**: scegli nome, logo, colori e font.' },
          { text: 'Per un corso scegli il brand nella scheda **Aspetto** (insieme a copertina, stile, voce di narrazione e docente).' },
          { text: 'Nell’esportazione SCORM scegli il brand nel campo **Brand**.' },
          { text: 'Nei video con avatar il brand si sceglie in **Brand (colori e logo)** e nella scheda **Aspetto**.' },
          { text: 'Nei **Social** il brand si sceglie nelle **Impostazioni** del filone: dà colori e logo ai video e alle copertine, con scheda iniziale e logo a scelta (vedi [[social|Creare contenuti per i social]]).' },
        ],
      },
      {
        kind: 'callout',
        tone: 'info',
        title: 'Brand della piattaforma e brand dei corsi',
        text: 'Il marchio di K Coach nell’applicazione è fisso e non si cambia. Qui scegli invece il brand dei tuoi corsi, pacchetti e video.',
      },
    ],
    action: { label: 'Apri i Brand', href: '/brands/' },
    related: ['pubblica', 'studio-regia', 'social'],
    keywords: ['logo', 'colori', 'aspetto', 'docente', 'copertina', 'social'],
  },

  // ---------------------------------------------------------------- Problemi
  {
    id: 'problemi',
    category: 'help',
    title: 'Messaggi comuni e cosa fare',
    summary: 'Cosa significa e come si risolve ciò che può comparire.',
    icon: 'help',
    time: '3 min',
    cost: 'free',
    blocks: [
      {
        kind: 'table',
        head: ['Cosa vedi', 'Cosa fare'],
        rows: [
          ['Pulsante bloccato e avviso **Ricarica**', 'I crediti non bastano per il massimo. Ricarica dal **Wallet** (titolare dell’azienda) o riduci ciò che generi. Vedi [[crediti|Crediti e wallet]].'],
          ['**Generazione interrotta**', 'Leggi il motivo. Se sono i crediti, ricarica e premi **Riprendi la generazione**: ciò che è fatto non si paga di nuovo. Per i video puoi anche cambiare avatar o voce.'],
          ['**Copione troppo lungo per la durata del video**', 'Accorcialo, oppure usa **Adatta alla durata**. Non puoi approvare finché un copione supera la durata.'],
          ['Barra delle parole gialla', 'Il copione è troppo corto: l’avatar finisce prima del video. Allungalo o usa **Adatta alla durata**.'],
          ['**Clip con errore**', 'Premi di nuovo **Applica modifiche**: si riprovano le clip da fare.'],
          ['**Il video non è aggiornato**', 'Le clip sono più nuove del video: premi **Applica modifiche** per rimontarlo.'],
          ['**Video non leggibile dal browser**', 'Converti il file in MP4 (H.264) e ricaricalo.'],
          ['**Risoluzione troppo alta**', 'Esporta il video in 1080p (1920×1080) e ricaricalo.'],
          ['Il capitolo dura più di 4 minuti', 'Accorcia il tratto o aggiungi uno spezzone: ogni capitolo ha un massimo di 4 minuti.'],
          ['**Knowledge troppo lunga**', 'Crea una __knowledge strutturata__ dalla pagina **Knowledge** e usa quella. Vedi [[knowledge|Usare la knowledge]].'],
          ['Documento con stato **Errore** nella Knowledge', 'Premi **Riprocessa documento**; se l’errore si ripete, controlla che il file non sia protetto da password o vuoto.'],
          ['Conversione del PDF lenta', 'Con molte pagine può volerci qualche minuto: non chiudere la pagina finché non vedi «N slide pronte».'],
          ['**Montaggio in corso: riprova a fine lavoro**', 'Un’operazione è già in corso su quel video: aspetta che finisca, poi ripeti.'],
          ['Una lezione è **Da aggiornare**', 'Hai cambiato formato o impostazioni dopo la generazione. Premi **Rigenera** se vuoi allinearla.'],
        ],
      },
      {
        kind: 'callout',
        tone: 'tip',
        title: 'Ancora bloccato?',
        text: 'Annota il messaggio esatto e il nome del corso o del video: ci permette di trovare il problema molto più in fretta.',
      },
    ],
    keywords: ['errore', 'non funziona', 'bloccato', 'fallito', 'problema', 'aiuto', 'messaggio'],
  },
];

/** Normalizza per la ricerca: minuscole, senza accenti né marcatori. */
export function normalizeForSearch(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\*\*|__|\[\[[^|\]]*\||\]\]/g, '');
}

/** Tutto il testo di una guida, per la ricerca. */
export function guideSearchText(g: HelpGuide): string {
  const parts: string[] = [g.title, g.summary, ...(g.keywords ?? []), ...(g.needs ?? [])];
  for (const b of g.blocks) {
    if (b.kind === 'text') parts.push(b.text);
    else if (b.kind === 'steps') parts.push(b.title ?? '', ...b.items.flatMap((i) => [i.text, i.detail ?? '']));
    else if (b.kind === 'list') parts.push(b.title ?? '', ...b.items);
    else if (b.kind === 'table') parts.push(...b.head, ...b.rows.flat());
    else parts.push(b.title ?? '', b.text);
  }
  return normalizeForSearch(parts.join(' \n '));
}
