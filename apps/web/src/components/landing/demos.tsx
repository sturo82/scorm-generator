'use client';
import * as React from 'react';
import { ArrowRight, Check, Loader2, MessageCircle, Send, Sparkles } from 'lucide-react';
import { SOCIAL_CHANNELS, type SocialChannel, type SocialCopy } from '@scorm/contracts';
import { cn } from '@/lib/cn';
import { PlatformMock } from '@/components/social/platform-mock';
import { sceneArt } from './art';

const reducedMotion = (): boolean => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ═══════════════════════ Formati di lezione ═══════════════════════ */

const FORMATS = [
  {
    id: 'studio',
    name: 'Lezione di studio',
    time: '10-15 min',
    desc: 'Testi brevi con immagini, slide scorrevoli, schemi, box di approfondimento e verifiche vicino al contenuto. Nessun video.',
    for: 'Argomenti da leggere e consultare',
  },
  {
    id: 'video',
    name: 'Lezione con video',
    time: '8-15 min',
    desc: 'Un video portante con capitoli e trascrizione, domande durante il video, quiz e punti chiave. Il video lo carichi o lo crei con un avatar.',
    for: 'Chi preferisce guardare e ascoltare',
  },
  {
    id: 'pillola',
    name: 'Pillola',
    time: '2-4 min',
    desc: 'Un mini-video cartoon di aggancio, una spiegazione sintetica, una verifica rapida e il riepilogo.',
    for: 'Un concetto alla volta, da ricordare',
  },
  {
    id: 'interattiva',
    name: 'Pillola interattiva',
    time: '3-6 min',
    desc: 'Una storia a bivi con 2-3 decisioni, le conseguenze di ogni scelta e un finale con la lezione da ricordare. Una clip cartoon per ogni scena.',
    for: 'Comportamenti e decisioni sul lavoro',
  },
] as const;

function FormatVisual({ id }: { id: (typeof FORMATS)[number]['id'] }) {
  const base = 'relative aspect-[4/3] overflow-hidden rounded-xl border border-white/10 bg-[hsl(160_20%_9%)] p-4 text-white';
  if (id === 'studio')
    return (
      <div className={base}>
        <div className="grid h-full grid-cols-[1.4fr_1fr] gap-3">
          <div className="space-y-2">
            <div className="h-3 w-2/3 rounded bg-white/70" />
            {[100, 94, 88, 96, 60].map((w, i) => (
              <div key={i} className="h-1.5 rounded bg-white/15" style={{ width: `${w}%` }} />
            ))}
            <div className="mt-3 rounded-lg border border-amber-300/30 bg-amber-300/10 p-2 text-[10px] text-amber-100">Approfondimento: i tre livelli di rischio</div>
          </div>
          <div className="relative overflow-hidden rounded-lg ring-1 ring-white/10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={sceneArt('learn', '#0ea5e9', '#0c4a6e')} alt="" className="absolute inset-0 size-full object-cover" />
          </div>
        </div>
      </div>
    );
  if (id === 'video')
    return (
      <div className={base}>
        <div className="relative h-[62%] overflow-hidden rounded-lg ring-1 ring-white/10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={sceneArt('office', '#6366f1', '#1e1b4b')} alt="" className="absolute inset-0 size-full object-cover" />
          <span className="absolute inset-0 grid place-items-center"><span className="grid size-9 place-items-center rounded-full bg-white/90 text-black">▶</span></span>
        </div>
        <div className="mt-2 flex gap-1.5 text-[10px]">
          {['0:00 Intro', '2:10 Casi', '5:40 Sintesi'].map((c, i) => (
            <span key={c} className={cn('rounded-full px-2 py-0.5', i === 1 ? 'bg-emerald-400/25 text-emerald-200' : 'bg-white/10 text-white/60')}>{c}</span>
          ))}
        </div>
        <p className="mt-2 rounded-md bg-white/[0.06] px-2 py-1 text-[10px] text-white/70">Domanda durante il video: quale scelta è corretta?</p>
      </div>
    );
  if (id === 'pillola')
    return (
      <div className={base}>
        <div className="relative h-[66%] overflow-hidden rounded-lg ring-1 ring-white/10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={sceneArt('team', '#f97316', '#7c2d12')} alt="" className="absolute inset-0 size-full object-cover" />
          <span className="absolute left-2 top-2 rounded bg-black/55 px-1.5 py-0.5 text-[10px]">Mini-video · 0:45</span>
        </div>
        <div className="mt-2 flex items-center gap-2 text-[10px]">
          <span className="rounded-full bg-emerald-400/20 px-2 py-0.5 text-emerald-200">Verifica rapida</span>
          <span className="rounded-full bg-white/10 px-2 py-0.5 text-white/65">Riepilogo</span>
        </div>
      </div>
    );
  return (
    <div className={base}>
      <p className="text-[11px] text-white/60">Scena 2 di 4</p>
      <p className="mt-1 text-[13px] font-semibold leading-snug">Un collega non indossa il casco. Cosa fai?</p>
      <div className="mt-3 grid gap-2">
        {['Glielo faccio notare subito', 'Aspetto la fine del turno', 'Avviso il responsabile'].map((o, i) => (
          <div key={o} className={cn('rounded-lg px-3 py-2 text-[12px]', i === 0 ? 'bg-emerald-400/20 text-emerald-100 ring-1 ring-emerald-400/50' : 'bg-white/[0.06] text-white/70')}>{o}</div>
        ))}
      </div>
      <p className="mt-3 text-[10px] text-white/50">Ogni scelta ha le sue conseguenze e porta a un finale diverso</p>
    </div>
  );
}

export function LessonFormats() {
  const [id, setId] = React.useState<(typeof FORMATS)[number]['id']>('studio');
  const f = FORMATS.find((x) => x.id === id)!;
  return (
    <div className="grid items-center gap-8 lg:grid-cols-2">
      <div>
        <div role="radiogroup" aria-label="Formato di lezione" className="grid gap-2.5 sm:grid-cols-2">
          {FORMATS.map((x) => {
            const on = x.id === id;
            return (
              <button
                key={x.id}
                role="radio"
                aria-checked={on}
                onClick={() => setId(x.id)}
                className={cn(
                  'rounded-xl border p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  on ? 'border-primary bg-primary/5 shadow-sm ring-1 ring-primary' : 'bg-card hover:border-primary/40',
                )}
              >
                <p className="font-semibold">{x.name}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{x.time}</p>
              </button>
            );
          })}
        </div>
        <div key={f.id} className="landing-fade mt-5 rounded-xl border bg-card p-5">
          <p className="text-sm leading-relaxed text-foreground/85">{f.desc}</p>
          <p className="mt-3 text-xs font-medium text-primary">Ideale per: {f.for}</p>
        </div>
        <p className="mt-4 text-sm text-muted-foreground">Il formato si sceglie per tutto il corso e si può cambiare lezione per lezione, anche dopo.</p>
      </div>
      <div key={`v-${f.id}`} className="landing-fade mx-auto w-full max-w-md" aria-hidden>
        <FormatVisual id={f.id} />
      </div>
    </div>
  );
}

/* ═══════════════════════ Chiedi al corso ═══════════════════════ */

const QA = [
  { q: 'Chi deve usare i guanti protettivi?', a: 'Li usa chi maneggia sostanze chimiche, utensili taglienti o superfici molto calde. Vanno scelti in base al rischio e sostituiti se danneggiati.', src: 'Lezione 3 · DPI e procedure' },
  { q: 'Quando si sostituisce il casco?', a: 'Dopo un urto importante, anche se non si vedono danni, e alla scadenza indicata dal produttore.', src: 'Lezione 3 · DPI e procedure' },
  { q: 'Cosa faccio in caso di incendio?', a: 'Dai l’allarme, abbandona la zona seguendo le vie di fuga e raggiungi il punto di raccolta. Non usare gli ascensori.', src: 'Lezione 4 · Emergenze' },
  { q: 'Quanto dura la formazione obbligatoria?', a: 'Non è indicato nei materiali di questo corso. Chiedi al tuo responsabile della formazione.', src: null },
] as const;

export function AskDemo() {
  const [asked, setAsked] = React.useState<number | null>(null);
  const [typed, setTyped] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const timers = React.useRef<number[]>([]);
  React.useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  function ask(i: number) {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    setAsked(i);
    setTyped('');
    const answer = QA[i]!.a;
    if (reducedMotion()) {
      setBusy(false);
      setTyped(answer);
      return;
    }
    setBusy(true);
    const words = answer.split(' ');
    const start = window.setTimeout(() => {
      setBusy(false);
      words.forEach((_, k) => {
        timers.current.push(window.setTimeout(() => setTyped(words.slice(0, k + 1).join(' ')), k * 45));
      });
    }, 650);
    timers.current.push(start);
  }
  const cur = asked === null ? null : QA[asked]!;
  const done = cur && typed === cur.a;

  return (
    <div className="mx-auto w-full max-w-xl overflow-hidden rounded-2xl border bg-card shadow-elevate">
      <div className="flex items-center gap-3 border-b bg-gradient-to-r from-primary/10 to-transparent px-5 py-4">
        <span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground"><MessageCircle className="size-5" /></span>
        <div>
          <p className="font-semibold leading-tight">Chiedi al corso</p>
          <p className="text-xs text-muted-foreground">Risponde solo dai contenuti di «Sicurezza sul lavoro»</p>
        </div>
      </div>
      <div className="min-h-[250px] space-y-3 px-5 py-5" aria-live="polite">
        {cur ? (
          <>
            <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm text-primary-foreground">{cur.q}</div>
            {busy && (
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" /> Cerco nel corso…
              </p>
            )}
            {typed && (
              <div className="w-fit max-w-[92%] rounded-2xl rounded-bl-md border-l-4 border-primary bg-muted px-4 py-3 text-sm leading-relaxed">
                {typed}
                {done && (
                  <span className="mt-2 block w-fit rounded-full border bg-background px-2.5 py-0.5 text-xs text-muted-foreground">
                    {cur.src ? `Fonte · ${cur.src}` : 'Nessuna fonte trovata nel corso'}
                  </span>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="grid h-[210px] place-items-center text-center text-sm text-muted-foreground">
            <div>
              <Sparkles className="mx-auto mb-2 size-6 text-primary" />
              Scegli una domanda qui sotto
            </div>
          </div>
        )}
      </div>
      <div className="border-t bg-muted/40 p-4">
        <p className="mb-2 text-xs font-medium text-muted-foreground">Prova con una domanda</p>
        <div className="flex flex-wrap gap-2">
          {QA.map((x, i) => (
            <button
              key={x.q}
              onClick={() => ask(i)}
              className={cn(
                'rounded-full border bg-background px-3 py-1.5 text-xs transition hover:border-primary/50 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                asked === i && 'border-primary text-primary',
              )}
            >
              {x.q}
            </button>
          ))}
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Send className="size-3" /> Anteprima di esempio: nel corso vero si scrive la propria domanda.
        </p>
      </div>
    </div>
  );
}

/* ═══════════════════════ Studio video: modifiche senza sprechi ═══════════════════════ */

const CHAPTERS = [
  { t: 'Benvenuto', w: 14 },
  { t: 'I rischi', w: 24 },
  { t: 'I DPI', w: 20 },
  { t: 'Le procedure', w: 26 },
  { t: 'Riepilogo', w: 16 },
];

type Mode = 'idle' | 'edited' | 'working' | 'done-clip' | 'done-direction';

export function StudioDemo() {
  const [sel, setSel] = React.useState(2);
  const [edited, setEdited] = React.useState<number | null>(null);
  const [mode, setMode] = React.useState<Mode>('idle');
  const timer = React.useRef<number | null>(null);
  React.useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);

  function edit() {
    setEdited(sel);
    setMode('edited');
  }
  function apply() {
    setMode('working');
    timer.current = window.setTimeout(() => {
      setEdited(null);
      setMode('done-clip');
    }, reducedMotion() ? 0 : 1400);
  }
  function direction() {
    setMode('working');
    timer.current = window.setTimeout(() => setMode('done-direction'), reducedMotion() ? 0 : 900);
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-[hsl(160_20%_9%)] text-white shadow-[0_30px_80px_-30px_rgba(0,0,0,0.7)]">
      <div className="flex items-center gap-2 border-b border-white/10 bg-white/[0.03] px-4 py-2.5 text-[12px] text-white/60">
        <span className="size-2.5 rounded-full bg-white/20" /> <span className="size-2.5 rounded-full bg-white/20" /> <span className="size-2.5 rounded-full bg-white/20" />
        <span className="ml-2">Studio video · Sicurezza sul lavoro</span>
      </div>
      <div className="grid gap-5 p-4 sm:p-6 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-white/40">Linea del tempo · clicca un capitolo</p>
          <div className="mt-2 flex gap-1.5" role="group" aria-label="Capitoli del video">
            {CHAPTERS.map((c, i) => {
              const isEdited = edited === i;
              return (
                <button
                  key={c.t}
                  onClick={() => setSel(i)}
                  style={{ width: `${c.w}%` }}
                  aria-pressed={sel === i}
                  className={cn(
                    'h-14 rounded-lg px-2 text-left text-[11px] font-medium text-black transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white',
                    isEdited ? 'bg-amber-400' : 'bg-emerald-400',
                    sel === i ? 'ring-2 ring-white ring-offset-2 ring-offset-[hsl(160_20%_9%)]' : 'opacity-80 hover:opacity-100',
                  )}
                >
                  <span className="block truncate">{c.t}</span>
                  <span className="block text-[9px] opacity-70">{isEdited ? 'Da rigenerare' : 'Aggiornata'}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-4 rounded-xl bg-white/[0.05] p-4 ring-1 ring-white/10">
            <p className="text-[12px] font-semibold text-white/85">Copione · {CHAPTERS[sel]!.t}</p>
            <p className="mt-2 text-[13px] leading-relaxed text-white/70">
              {edited === sel ? 'Il casco va sostituito dopo ogni urto importante e comunque alla scadenza indicata, anche se sembra integro.' : 'Il casco va sostituito dopo un urto importante, anche se sembra integro.'}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={edit} disabled={mode === 'working' || edited === sel} className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium transition hover:bg-white/20 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
                Modifica il copione
              </button>
              <button onClick={direction} disabled={mode === 'working'} className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium transition hover:bg-white/20 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
                Cambia la regia
              </button>
            </div>
          </div>
        </div>
        <div className="flex flex-col justify-between gap-4 rounded-xl bg-white/[0.04] p-4 ring-1 ring-white/10">
          <div aria-live="polite" className="text-[13px] leading-relaxed">
            {mode === 'idle' && <p className="text-white/60">Tutte le clip sono aggiornate. Prova a modificare il copione di un capitolo oppure a cambiare la regia.</p>}
            {mode === 'edited' && (
              <>
                <p className="font-semibold text-amber-200">Modifiche da applicare al video</p>
                <p className="mt-1 text-white/70">1 clip da rigenerare. Le altre 4 restano com’erano e non si pagano di nuovo.</p>
              </>
            )}
            {mode === 'working' && (
              <p className="flex items-center gap-2 text-white/80">
                <Loader2 className="size-4 animate-spin" /> Applico le modifiche…
              </p>
            )}
            {mode === 'done-clip' && (
              <p className="text-emerald-200">
                <Check className="mr-1 inline size-4" /> Rigenerata 1 clip e video rimontato. Le altre 4 clip non sono state toccate.
              </p>
            )}
            {mode === 'done-direction' && (
              <p className="text-emerald-200">
                <Check className="mr-1 inline size-4" /> Video rimontato con la nuova regia. Nessuna clip rigenerata: costa solo il montaggio.
              </p>
            )}
          </div>
          <button
            onClick={apply}
            disabled={mode !== 'edited'}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[hsl(var(--platform-accent))] px-4 py-2.5 text-sm font-semibold text-[hsl(160_24%_6%)] transition enabled:hover:brightness-110 disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            Applica modifiche <ArrowRight className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════ Social: stesso contenuto, ogni piattaforma ═══════════════════════ */

const DEMO_CHANNELS: SocialChannel[] = ['linkedin', 'instagram', 'tiktok', 'youtube_shorts', 'facebook', 'x'];

const COPY: Record<SocialChannel, SocialCopy> = {
  linkedin: {
    title: '',
    text: 'Il tuo corso lo finisce davvero qualcuno?\n\nQuasi mai. Non per pigrizia: perché non si vede a cosa serve.\n\nParti da un problema reale del lavoro di ogni giorno e dai una sola cosa da fare subito. Il resto viene dopo.\n\nCosa cambieresti nel tuo ultimo corso?',
    hashtags: ['formazione', 'elearning', 'hr'],
    firstComment: 'Il video completo e la guida: link nel profilo.',
  },
  instagram: {
    title: '',
    text: 'Il tuo corso parte dall’indice, non dal problema. Salvalo prima di progettare il prossimo modulo.',
    hashtags: ['formazione', 'elearning', 'hr', 'lavoro'],
    firstComment: '',
  },
  tiktok: { title: '', text: 'Perché nessuno finisce il tuo corso (e come sistemarlo in 30 secondi)', hashtags: ['formazione', 'lavoro', 'imparare'], firstComment: '' },
  youtube_shorts: { title: 'Perché nessuno finisce il tuo corso', text: 'Tre errori comuni nei corsi aziendali e come evitarli. Dura meno di un minuto.', hashtags: ['formazione', 'elearning'], firstComment: '' },
  facebook: { title: '', text: 'Hai un corso che nessuno completa? Spesso parte dall’indice invece che dal problema di chi lo segue. Guarda il video e dicci cosa ne pensi.', hashtags: ['formazione'], firstComment: '' },
  x: { title: '', text: 'Nessuno finisce il tuo corso perché parte dall’indice, non dal problema. Parti dal problema.', hashtags: ['elearning'], firstComment: '' },
};

const JINGLE = ['Problema: «Il corso è lungo e nessuno lo apre»', 'URLO del brand con il logo a tutto schermo', 'Problema: «Non si capisce a cosa serve»', 'URLO più forte', 'Problema: «Nessuno lo finisce»', 'URLO ancora più forte', 'Risposta e ultimo urlo, poi il pulsante finale'];
const CLASSIC = ['Gancio: «Il tuo corso parte dall’indice, non dal problema.»', 'Battuta 1 · illustrazione + frase a schermo', 'Battuta 2 · illustrazione + frase a schermo', 'Battuta 3 · illustrazione + frase a schermo', 'Invito finale con il tuo brand'];

export function SocialDemo() {
  const [ch, setCh] = React.useState<SocialChannel>('linkedin');
  const [style, setStyle] = React.useState<'classic' | 'jingle'>('classic');
  const rule = SOCIAL_CHANNELS[ch];
  const copy = COPY[ch];
  const full = [copy.text, copy.hashtags.map((h) => `#${h}`).join(' ')].filter(Boolean).join('\n\n');
  const media = React.useMemo(() => sceneArt('office', '#2563eb', '#1e1b4b'), []);
  const beats = style === 'classic' ? CLASSIC : JINGLE;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_380px] lg:items-start">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">1 · Il formato del video</p>
        <div role="radiogroup" aria-label="Formato dell’uscita" className="mt-2 grid gap-2.5 sm:grid-cols-2">
          {([
            ['classic', 'Classico', 'Una voce che spiega a battute rapide, 20-40 secondi.'],
            ['jingle', 'Tormentone', 'Problema, poi il nome del brand urlato con il logo a tutto schermo, sempre più forte. 15-25 secondi.'],
          ] as const).map(([id, name, d]) => (
            <button
              key={id}
              role="radio"
              aria-checked={style === id}
              onClick={() => setStyle(id)}
              className={cn('rounded-xl border p-3.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', style === id ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'bg-card hover:border-primary/40')}
            >
              <p className="text-sm font-semibold">{name}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{d}</p>
            </button>
          ))}
        </div>
        <ol key={style} className="landing-fade mt-3 space-y-1.5 rounded-xl border bg-muted/40 p-4 text-sm">
          {beats.map((b, i) => (
            <li key={b} className="flex gap-2.5">
              <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-primary/15 text-[10px] font-bold text-primary">{i + 1}</span>
              <span className={cn('text-foreground/80', b.startsWith('URLO') && 'font-semibold text-foreground')}>{b}</span>
            </li>
          ))}
        </ol>

        <p className="mt-6 text-xs font-semibold uppercase tracking-wider text-muted-foreground">2 · La piattaforma: stesso contenuto, testo su misura</p>
        <div role="tablist" aria-label="Piattaforme" className="mt-2 flex flex-wrap gap-2">
          {DEMO_CHANNELS.map((c) => (
            <button
              key={c}
              role="tab"
              aria-selected={c === ch}
              onClick={() => setCh(c)}
              className={cn('rounded-full border px-3.5 py-1.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', c === ch ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-foreground/75 hover:border-primary/40')}
            >
              {SOCIAL_CHANNELS[c].label}
            </button>
          ))}
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          {[
            ['Video', `${rule.format} · max ${rule.maxSeconds >= 120 ? `${Math.round(rule.maxSeconds / 60)} min` : `${rule.maxSeconds} s`}`],
            ['Testo', `${full.length} / ${rule.textMax} car.`],
            ['Hashtag', rule.hashtags.max ? `${rule.hashtags.min}-${rule.hashtags.max}` : 'nessuno'],
            ['Titolo e commento', `${rule.titleMax ? 'titolo' : 'no titolo'} · ${rule.firstComment ? 'primo commento' : 'no commento'}`],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg border bg-card px-3 py-2">
              <dt className="text-[11px] text-muted-foreground">{k}</dt>
              <dd className="mt-0.5 text-[13px] font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-sm text-muted-foreground">L’AI scrive il testo secondo le regole di ogni piattaforma. Tu lo correggi, guardi l’anteprima e approvi: niente viene pubblicato da solo.</p>
      </div>
      <div className="mx-auto w-full max-w-[380px]">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Anteprima su {rule.label}</p>
        <PlatformMock channel={ch} copy={copy} mediaUrl={media} author="Formazione che funziona" />
      </div>
    </div>
  );
}

/* ═══════════════════════ Brand: prova dal vivo ═══════════════════════ */

const BRANDS = [
  { id: 'blu', name: 'Blu', primary: '#1d4ed8', accent: '#facc15' },
  { id: 'viola', name: 'Viola', primary: '#6d28d9', accent: '#22d3ee' },
  { id: 'verde', name: 'Verde', primary: '#0f766e', accent: '#f59e0b' },
  { id: 'rosso', name: 'Corallo', primary: '#e11d48', accent: '#fde047' },
  { id: 'nero', name: 'Antracite', primary: '#1f2937', accent: '#34d399' },
];

const lum = (hex: string): number => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
const readable = (bg: string): string => (lum(bg) > 0.4 ? '#111111' : '#ffffff');

export function BrandDemo() {
  const [b, setB] = React.useState(BRANDS[0]!);
  const [name, setName] = React.useState('Tua Azienda');
  const [intro, setIntro] = React.useState(true);
  const [logo, setLogo] = React.useState(true);
  const shown = name.trim() || 'Tua Azienda';
  const initial = shown[0]!.toUpperCase();
  const onP = readable(b.primary);
  const onA = readable(b.accent);
  const scene = React.useMemo(() => sceneArt('team', b.primary, '#0b0b0f'), [b.primary]);

  const Logo = ({ size = 28, plate = false }: { size?: number; plate?: boolean }) => (
    <span className={cn('inline-flex items-center gap-1.5 font-extrabold', plate && 'rounded-md bg-white/95 px-1.5 py-1 text-slate-900')} style={{ fontSize: size * 0.5 }}>
      <span className="grid place-items-center rounded-md" style={{ width: size, height: size, background: b.accent, color: onA }}>{initial}</span>
      <span className="max-w-[9ch] truncate">{shown}</span>
    </span>
  );

  return (
    <div className="grid gap-8 lg:grid-cols-[320px_1fr] lg:items-center">
      <div className="space-y-5">
        <div>
          <label htmlFor="bd-name" className="text-sm font-medium">Il nome del tuo brand</label>
          <input id="bd-name" value={name} maxLength={18} onChange={(e) => setName(e.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        </div>
        <div>
          <p className="text-sm font-medium">Colori</p>
          <div role="radiogroup" aria-label="Palette" className="mt-2 flex flex-wrap gap-3">
            {BRANDS.map((x) => (
              <button
                key={x.id}
                role="radio"
                aria-checked={b.id === x.id}
                aria-label={x.name}
                onClick={() => setB(x)}
                className={cn('relative size-11 overflow-hidden rounded-full ring-offset-2 ring-offset-background transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', b.id === x.id ? 'ring-2 ring-primary' : 'hover:scale-105')}
                style={{ background: `linear-gradient(135deg, ${x.primary} 55%, ${x.accent} 55%)` }}
              />
            ))}
          </div>
        </div>
        <div className="space-y-2.5 text-sm">
          <label className="flex cursor-pointer items-center gap-2.5">
            <input type="checkbox" checked={intro} onChange={(e) => setIntro(e.target.checked)} className="size-4 accent-[hsl(var(--primary))]" /> Apri il video con la scheda del brand
          </label>
          <label className="flex cursor-pointer items-center gap-2.5">
            <input type="checkbox" checked={logo} onChange={(e) => setLogo(e.target.checked)} className="size-4 accent-[hsl(var(--primary))]" /> Mostra il logo nel video
          </label>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">Nella piattaforma carichi il tuo logo e i tuoi colori una volta sola. Il testo sopra i colori diventa chiaro o scuro da solo, per restare leggibile.</p>
      </div>

      <div className="grid items-end gap-5 sm:grid-cols-[1.25fr_1fr_1fr]" aria-hidden>
        {/* Corso / pacchetto */}
        <div className="overflow-hidden rounded-2xl border bg-card shadow-card">
          <div className="p-4" style={{ background: b.primary, color: onP }}>
            {logo ? <Logo size={26} /> : <span className="text-sm font-extrabold">{shown}</span>}
            <p className="mt-6 text-lg font-bold leading-tight">Sicurezza sul lavoro</p>
            <p className="text-xs opacity-80">4 moduli · 12 lezioni</p>
          </div>
          <div className="space-y-2 p-4">
            <div className="h-2 w-full rounded bg-muted" />
            <div className="h-2 w-3/4 rounded bg-muted" />
            <span className="mt-2 inline-block rounded-lg px-3 py-1.5 text-xs font-semibold" style={{ background: b.primary, color: onP }}>Continua</span>
          </div>
          <p className="border-t px-4 py-2 text-[11px] text-muted-foreground">Corso e pacchetto SCORM</p>
        </div>
        {/* Scheda iniziale */}
        <div>
          <div className="relative aspect-[9/16] overflow-hidden rounded-2xl shadow-card ring-1 ring-black/10" style={{ background: intro ? b.primary : '#0b0b0f' }}>
            {intro ? (
              <div className="landing-fade grid h-full place-items-center" style={{ color: onP }}>
                <div className="text-center">
                  {logo ? <Logo size={34} plate={lum(b.primary) < 0.4} /> : <span className="text-base font-extrabold uppercase tracking-widest">{shown}</span>}
                  <span className="mx-auto mt-4 block h-1 w-12 rounded-full" style={{ background: onP === '#ffffff' ? b.accent : onP }} />
                </div>
              </div>
            ) : (
              <div className="grid h-full place-items-center px-3 text-center text-sm font-extrabold uppercase leading-tight text-white">Il tuo corso parte dall’indice</div>
            )}
          </div>
          <p className="mt-2 text-center text-[11px] text-muted-foreground">Primo fotogramma del video</p>
        </div>
        {/* Frame */}
        <div>
          <div className="relative aspect-[9/16] overflow-hidden rounded-2xl shadow-card ring-1 ring-black/10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={scene} alt="" className="absolute inset-0 size-full object-cover" />
            <span className="absolute inset-x-0 top-0 h-[3px]" style={{ background: b.accent }} />
            {logo && <span className="absolute left-2 top-3 text-white drop-shadow"><Logo size={16} plate /></span>}
            <span className="absolute left-2 right-2 top-[22%] -rotate-2 rounded px-1.5 py-1 text-center text-[11px] font-black uppercase leading-tight shadow" style={{ background: b.accent, color: onA }}>Zero urgenza</span>
            <span className="absolute inset-x-2 bottom-[22%] text-center text-sm font-black uppercase leading-tight text-white" style={{ textShadow: '0 2px 8px rgba(0,0,0,.7)' }}>Il corso non <span style={{ color: b.accent }}>risponde</span></span>
          </div>
          <p className="mt-2 text-center text-[11px] text-muted-foreground">Dentro il video</p>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════ Costi sotto controllo ═══════════════════════ */

const EXTRAS = [
  { id: 'voce', label: 'Voce narrante per ogni lezione' },
  { id: 'avatar', label: 'Un video con avatar per ogni lezione' },
  { id: 'cover', label: 'Copertina per ogni modulo' },
];

export function CostDemo() {
  const [on, setOn] = React.useState<Record<string, boolean>>({ voce: true });
  const count = Object.values(on).filter(Boolean).length;
  return (
    <div className="rounded-2xl border bg-card p-5 shadow-card sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <p className="font-semibold">Preventivo del corso</p>
        <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">Prima di generare</span>
      </div>
      <ul className="mt-4 divide-y text-sm">
        <li className="flex items-center justify-between py-2.5">
          <span>Struttura, lezioni e test</span>
          <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300"><Check className="size-3.5" /> Nel preventivo</span>
        </li>
        {EXTRAS.map((e) => (
          <li key={e.id} className="flex items-center justify-between gap-3 py-2.5">
            <label className="flex cursor-pointer items-center gap-2.5">
              <input type="checkbox" checked={Boolean(on[e.id])} onChange={(ev) => setOn((s) => ({ ...s, [e.id]: ev.target.checked }))} className="size-4 accent-[hsl(var(--primary))]" />
              {e.label}
            </label>
            <span className={cn('shrink-0 text-xs font-medium', on[e.id] ? 'text-emerald-700 dark:text-emerald-300' : 'text-muted-foreground')}>
              {on[e.id] ? 'Nel preventivo' : 'Dopo, con un clic'}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-4 rounded-xl bg-muted/60 p-3.5 text-sm">
        <p className="font-semibold">Al massimo: il tetto di spesa, non una stima.</p>
        <p className="mt-0.5 text-muted-foreground">
          {count === 0 ? 'Solo struttura, lezioni e test.' : `Struttura, lezioni, test e ${count} extra.`} Paghi solo quanto viene usato davvero.
        </p>
      </div>
    </div>
  );
}

/* ═══════════════════════ Podcast ═══════════════════════ */
const HOSTS = [
  { id: 'marta', name: 'Marta', role: 'Conduttrice', trait: 'curiosa e diretta', color: 'bg-emerald-400' },
  { id: 'luca', name: 'Luca', role: 'Esperto', trait: 'pacato, porta esempi concreti', color: 'bg-sky-400' },
  { id: 'giulia', name: 'Giulia', role: 'Voce critica', trait: 'scettica, fa le domande scomode', color: 'bg-amber-400' },
  { id: 'oscar', name: 'Oscar', role: 'Ospite', trait: 'racconta casi reali', color: 'bg-fuchsia-400' },
] as const;

const PODCAST_LINES: Array<[string, string]> = [
  ['marta', 'Oggi parliamo di un problema che conosciamo tutti: la formazione che nessuno finisce.'],
  ['luca', 'Il punto è che i contenuti sono lunghi e arrivano tutti insieme. Una puntata da dieci minuti si ascolta in auto.'],
  ['giulia', 'Bello, ma come faccio a sapere che sia davvero basata sui nostri documenti e non inventata?'],
  ['luca', 'Se carichi le fonti, la puntata si basa su quelle e non inventa oltre.'],
];

type PodStep = 'copione' | 'audio' | 'feed';

export function PodcastDemo() {
  const [active, setActive] = React.useState<string[]>(['marta', 'luca']);
  const [step, setStep] = React.useState<PodStep>('copione');
  const [visibility, setVisibility] = React.useState<'private' | 'public'>('private');
  const [playing, setPlaying] = React.useState(false);
  const [line, setLine] = React.useState(0);

  const hosts = HOSTS.filter((h) => active.includes(h.id));
  const lines = PODCAST_LINES.map(([id, t], i) => {
    const h = hosts.find((x) => x.id === id) ?? hosts[i % hosts.length];
    return { h, t };
  });

  React.useEffect(() => {
    if (!playing) return;
    if (reducedMotion()) return;
    const t = setInterval(() => setLine((l) => (l + 1) % lines.length), 2600);
    return () => clearInterval(t);
  }, [playing, lines.length]);

  function toggle(id: string) {
    setActive((cur) => {
      if (cur.includes(id)) return cur.length > 1 ? cur.filter((x) => x !== id) : cur;
      return cur.length < 4 ? [...cur, id] : cur;
    });
    setStep('copione');
    setPlaying(false);
  }

  const steps: Array<[PodStep, string]> = [['copione', '1 · Copione'], ['audio', '2 · Audio'], ['feed', '3 · Feed']];

  return (
    <div className="mx-auto grid max-w-5xl gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-white/50">Partecipanti ({hosts.length}/4)</p>
        <ul className="mt-3 space-y-2">
          {HOSTS.map((h) => {
            const on = active.includes(h.id);
            return (
              <li key={h.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(h.id)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-xl border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300',
                    on ? 'border-emerald-400/50 bg-emerald-400/10' : 'border-white/10 hover:bg-white/[0.05]',
                  )}
                >
                  <span className={cn('grid size-10 shrink-0 place-items-center rounded-full text-sm font-bold text-black', h.color, !on && 'opacity-40')}>{h.name[0]}</span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{h.name} <span className="font-normal text-white/50">· {h.role}</span></span>
                    <span className="block truncate text-xs text-white/55">{h.trait}</span>
                  </span>
                  {on && <Check className="ml-auto size-4 shrink-0 text-emerald-300" aria-hidden />}
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-xs text-white/50">Da 1 a 4 partecipanti, ognuno con il suo carattere e la sua voce. Ascolti l’anteprima della voce prima di scegliere.</p>
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
        <div role="tablist" aria-label="Fasi della puntata" className="flex gap-1.5 rounded-lg bg-black/30 p-1">
          {steps.map(([id, label]) => (
            <button
              key={id}
              role="tab"
              type="button"
              aria-selected={step === id}
              onClick={() => { setStep(id); if (id !== 'audio') setPlaying(false); }}
              className={cn('flex-1 rounded-md px-3 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 sm:text-sm', step === id ? 'bg-emerald-400 text-black' : 'text-white/65 hover:text-white')}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="landing-fade mt-4 min-h-[270px]" key={step + hosts.length}>
          {step === 'copione' && (
            <>
              <p className="text-xs text-white/50">Puntata di 10 minuti · basata sulle fonti che scegli · puoi correggere ogni battuta o premere «Riscrivi il copione»</p>
              <ul className="mt-3 space-y-2.5">
                {lines.map(({ h, t }, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <span className={cn('mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold text-black', h.color)}>{h.name[0]}</span>
                    <p className="rounded-xl rounded-tl-sm bg-white/[0.07] px-3 py-2 text-sm leading-snug text-white/85"><span className="font-semibold text-white">{h.name}: </span>{t}</p>
                  </li>
                ))}
              </ul>
            </>
          )}
          {step === 'audio' && (
            <>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setPlaying((p) => !p)}
                  className="rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-black transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  {playing ? 'Pausa' : 'Registra l’audio'}
                </button>
                <p className="text-xs text-white/50">Se cambi il copione l’audio risulta «da rifare»: lo rigeneri con un clic.</p>
              </div>
              <div className="mt-5 flex h-20 items-center gap-[3px]" aria-hidden>
                {Array.from({ length: 56 }).map((_, i) => (
                  <span
                    key={i}
                    className={cn('w-full rounded-full bg-emerald-300/70', playing && 'landing-wave')}
                    style={{ height: `${18 + ((i * 37) % 62)}%`, animationDelay: `${(i % 9) * 90}ms` }}
                  />
                ))}
              </div>
              <p className="mt-4 rounded-xl bg-white/[0.07] px-3 py-2 text-sm text-white/85" aria-live="polite">
                <span className="font-semibold">{lines[line % lines.length].h.name}: </span>{lines[line % lines.length].t}
              </p>
            </>
          )}
          {step === 'feed' && (
            <>
              <fieldset>
                <legend className="text-xs font-semibold uppercase tracking-wider text-white/50">Visibilità</legend>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {([['private', 'Privato', 'Solo chi ha il link'], ['public', 'Pubblico', 'Per Spotify e Apple Podcasts']] as const).map(([id, l, d]) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={visibility === id}
                      onClick={() => setVisibility(id)}
                      className={cn('rounded-xl border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300', visibility === id ? 'border-emerald-400/60 bg-emerald-400/10' : 'border-white/10 hover:bg-white/[0.05]')}
                    >
                      <span className="block text-sm font-semibold">{l}</span>
                      <span className="block text-xs text-white/55">{d}</span>
                    </button>
                  ))}
                </div>
              </fieldset>
              <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-white/50">Indirizzo del feed RSS</p>
              <p className="mt-1.5 break-all rounded-lg bg-black/40 px-3 py-2 font-mono text-xs text-emerald-200">https://…/feed/il-tuo-podcast.xml</p>
              <p className="mt-3 text-xs text-white/55">
                {visibility === 'public' ? 'Incolla l’indirizzo su Spotify e Apple Podcasts: le puntate pronte compaiono da sole.' : 'Il feed funziona solo per chi lo riceve da te: ideale per la formazione interna.'}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
