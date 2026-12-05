'use client';
import * as React from 'react';
import { BookOpen, Check, Clapperboard, Database, FileText, Mic, Package, Palette, Share2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import { sceneArt } from './art';

/* ───────────────────────── Visual di ogni scheda (disegnati in CSS, decorativi) ───────────────────────── */

const FRAME = 'relative overflow-hidden rounded-xl border border-white/10 bg-[hsl(160_20%_9%)] p-4 text-white shadow-inner sm:p-5';

function CoursesVisual() {
  const sources = [
    ['Da un argomento', 'Cerca le fonti migliori'],
    ['Dal mio materiale', 'PDF, Word, PowerPoint…'],
    ['Video con avatar', 'Da slide o da video'],
  ];
  const formats = ['Lezione di studio', 'Lezione con video', 'Pillola', 'Pillola interattiva'];
  return (
    <div className={FRAME}>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-white/40">1 · Sorgente</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        {sources.map(([t, d], i) => (
          <div key={t} className={cn('rounded-lg border p-3', i === 1 ? 'border-emerald-400/50 bg-emerald-400/10' : 'border-white/10 bg-white/[0.04]')}>
            <p className="text-[13px] font-semibold">{t}</p>
            <p className="mt-0.5 text-[11px] text-white/55">{d}</p>
          </div>
        ))}
      </div>
      <p className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-white/40">2 · Lezioni e formato</p>
      <ul className="mt-2 space-y-1.5">
        {[
          ['Perché la sicurezza conta', 0],
          ['Riconoscere i rischi', 2],
          ['Cosa fare in caso di emergenza', 3],
        ].map(([t, f]) => (
          <li key={String(t)} className="flex items-center gap-2 rounded-lg bg-white/[0.05] px-3 py-2 text-[13px]">
            <span className="grid size-5 place-items-center rounded-full bg-emerald-400/20 text-[10px] text-emerald-300">
              <Check className="size-3" />
            </span>
            <span className="min-w-0 flex-1 truncate">{t}</span>
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-white/70">{formats[f as number]}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
        <span className="rounded-full bg-amber-400/15 px-2.5 py-0.5 text-amber-200">Test a fine modulo</span>
        <span className="rounded-full bg-amber-400/15 px-2.5 py-0.5 text-amber-200">Test finale</span>
        <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-white/65">Italiano · English · Español · Français · Deutsch</span>
      </div>
    </div>
  );
}

function VideoVisual() {
  const chapters = [
    ['bg-emerald-400', 'w-[18%]'],
    ['bg-emerald-400', 'w-[22%]'],
    ['bg-emerald-400', 'w-[16%]'],
    ['bg-amber-400', 'w-[24%]'],
    ['bg-emerald-400', 'w-[20%]'],
  ];
  return (
    <div className={FRAME}>
      <div className="grid gap-3 sm:grid-cols-[1.6fr_1fr]">
        <div className="relative aspect-video overflow-hidden rounded-lg ring-1 ring-white/10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={sceneArt('learn', '#1d4ed8', '#0b1b3a')} alt="" className="absolute inset-0 size-full object-cover" />
          <div className="absolute bottom-2 right-2 size-16 overflow-hidden rounded-full border-2 border-white/80 bg-slate-200 sm:size-20">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={sceneArt('office', '#fde68a', '#f59e0b')} alt="" className="size-full object-cover object-[50%_28%] scale-[2.2]" />
          </div>
          <span className="absolute left-2 top-2 rounded bg-black/55 px-1.5 py-0.5 text-[10px]">Slide 4 · avatar</span>
        </div>
        <div className="space-y-2 text-[12px]">
          <p className="font-semibold text-white/85">Copione del capitolo</p>
          <div className="space-y-1.5 rounded-lg bg-white/[0.05] p-2.5">
            <div className="h-1.5 w-full rounded bg-white/15" />
            <div className="h-1.5 w-[90%] rounded bg-white/15" />
            <div className="h-1.5 w-[70%] rounded bg-white/15" />
          </div>
          <p className="rounded-md bg-amber-400/15 px-2 py-1 text-[11px] text-amber-200">Copione cambiato: clip da rigenerare</p>
        </div>
      </div>
      <p className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-white/40">Linea del tempo</p>
      <div className="mt-2 flex h-6 gap-1">
        {chapters.map(([c, w], i) => (
          <div key={i} className={cn('rounded-md', c, w)} />
        ))}
      </div>
      <p className="mt-2 text-[11px] text-white/55">Verde: clip aggiornata · Giallo: da rigenerare</p>
    </div>
  );
}

function PodcastVisual() {
  const bars = Array.from({ length: 46 }, (_, i) => 18 + Math.abs(Math.sin(i * 0.7) * 62) + ((i * 37) % 17));
  return (
    <div className={FRAME}>
      <div className="flex items-center gap-3">
        {[
          ['M', 'bg-rose-400', 'Conduttrice'],
          ['L', 'bg-sky-400', 'Esperto'],
          ['G', 'bg-amber-400', 'Ospite'],
        ].map(([l, c, r]) => (
          <div key={l} className="flex items-center gap-2">
            <span className={cn('grid size-9 place-items-center rounded-full text-sm font-bold text-black', c)}>{l}</span>
            <span className="hidden text-[11px] text-white/60 sm:block">{r}</span>
          </div>
        ))}
        <span className="ml-auto rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-white/60">da 1 a 4 conduttori</span>
      </div>
      <div className="mt-4 flex h-16 items-center gap-[3px]">
        {bars.map((h, i) => (
          <span key={i} className={cn('w-full rounded-full', i < 20 ? 'bg-emerald-400' : 'bg-white/20')} style={{ height: `${h}%` }} />
        ))}
      </div>
      <ul className="mt-4 space-y-1.5 text-[13px]">
        {[
          ['Ep. 1 · Perché nessuno finisce il corso', 'Pubblicata'],
          ['Ep. 2 · Ascoltare prima di progettare', 'Audio pronto'],
          ['Ep. 3 · Un caso reale', 'Copione da rivedere'],
        ].map(([t, s], i) => (
          <li key={t} className="flex items-center gap-2 rounded-lg bg-white/[0.05] px-3 py-2">
            <span className="min-w-0 flex-1 truncate">{t}</span>
            <span className={cn('rounded-full px-2 py-0.5 text-[10px]', i === 0 ? 'bg-emerald-400/20 text-emerald-300' : i === 1 ? 'bg-sky-400/20 text-sky-200' : 'bg-white/10 text-white/60')}>{s}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[11px] text-white/50">Feed RSS per Spotify e Apple Podcasts · Privato o Pubblico</p>
    </div>
  );
}

function SocialVisual() {
  const phones = [
    { kind: 'office' as const, c: ['#7c3aed', '#1e1b4b'], t: 'ZERO URGENZA', k: 'Il corso non risponde' },
    { kind: 'team' as const, c: ['#0ea5e9', '#0c4a6e'], t: 'PROVALO ORA', k: 'Un video per ogni formato' },
    { kind: 'growth' as const, c: ['#f97316', '#7c2d12'], t: 'FINALMENTE', k: 'Testo su misura' },
  ];
  return (
    <div className={FRAME}>
      <div className="flex justify-center gap-3">
        {phones.map((p, i) => (
          <div key={p.t} className={cn('relative aspect-[9/16] w-[28%] max-w-[120px] overflow-hidden rounded-xl ring-1 ring-white/15', i === 1 && '-translate-y-2 scale-105')}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={sceneArt(p.kind, p.c[0]!, p.c[1]!)} alt="" className="absolute inset-0 size-full object-cover" />
            <span className="absolute left-1.5 right-1.5 top-4 -rotate-2 rounded bg-yellow-300 px-1 py-0.5 text-center text-[8px] font-black uppercase leading-tight text-black">{p.t}</span>
            <span className="absolute inset-x-1 bottom-6 text-center text-[9px] font-extrabold uppercase leading-tight text-white drop-shadow">{p.k}</span>
            <span className="absolute inset-x-0 top-0 h-[2px] bg-yellow-300" />
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap justify-center gap-1.5 text-[11px]">
        {['LinkedIn', 'Instagram Reels', 'TikTok', 'YouTube Shorts', 'Facebook', 'X'].map((c) => (
          <span key={c} className="rounded-full bg-white/10 px-2.5 py-0.5 text-white/75">{c}</span>
        ))}
      </div>
    </div>
  );
}

function KnowledgeVisual() {
  const docs = [
    ['Manuale sicurezza 2026.pdf', 'Pronto', 'bg-emerald-400/20 text-emerald-300'],
    ['Procedure di reparto.docx', 'Pronto', 'bg-emerald-400/20 text-emerald-300'],
    ['Formazione nuovi assunti.pptx', 'Elaborazione', 'bg-amber-400/20 text-amber-200'],
    ['Registro interventi.xlsx', 'In coda', 'bg-white/10 text-white/60'],
  ];
  return (
    <div className={FRAME}>
      <div className="rounded-lg border border-dashed border-white/20 p-3 text-center text-[12px] text-white/55">Trascina qui i tuoi documenti</div>
      <ul className="mt-3 space-y-1.5 text-[13px]">
        {docs.map(([t, s, c]) => (
          <li key={t} className="flex items-center gap-2 rounded-lg bg-white/[0.05] px-3 py-2">
            <FileText className="size-4 shrink-0 text-white/45" />
            <span className="min-w-0 flex-1 truncate">{t}</span>
            <span className={cn('rounded-full px-2 py-0.5 text-[10px]', c)}>{s}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 rounded-lg bg-emerald-400/10 p-3 text-[12px] ring-1 ring-emerald-400/30">
        <p className="font-semibold text-emerald-200">Usata in: corsi, copioni dei video, capitoli, podcast, social</p>
        <p className="mt-0.5 text-white/55">Scegli tu quali documenti pesano su ogni contenuto.</p>
      </div>
    </div>
  );
}

function BrandVisual() {
  return (
    <div className={FRAME}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-white/[0.05] p-3 ring-1 ring-white/10">
          <div className="flex items-center gap-2">
            <Package className="size-4 text-emerald-300" />
            <p className="text-[13px] font-semibold">corso-sicurezza.zip</p>
          </div>
          <p className="mt-2 text-[11px] text-white/55">Pacchetto pronto per l’LMS</p>
          <div className="mt-2 flex flex-wrap gap-1.5 text-[10px]">
            <span className="rounded-full bg-emerald-400/20 px-2 py-0.5 text-emerald-200">SCORM 2004 4th Ed.</span>
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-white/65">SCORM 1.2</span>
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-white/65">Chiedi al corso</span>
          </div>
        </div>
        <div className="rounded-xl bg-white/[0.05] p-3 ring-1 ring-white/10">
          <p className="text-[13px] font-semibold">Brand</p>
          <div className="mt-2 flex gap-2">
            {['#2d5bd8', '#f2b632', '#0f766e', '#e0507a'].map((c) => (
              <span key={c} className="size-7 rounded-full ring-2 ring-white/20" style={{ background: c }} />
            ))}
          </div>
          <p className="mt-2 text-[11px] text-white/55">Colori e logo su corsi, pacchetti, video e copertine</p>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2 rounded-lg bg-white/[0.05] px-3 py-2 text-[12px] text-white/70">
        <Check className="size-4 text-emerald-300" /> Anteprima uguale a ciò che vedrà chi segue il corso
      </div>
    </div>
  );
}

/* ───────────────────────── Schede ───────────────────────── */

interface Tab {
  id: string;
  label: string;
  icon: LucideIcon;
  title: string;
  desc: string;
  points: string[];
  chips: string[];
  Visual: () => React.ReactElement;
}

const TABS: Tab[] = [
  {
    id: 'corsi',
    label: 'Corsi',
    icon: BookOpen,
    title: 'Dal brief al corso completo',
    desc: 'Descrivi di cosa parla il corso o parti dai tuoi documenti: struttura, lezioni, test e copertina nascono insieme e poi li rifinisci tu in un editor a blocchi.',
    points: [
      'Tre strade: da un argomento (con fonti cercate in automatico), dal tuo materiale, oppure con un avatar da slide o da video',
      'Quattro formati di lezione, cambiabili anche dopo, lezione per lezione',
      'Test a fine modulo e test finale, da generare, rifare o togliere',
      'Modifichi i blocchi, li duplichi, li riordini trascinando e rigeneri con un’istruzione («tono più formale»)',
      'Immagini generate dall’AI o foto stock, voce narrante e video dentro la lezione',
      'Approvi lezione per lezione prima di esportare',
    ],
    chips: ['Italiano · English · Español · Français · Deutsch', 'Puoi chiudere la pagina durante la generazione'],
    Visual: CoursesVisual,
  },
  {
    id: 'video',
    label: 'Video con avatar',
    icon: Clapperboard,
    title: 'Un avatar racconta le tue slide e i tuoi video',
    desc: 'Carichi un PDF di slide o dei video: l’AI scrive un copione per ogni capitolo, un avatar lo recita e il video viene montato, con riepilogo e quiz.',
    points: [
      'Avatar creato da una foto o da una descrizione, con voce scelta dopo l’ascolto dell’anteprima',
      'Rivedi i copioni prima di spendere crediti per le clip: sono la parte che costa di più',
      'Studio video: tagli, dividi, duplichi e riordini i capitoli; «Adatta alla durata» riscrive il copione sul tempo del video',
      'Regia: regia automatica, presentatore, affiancata o sovrimpressione; inquadratura, resa dell’immagine, copertina, schermata finale e sottotitoli',
      'Rifai solo le clip il cui copione è cambiato: cambiare regia o tratto costa solo il rimontaggio',
      'Arricchisci con la tua knowledge, anche per singolo capitolo',
    ],
    chips: ['PDF fino a 50 MB', 'Anche senza audio nei video sorgente'],
    Visual: VideoVisual,
  },
  {
    id: 'podcast',
    label: 'Podcast',
    icon: Mic,
    title: 'Una serie con conduttori virtuali',
    desc: 'Definisci la linea editoriale e i partecipanti: le puntate si scrivono dalle tue fonti, si registrano con voci generate e si pubblicano con un feed.',
    points: [
      'Da 1 a 4 partecipanti, ognuno con carattere e voce propri, con anteprima dell’audio',
      'Idee per le puntate proposte dall’AI e salvate finché non le elimini tu',
      'Copione che si basa su documenti o articoli e non inventa oltre',
      'Riscrivi il copione, rigenera l’audio, ascolta e correggi',
      'Feed RSS per Spotify e Apple Podcasts: Privato o Pubblico, puntata per puntata',
    ],
    chips: ['Creare la serie non costa nulla', 'Copertina e categoria incluse'],
    Visual: PodcastVisual,
  },
  {
    id: 'social',
    label: 'Social',
    icon: Share2,
    title: 'Un copione, un video per formato, un testo per piattaforma',
    desc: 'Lavori per filoni: ogni uscita nasce da un’idea, diventa un video verticale con voce e illustrazioni e un testo scritto per le regole di ogni piattaforma.',
    points: [
      'LinkedIn, Instagram Reels, TikTok, YouTube Shorts, Facebook e X, con limiti e hashtag di ciascuno',
      'Due formati: Classico (battute rapide, 20-40 s) e Tormentone (un problema, poi il nome del brand urlato con il logo a tutto schermo, 15-25 s)',
      'Immagine per ogni battuta: la rigeneri o carichi la tua',
      'Anteprima del post come apparirà su ogni piattaforma, kit da scaricare e invio a Make, Zapier o n8n',
      'Brand sui video: scheda iniziale, logo a scelta e colori',
    ],
    chips: ['Approvi sempre tu prima di pubblicare', 'Voci naturali a scelta'],
    Visual: SocialVisual,
  },
  {
    id: 'knowledge',
    label: 'Knowledge',
    icon: Database,
    title: 'I tuoi documenti diventano la fonte di tutto',
    desc: 'Carichi manuali, procedure e presentazioni una volta e li riusi ovunque: corsi, copioni dei video, capitoli, podcast e contenuti social.',
    points: [
      'PDF, Word, PowerPoint, Excel, testo e sottotitoli',
      'Ogni documento passa da In coda a Elaborazione a Pronto; se qualcosa va storto lo riprocessi',
      'Scegli quali documenti usare su ogni corso o capitolo, e rigeneri dove serve',
      'Per i documenti molto lunghi crei una knowledge strutturata: sintesi, argomenti, glossario',
      'Nei copioni vedi dove la knowledge è stata usata e dove contraddice le slide',
    ],
    chips: ['Knowledge globale riusabile', 'Fonti del corso scaricabili'],
    Visual: KnowledgeVisual,
  },
  {
    id: 'brand',
    label: 'Brand e SCORM',
    icon: Palette,
    title: 'Il tuo aspetto, in un pacchetto per qualsiasi LMS',
    desc: 'Applichi colori e logo ai corsi, ai video e alle copertine, controlli l’anteprima come la vedrà chi studia ed esporti in SCORM.',
    points: [
      'Più brand nello stesso spazio: uno per cliente, reparto o linea di prodotto',
      'SCORM 2004 4th Edition (consigliato) o SCORM 1.2 per gli LMS più datati',
      '«Chiedi al corso» incluso nel pacchetto, con ricerca semantica opzionale che funziona anche offline',
      'Avvisi chiari se nel pacchetto ci sono contenuti non approvati',
      'Media library condivisa: video, link esterni (YouTube, Vimeo) e immagini con dove sono usate',
    ],
    chips: ['Anteprima identica all’esportazione', 'Download .zip'],
    Visual: BrandVisual,
  },
];

/** Le sei aree della piattaforma, con scheda a scelta: cosa fa, cosa si ottiene e un’anteprima. */
export function FeatureExplorer() {
  const [current, setCurrent] = React.useState(TABS[0]!.id);
  const tab = TABS.find((t) => t.id === current)!;
  const refs = React.useRef<Array<HTMLButtonElement | null>>([]);

  function onKey(e: React.KeyboardEvent, i: number) {
    const dir = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const n = (i + dir + TABS.length) % TABS.length;
    setCurrent(TABS[n]!.id);
    refs.current[n]?.focus();
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[250px_minmax(0,1fr)]">
      <div role="tablist" aria-label="Aree della piattaforma" aria-orientation="vertical" className="-mx-5 flex min-w-0 gap-2 overflow-x-auto px-5 pb-2 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0 lg:pb-0">
        {TABS.map((t, i) => {
          const on = t.id === current;
          return (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={on}
              aria-controls={`panel-${t.id}`}
              tabIndex={on ? 0 : -1}
              onClick={() => setCurrent(t.id)}
              onKeyDown={(e) => onKey(e, i)}
              className={cn(
                'flex shrink-0 items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                on ? 'border-primary bg-primary text-primary-foreground shadow-md' : 'bg-card text-foreground/80 hover:border-primary/40 hover:text-foreground',
              )}
            >
              <t.icon className="size-5 shrink-0" />
              {t.label}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`panel-${tab.id}`} aria-labelledby={`tab-${tab.id}`} key={tab.id} className="landing-fade min-w-0 rounded-2xl border bg-card p-5 shadow-card sm:p-7">
        <div className="grid grid-cols-1 gap-7 xl:grid-cols-2">
          <div>
            <h3 className="text-balance text-xl font-bold tracking-tight sm:text-2xl">{tab.title}</h3>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">{tab.desc}</p>
            <ul className="mt-5 space-y-2.5 text-sm">
              {tab.points.map((p) => (
                <li key={p} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                  <span className="text-foreground/85">{p}</span>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex flex-wrap gap-2">
              {tab.chips.map((c) => (
                <span key={c} className="brand-chip">{c}</span>
              ))}
            </div>
          </div>
          <div aria-hidden className="self-center">
            <tab.Visual />
          </div>
        </div>
      </div>
    </div>
  );
}
