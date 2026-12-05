import Link from 'next/link';
import { ArrowRight, Check, ChevronDown, Database, FileCheck2, FolderTree, Gauge, KeyRound, Layers, ScrollText, ShieldCheck, Sparkles, Timer, Upload, Wand2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { HeroMock } from '@/components/landing/hero-mock';
import { FeatureExplorer } from '@/components/landing/feature-explorer';
import { AskDemo, BrandDemo, CostDemo, LessonFormats, PodcastDemo, SocialDemo, StudioDemo } from '@/components/landing/demos';
import { Reveal } from '@/components/landing/reveal';

const STEPS: Array<{ icon: LucideIcon; title: string; desc: string }> = [
  { icon: Upload, title: 'Carica la conoscenza', desc: 'Documenti, PDF e materiali aziendali entrano nella Knowledge e diventano la base di ogni contenuto.' },
  { icon: Wand2, title: 'Genera e rifinisci', desc: 'L’AI scrive corsi, video, podcast e post. Tu correggi, approvi e controlli i costi prima di partire.' },
  { icon: FileCheck2, title: 'Pubblica ovunque', desc: 'Pacchetto SCORM per l’LMS, video e audio da scaricare, kit social per ogni piattaforma.' },
];

const TRUST: Array<{ icon: LucideIcon; title: string; desc: string }> = [
  { icon: Layers, title: 'Dati separati per azienda', desc: 'Ogni cliente lavora nel proprio spazio: l’isolamento è garantito dal database, non solo dall’applicazione.' },
  { icon: KeyRound, title: 'Accessi e ruoli', desc: 'Accesso unico (SSO) e quattro ruoli, dal proprietario a chi può solo leggere.' },
  { icon: ScrollText, title: 'Registro delle attività', desc: 'Chi ha fatto cosa e quando, consultabile in ogni momento nella sezione Audit.' },
  { icon: Gauge, title: 'Costi sotto controllo', desc: 'Preventivo in crediti prima di ogni generazione e consumi sempre visibili.' },
  { icon: FolderTree, title: 'Un posto per tutto il team', desc: 'Corsi in cartelle, libreria condivisa di video e immagini con l’indicazione di dove sono usati, brand multipli.' },
  { icon: Timer, title: 'Lavori lunghi in background', desc: 'Corsi, clip con avatar e montaggi girano sul server: chiudi la pagina e ritrovi il lavoro dove era arrivato.' },
];


const CATALOG: Array<{ title: string; items: string[] }> = [
  {
    title: 'Creare',
    items: [
      'Corso da un argomento, con fonti cercate per te (da 1 a 25)',
      'Corso dai tuoi documenti: PDF, Word, PowerPoint, Excel, testo, sottotitoli',
      'Video con avatar da un PDF di slide, con copioni da rivedere',
      'Video con avatar dai tuoi video, un capitolo per video',
      'Podcast con 1-4 conduttori virtuali e puntate scritte dall’AI',
      'Contenuti social per LinkedIn, Instagram, TikTok, YouTube Shorts, Facebook e X',
      'Avatar da foto o da descrizione, con la voce a tua scelta',
      'Corsi in italiano, English, Español, Français e Deutsch',
    ],
  },
  {
    title: 'Rifinire',
    items: [
      'Editor a blocchi: aggiungi, duplica, elimina e riordina trascinando',
      'Rigenera una lezione con un’istruzione («tono più formale»)',
      'Immagini generate dall’AI, foto stock o dalla tua libreria',
      'Voce narrante standard o Voce HD',
      'Video YouTube e Vimeo, o caricati, con trascrizione modificabile',
      'Test intermedi e test finale, creati, rifatti o tolti con un clic',
      'Approvazione lezione per lezione, oppure «Approva tutto»',
      'Quattro formati: studio, video, pillola e pillola interattiva',
    ],
  },
  {
    title: 'Studio video',
    items: [
      'Copioni modificabili con barra delle parole e «Adatta alla durata»',
      'Linea del tempo: taglia, dividi, duplica, riordina i capitoli',
      'Regia: automatica, presentatore, affiancata o sovrimpressione',
      'Inquadratura, zoom sul volto e resa dell’immagine',
      'Glossario di pronuncia per nomi e sigle',
      'Copertina, schermata finale e sottotitoli incisi',
      'Si rifanno solo le clip il cui copione è cambiato',
      'Sezioni con un quiz ciascuna per le presentazioni lunghe',
    ],
  },
  {
    title: 'Pubblicare',
    items: [
      'Anteprima come la vedrà chi studia',
      'Pacchetto SCORM 2004 4th Edition o SCORM 1.2',
      '«Chiedi al corso» dentro il pacchetto, con ricerca semantica opzionale',
      'MP4 per i video della libreria',
      'Feed RSS per Spotify e Apple Podcasts, privato o pubblico',
      'Kit social con una cartella per piattaforma: video, copertina, .srt e testo',
      'Invio a Make, Zapier e n8n solo con il tuo clic',
      'Formato Tormentone: problema, urlo del brand, logo a tutto schermo',
    ],
  },
  {
    title: 'Organizzare',
    items: [
      'Knowledge globale riusabile, con stato In coda, Elaborazione, Pronto',
      'Knowledge strutturata: sintesi, argomenti e glossario dai tuoi file',
      'Knowledge per singolo capitolo nei video',
      'Libreria media condivisa, con l’indicazione di dove ogni file è usato',
      'Corsi in cartelle e più brand con colori, logo e font',
      'Dashboard con scorciatoie, ultimi lavori e contatori',
      'Generazioni lunghe in background: chiudi la pagina e riprendi dopo',
      'Idee salvate nei filoni social e nei podcast',
    ],
  },
  {
    title: 'Controllare',
    items: [
      'Preventivo massimo in crediti prima di ogni generazione',
      'Wallet personale e wallet azienda, con ricarica da carta',
      'Crediti usati per ogni corso nella scheda Pubblica',
      'Pagina Utilizzo con consumi e funzioni del piano',
      'Registro Audit di tutte le operazioni',
      'Utenti con quattro ruoli e dati separati per azienda',
      'Avatar visibili a tutta l’azienda o solo ad alcuni utenti',
      'Consenso richiesto per gli avatar da foto',
    ],
  },
];

const ECO: Array<[string, string | null, boolean]> = [
  ['K Coach', '/landing/eco/k-coach.png', true],
  ['K LMS', null, false],
  ['K Manager', '/landing/eco/k-manager.png', false],
  ['K Live', '/landing/eco/k-live.png', false],
  ['K Dataroom', '/landing/eco/k-dataroom.png', false],
];

const STATS: Array<[string, string]> = [
  ['6', 'piattaforme social'],
  ['2', 'standard SCORM'],
  ['4', 'formati di lezione'],
  ['5', 'lingue per i corsi'],
];

const FAQ: Array<[string, string]> = [
  ['Funziona con il mio LMS?', 'Esporti un pacchetto SCORM 2004 4th Edition (consigliato) oppure SCORM 1.2 per gli LMS più datati, e lo carichi come qualsiasi altro corso. I video con avatar creati nella libreria non si esportano in SCORM: si scarica l’MP4.'],
  ['Posso partire dai miei documenti?', 'Sì. Accetta PDF, Word, PowerPoint, Excel, file di testo e sottotitoli. Scegli tu quali documenti pesano su ogni corso, copione o capitolo. In alternativa descrivi un argomento e la piattaforma cerca le fonti.'],
  ['L’AI pubblica contenuti senza che io li veda?', 'No. Rivedi e correggi tutto, approvi lezione per lezione, e i contenuti social partono verso un’integrazione (Make, Zapier, n8n) solo con il tuo clic. Un’uscita approvata e poi modificata torna in bozza.'],
  ['Quanto costa generare?', 'Creare corsi e podcast non costa nulla: i crediti si usano quando generi lezioni, test, copioni, clip o audio. Vedi sempre il massimo prima di partire e paghi solo quanto viene usato davvero. Se i crediti finiscono, ricarichi e riprendi da dove eri arrivato senza pagare due volte.'],
  ['Posso usare il volto di una persona per l’avatar?', 'L’avatar da foto richiede il consenso della persona ritratta. In alternativa puoi creare un personaggio sintetico da una descrizione, che non ritrae nessuno. L’avatar addestrato su un tuo video (digital twin) non è attivo per tutte le aziende.'],
  ['I dati di aziende diverse restano separati?', 'Sì. Ogni azienda lavora nel proprio spazio e l’isolamento è garantito dal database. Gli accessi hanno quattro ruoli e ogni operazione è nel registro Audit.'],
  ['Posso usare più brand?', 'Sì. Crei un brand per ogni cliente, reparto o linea di prodotto e lo applichi a corsi, pacchetti SCORM, video e contenuti social.'],
  ['Cosa succede se chiudo la pagina durante una generazione?', 'Le generazioni lunghe girano sul server. Chiudi pure il browser e torna dopo: ritrovi il lavoro dove era arrivato.'],
];

/**
 * Home per chi non ha ancora fatto l'accesso: presenta il prodotto e porta all'area di lavoro
 * (il controllo dell'accesso vero è nella sezione (app)).
 */
export default function HomePage() {
  return (
    <main className="min-h-dvh bg-background">
      {/* Header d'ecosistema: barra scura full-width, logo a sinistra, azione a destra. */}
      <header className="eco-header sticky top-0 z-30">
        <div className="mx-auto flex h-[63px] max-w-[1360px] items-center justify-between px-5 sm:px-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/kcoach-wordmark-white.png" alt="K Coach" className="h-[30px] w-auto object-contain" />
          <nav aria-label="Sezioni" className="hidden items-center gap-7 text-sm text-white/70 md:flex">
            <a href="#funzioni" className="transition-colors hover:text-white">Cosa fa</a>
            <a href="#prova" className="transition-colors hover:text-white">Provalo</a>
            <a href="#tutto" className="transition-colors hover:text-white">Tutto incluso</a>
            <a href="#sicurezza" className="transition-colors hover:text-white">Sicurezza</a>
            <a href="#faq" className="transition-colors hover:text-white">Domande</a>
          </nav>
          <Link
            href="/dashboard"
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-[hsl(var(--platform-accent))] px-4 text-sm font-semibold text-[hsl(160_24%_6%)] transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            Accedi <ArrowRight className="size-4" />
          </Link>
        </div>
      </header>

      {/* Hero */}
      <section className="landing-hero relative overflow-hidden bg-[hsl(160_24%_6%)] text-white">
        <div className="landing-grid pointer-events-none absolute inset-0" aria-hidden />
        <div className="landing-aurora pointer-events-none absolute inset-x-0 top-0 h-[520px]" aria-hidden />
        <div className="relative mx-auto max-w-[1360px] px-5 pb-16 pt-16 sm:px-8 md:pb-24 md:pt-24">
          <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-xs font-medium text-white/80 backdrop-blur">
              <Sparkles className="size-3.5 text-[hsl(var(--platform-accent))]" /> Piattaforma di formazione con AI · ecosistema Knowkube
            </span>
            <h1 className="mt-6 text-balance text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl md:text-6xl">
              La formazione della tua azienda,{' '}
              <span className="bg-gradient-to-r from-emerald-300 via-[hsl(var(--platform-accent))] to-teal-300 bg-clip-text text-transparent">creata con l’AI</span> e pronta per ogni LMS.
            </h1>
            <p className="mt-6 max-w-2xl text-pretty text-base leading-relaxed text-white/70 md:text-lg">
              Parti dai tuoi documenti: K Coach scrive corsi interattivi, video con avatar, podcast e contenuti social con il tuo brand. Rivedi e approvi tu, poi esporti in SCORM.
            </p>
            <div className="mt-9 flex flex-col items-center gap-3 sm:flex-row">
              <Link
                href="/dashboard"
                className="inline-flex h-12 items-center gap-2 rounded-xl bg-[hsl(var(--platform-accent))] px-7 text-base font-semibold text-[hsl(160_24%_6%)] shadow-[0_10px_40px_-8px_hsl(var(--platform-accent)/0.6)] transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              >
                Entra nella piattaforma <ArrowRight className="size-5" />
              </Link>
              <a
                href="#funzioni"
                className="inline-flex h-12 items-center rounded-xl border border-white/20 px-7 text-base font-medium text-white/90 transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              >
                Scopri cosa puoi fare
              </a>
            </div>
            <ul className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 text-xs text-white/55">
              {['SCORM 1.2 e 2004', 'Più brand', 'Revisione umana', 'Audit completo'].map((t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <span className="size-1 rounded-full bg-[hsl(var(--platform-accent))]" /> {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-14 md:mt-20">
            <HeroMock />
          </div>
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-background" aria-hidden />
      </section>

      {/* Numeri */}
      <section aria-label="In numeri" className="border-b">
        <dl className="mx-auto grid max-w-[1360px] grid-cols-2 gap-y-6 px-5 py-10 sm:px-8 md:grid-cols-4">
          {STATS.map(([n, l]) => (
            <div key={l} className="text-center">
              <dt className="text-4xl font-bold tracking-tight text-primary md:text-5xl">{n}</dt>
              <dd className="mt-1 text-sm text-muted-foreground">{l}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Funzioni */}
      <section id="funzioni" className="scroll-mt-20 py-20 md:py-28">
        <div className="mx-auto max-w-[1360px] px-5 sm:px-8">
          <Reveal className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-primary">Cosa fa</p>
            <h2 className="mt-3 text-balance text-3xl font-bold tracking-tight md:text-4xl">Un’unica fonte, tutti i formati</h2>
            <p className="mt-4 text-pretty text-muted-foreground md:text-lg">
              Lavori una volta sola sulla conoscenza della tua azienda e la trasformi in corsi, video, audio e post, sempre con il tuo aspetto. Scegli un’area per vedere cosa ottieni.
            </p>
          </Reveal>
          <Reveal className="mt-12" delay={80}>
            <FeatureExplorer />
          </Reveal>
        </div>
      </section>

      {/* Formati di lezione */}
      <section id="prova" className="scroll-mt-20 border-y bg-muted/40 py-20 md:py-28">
        <div className="mx-auto max-w-[1360px] px-5 sm:px-8">
          <Reveal className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-primary">Provalo</p>
            <h2 className="mt-3 text-balance text-3xl font-bold tracking-tight md:text-4xl">Il formato giusto per ogni lezione</h2>
            <p className="mt-4 text-pretty text-muted-foreground md:text-lg">Dalla lezione di studio alla storia a bivi: scegli il formato e vedi com’è fatto.</p>
          </Reveal>
          <Reveal className="mt-12" delay={80}>
            <LessonFormats />
          </Reveal>
        </div>
      </section>

      {/* Chiedi al corso */}
      <section className="py-20 md:py-28">
        <div className="mx-auto grid max-w-[1360px] items-center gap-12 px-5 sm:px-8 lg:grid-cols-2">
          <Reveal>
            <p className="text-sm font-semibold uppercase tracking-wider text-primary">Chiedi al corso</p>
            <h2 className="mt-3 text-balance text-3xl font-bold tracking-tight md:text-4xl">Chi studia può fare domande, e ottiene risposte dal corso</h2>
            <p className="mt-4 text-pretty text-muted-foreground md:text-lg">
              Un assistente dentro il corso risponde usando solo i contenuti del corso e indica da quale lezione arriva ogni risposta. Se l’informazione non c’è, lo dice.
            </p>
            <ul className="mt-6 space-y-3 text-sm">
              {[
                'Funziona nell’anteprima e nel pacchetto SCORM esportato',
                'La ricerca semantica è opzionale: migliora le risposte, funziona anche offline e pesa pochi KB in più',
                'Gli indirizzi lunghi nelle fonti sono accorciati, senza scorrimenti laterali',
              ].map((t) => (
                <li key={t} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                  <span className="text-foreground/85">{t}</span>
                </li>
              ))}
            </ul>
          </Reveal>
          <Reveal delay={100}>
            <AskDemo />
          </Reveal>
        </div>
      </section>

      {/* Studio video */}
      <section className="border-y bg-[hsl(160_24%_6%)] py-20 text-white md:py-28">
        <div className="mx-auto max-w-[1360px] px-5 sm:px-8">
          <Reveal className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-emerald-300">Studio video</p>
            <h2 className="mt-3 text-balance text-3xl font-bold tracking-tight md:text-4xl">Cambi un copione e rifai solo quella clip</h2>
            <p className="mt-4 text-pretty text-white/65 md:text-lg">
              Le clip con l’avatar sono la parte che costa di più, quindi si rifanno soltanto se il loro copione cambia. Cambiare regia, inquadratura o copertina costa solo il rimontaggio. Provalo qui sotto.
            </p>
          </Reveal>
          <Reveal className="mx-auto mt-12 max-w-5xl" delay={80}>
            <StudioDemo />
          </Reveal>
          <Reveal className="mx-auto mt-10 grid max-w-5xl gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4" delay={120}>
            {[
              ['Linea del tempo', 'Taglia, dividi, duplica e riordina i capitoli.'],
              ['Regia', 'Regia automatica, presentatore, affiancata o sovrimpressione.'],
              ['Aspetto', 'Inquadratura, resa dell’immagine, copertina e schermata finale.'],
              ['Sottotitoli e brand', 'Incisi nel video, con i colori e il logo del tuo brand.'],
            ].map(([t, d]) => (
              <div key={t} className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
                <p className="font-semibold">{t}</p>
                <p className="mt-1 text-white/60">{d}</p>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      {/* Social */}
      <section className="py-20 md:py-28">
        <div className="mx-auto max-w-[1360px] px-5 sm:px-8">
          <Reveal className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-primary">Contenuti social</p>
            <h2 className="mt-3 text-balance text-3xl font-bold tracking-tight md:text-4xl">Un’idea, un video, il testo giusto per ogni piattaforma</h2>
            <p className="mt-4 text-pretty text-muted-foreground md:text-lg">
              Scegli il formato e la piattaforma: vedi come apparirà il post, con i limiti di testo, hashtag e durata di ognuna.
            </p>
          </Reveal>
          <Reveal className="mt-12" delay={80}>
            <SocialDemo />
          </Reveal>
          <Reveal className="mx-auto mt-12 grid max-w-5xl gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4" delay={120}>
            {[
              ['Idee che restano', 'L’AI propone spunti e li salva nel filone finché non li elimini tu.'],
              ['Un’immagine per battuta', 'La rigeneri con l’AI oppure carichi la tua (JPG, PNG o WebP).'],
              ['Kit e integrazioni', 'Scarichi una cartella per piattaforma o invii a Make, Zapier e n8n con un clic.'],
              ['Segni cosa è uscito', 'Registri ogni pubblicazione, con il link del post se vuoi.'],
            ].map(([t, d]) => (
              <div key={t} className="rounded-xl border bg-card p-4 shadow-card">
                <p className="font-semibold">{t}</p>
                <p className="mt-1 text-muted-foreground">{d}</p>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      {/* Podcast */}

      <section className="border-y bg-[hsl(160_24%_6%)] py-20 text-white md:py-28">
        <div className="mx-auto max-w-[1360px] px-5 sm:px-8">
          <Reveal className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-emerald-300">Podcast</p>
            <h2 className="mt-3 text-balance text-3xl font-bold tracking-tight md:text-4xl">Una serie con conduttori virtuali, da ascoltare ovunque</h2>
            <p className="mt-4 text-pretty text-white/65 md:text-lg">
              Scegli i partecipanti, descrivi la puntata e parti dai tuoi documenti: l’AI scrive il copione, tu lo correggi e registri le voci. Poi pubblichi con un feed RSS. Provalo qui sotto.
            </p>
          </Reveal>
          <Reveal className="mt-12" delay={80}>
            <PodcastDemo />
          </Reveal>
          <Reveal className="mx-auto mt-10 grid max-w-5xl gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4" delay={120}>
            {[
              ['Linea editoriale', 'Tema, ritmo e stile della conversazione e pubblico di riferimento.'],
              ['Proponi idee', 'L’AI suggerisce gli argomenti delle prossime puntate e li salva.'],
              ['Fonti per puntata', 'Con documenti o articoli la puntata si basa su quelli.'],
              ['Le tue voci', 'Crei nuove voci dalla pagina Podcast, dove disponibile sul tuo account.'],
            ].map(([t, d]) => (
              <div key={t} className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
                <p className="font-semibold">{t}</p>
                <p className="mt-1 text-white/60">{d}</p>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      {/* Brand */}
      <section className="border-y bg-muted/40 py-20 md:py-28">
        <div className="mx-auto max-w-[1360px] px-5 sm:px-8">
          <Reveal className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-primary">Brand</p>
            <h2 className="mt-3 text-balance text-3xl font-bold tracking-tight md:text-4xl">Tutto ha il tuo aspetto</h2>
            <p className="mt-4 text-pretty text-muted-foreground md:text-lg">
              Colori e logo valgono per corsi, pacchetti SCORM, video e copertine. Nei video social puoi aprire con una scheda del brand e scegliere se mostrare il logo. Prova con il tuo nome.
            </p>
          </Reveal>
          <Reveal className="mt-12" delay={80}>
            <BrandDemo />
          </Reveal>
        </div>
      </section>

      {/* Catalogo */}

      <section id="tutto" className="scroll-mt-20 py-20 md:py-28">
        <div className="mx-auto max-w-[1360px] px-5 sm:px-8">
          <Reveal className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-primary">Tutto incluso</p>
            <h2 className="mt-3 text-balance text-3xl font-bold tracking-tight md:text-4xl">Ogni funzione, in un colpo d’occhio</h2>
            <p className="mt-4 text-pretty text-muted-foreground md:text-lg">Quello che trovi oggi nella piattaforma, dall’idea alla pubblicazione.</p>
          </Reveal>
          <div className="mt-12 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {CATALOG.map((g, i) => (
              <Reveal key={g.title} delay={(i % 3) * 70}>
                <div className="h-full rounded-2xl border bg-card p-6 shadow-card">
                  <h3 className="text-lg font-bold tracking-tight">{g.title}</h3>
                  <ul className="mt-4 space-y-2.5 text-sm">
                    {g.items.map((t) => (
                      <li key={t} className="flex items-start gap-2.5">
                        <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                        <span className="text-foreground/85">{t}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Costi */}
      <section className="py-20 md:py-28">
        <div className="mx-auto grid max-w-[1360px] items-center gap-12 px-5 sm:px-8 lg:grid-cols-2">
          <Reveal>
            <p className="text-sm font-semibold uppercase tracking-wider text-primary">Costi</p>
            <h2 className="mt-3 text-balance text-3xl font-bold tracking-tight md:text-4xl">Sai quanto spendi prima di premere il pulsante</h2>
            <ul className="mt-6 space-y-3.5 text-sm">
              {[
                'Creare un corso o un podcast non costa nulla: i crediti si usano quando generi.',
                'Prima di ogni generazione vedi un massimo; paghi solo quanto viene usato davvero.',
                'Se annulli, paghi solo ciò che era già stato generato.',
                'Se i crediti finiscono a metà, ricarichi e riprendi senza ripagare ciò che è già fatto.',
                'Wallet personale e wallet azienda, con i movimenti e il dettaglio per corso.',
              ].map((t) => (
                <li key={t} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                  <span className="text-foreground/85">{t}</span>
                </li>
              ))}
            </ul>
          </Reveal>
          <Reveal delay={100}>
            <CostDemo />
          </Reveal>
        </div>
      </section>

      {/* Come funziona */}
      <section id="come-funziona" className="scroll-mt-20 border-y bg-muted/40 py-20 md:py-28">
        <div className="mx-auto max-w-[1360px] px-5 sm:px-8">
          <Reveal className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-primary">Come funziona</p>
            <h2 className="mt-3 text-balance text-3xl font-bold tracking-tight md:text-4xl">Dal documento al contenuto pubblicato</h2>
          </Reveal>
          <ol className="relative mt-14 grid gap-6 md:grid-cols-3">
            <div className="pointer-events-none absolute left-[16%] right-[16%] top-7 hidden h-px bg-gradient-to-r from-transparent via-primary/30 to-transparent md:block" aria-hidden />
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative flex flex-col items-center text-center">
                <Reveal delay={i * 100} className="flex flex-col items-center">
                  <div className="relative grid size-14 place-items-center rounded-2xl border bg-card shadow-card">
                    <s.icon className="size-6 text-primary" />
                    <span className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{i + 1}</span>
                  </div>
                  <h3 className="mt-5 text-lg font-semibold">{s.title}</h3>
                  <p className="mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">{s.desc}</p>
                </Reveal>
              </li>
            ))}
          </ol>
          <p className="mx-auto mt-12 flex max-w-xl items-center justify-center gap-2 text-center text-sm text-muted-foreground">
            <Database className="size-4 shrink-0 text-primary" /> Niente viene pubblicato da solo: ogni contenuto passa dalla tua approvazione.
          </p>
        </div>
      </section>

      {/* Sicurezza */}
      <section id="sicurezza" className="scroll-mt-20 py-20 md:py-28">
        <div className="mx-auto grid max-w-[1360px] gap-12 px-5 sm:px-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center">
          <Reveal>
            <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-primary">
              <ShieldCheck className="size-4" /> Pensata per le aziende
            </p>
            <h2 className="mt-3 text-balance text-3xl font-bold tracking-tight md:text-4xl">Controllo, tracciabilità e costi chiari</h2>
            <p className="mt-4 text-pretty text-muted-foreground md:text-lg">
              Più persone, più clienti, più brand nello stesso posto, senza mescolare i dati e senza sorprese sulla spesa.
            </p>
          </Reveal>
          <div className="grid gap-4 sm:grid-cols-2">
            {TRUST.map((t, i) => (
              <Reveal key={t.title} delay={(i % 2) * 80 + Math.floor(i / 2) * 60}>
                <div className="h-full rounded-2xl border bg-card p-5 shadow-card">
                  <t.icon className="size-5 text-primary" />
                  <h3 className="mt-3 font-semibold">{t.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{t.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Ecosistema */}

      <section className="border-y bg-muted/40 py-16">
        <div className="mx-auto flex max-w-[1360px] flex-col items-center gap-8 px-5 text-center sm:px-8">
          <Reveal>
            <p className="text-sm font-semibold uppercase tracking-wider text-primary">Ecosistema Knowkube</p>
            <h2 className="mt-2 text-balance text-2xl font-bold tracking-tight md:text-3xl">K Coach è uno dei prodotti Knowkube</h2>
          </Reveal>
          <ul className="grid w-full max-w-4xl grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {ECO.map(([n, src, here]) => (
              <li
                key={n}
                aria-current={here ? 'true' : undefined}
                className={`flex flex-col items-center gap-3 rounded-2xl border bg-card p-5 shadow-card ${here ? 'ring-2 ring-primary' : ''}`}
              >
                {src ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={src} alt="" width={56} height={56} className="size-14 rounded-2xl" />
                ) : (
                  <span aria-hidden className="grid size-14 place-items-center rounded-2xl bg-slate-800 text-2xl font-black text-white">
                    K<span className="text-emerald-400">.</span>
                  </span>
                )}
                <span className="text-sm font-semibold">{n}</span>
                {here && <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">Sei qui</span>}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Domande */}
      <section id="faq" className="scroll-mt-20 py-20 md:py-28">
        <div className="mx-auto max-w-3xl px-5 sm:px-8">
          <Reveal className="text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-primary">Domande frequenti</p>
            <h2 className="mt-3 text-balance text-3xl font-bold tracking-tight md:text-4xl">Quello che chiedono tutti</h2>
          </Reveal>
          <div className="mt-10 divide-y rounded-2xl border bg-card shadow-card">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-md text-left font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {q}
                  <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180" aria-hidden />
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Chiamata finale */}
      <section className="px-5 pb-20 sm:px-8 md:pb-28">
        <div className="landing-cta relative mx-auto max-w-[1360px] overflow-hidden rounded-3xl bg-[hsl(160_24%_6%)] px-6 py-16 text-center text-white md:py-20">
          <div className="landing-grid pointer-events-none absolute inset-0 opacity-60" aria-hidden />
          <div className="landing-aurora pointer-events-none absolute inset-x-0 top-0 h-72 opacity-80" aria-hidden />
          <div className="relative mx-auto max-w-2xl">
            <h2 className="text-balance text-3xl font-bold tracking-tight md:text-4xl">Pronto a creare il tuo prossimo corso?</h2>
            <p className="mt-4 text-white/70 md:text-lg">Accedi e parti da un brief o dai tuoi documenti.</p>
            <Link
              href="/dashboard"
              className="mt-8 inline-flex h-12 items-center gap-2 rounded-xl bg-[hsl(var(--platform-accent))] px-8 text-base font-semibold text-[hsl(160_24%_6%)] shadow-[0_10px_40px_-8px_hsl(var(--platform-accent)/0.6)] transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            >
              Entra nella piattaforma <ArrowRight className="size-5" />
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t py-8">
        <div className="mx-auto flex max-w-[1360px] flex-col items-center justify-between gap-3 px-5 text-sm text-muted-foreground sm:flex-row sm:px-8">
          <p>© {new Date().getFullYear()} K Coach · parte dell’ecosistema Knowkube</p>
          <Link href="/login" className="hover:text-foreground">Accedi</Link>
        </div>
      </footer>
    </main>
  );
}
