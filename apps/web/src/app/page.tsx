import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  Clapperboard,
  Database,
  FileCheck2,
  Gauge,
  KeyRound,
  Layers,
  MessageCircle,
  Mic,
  Palette,
  ScrollText,
  Share2,
  ShieldCheck,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { HeroMock } from '@/components/landing/hero-mock';

const FEATURES: Array<{ icon: LucideIcon; title: string; desc: string; points: string[]; className?: string }> = [
  {
    icon: BookOpen,
    title: 'Corsi interattivi',
    desc: 'Da un brief o dai tuoi documenti a moduli, lezioni e test pronti da rivedere in un editor a blocchi.',
    points: ['Revisione umana prima di pubblicare', 'Esporti in SCORM 1.2 e 2004', 'Funzionano su qualsiasi LMS'],
    className: 'lg:col-span-2',
  },
  {
    icon: Clapperboard,
    title: 'Video e avatar',
    desc: 'Video lezione con voce AI e presentatore avatar, nel look del tuo brand.',
    points: ['Voci naturali in più lingue', 'Avatar come presentatore'],
  },
  {
    icon: Share2,
    title: 'Contenuti social',
    desc: 'Reel, TikTok, Shorts e post: un copione, un video per formato e un testo su misura per ogni piattaforma.',
    points: ['LinkedIn, Instagram, TikTok, YouTube, Facebook, X', 'Approvi tu prima di pubblicare'],
    className: 'lg:col-span-2',
  },
  {
    icon: MessageCircle,
    title: 'Chiedi al corso',
    desc: 'Un assistente dentro il corso risponde dai contenuti e cita le fonti.',
    points: ['Risposte ancorate al corso', 'Anche nel pacchetto SCORM'],
  },
  {
    icon: Mic,
    title: 'Podcast',
    desc: 'Puntate con conduttori AI dal materiale che già hai, pronte da ascoltare e distribuire.',
    points: ['Idee salvate finché non le elimini', 'Feed per le piattaforme audio'],
  },
  {
    icon: Palette,
    title: 'Brand su tutto',
    desc: 'Colori e logo applicati a corsi, pacchetti, video e copertine. Più brand per lo stesso contenuto.',
    points: ['Scheda iniziale e logo a scelta', 'Un brand per ogni cliente o reparto'],
    className: 'lg:col-span-2',
  },
];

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
            <a href="#come-funziona" className="transition-colors hover:text-white">Come funziona</a>
            <a href="#sicurezza" className="transition-colors hover:text-white">Sicurezza</a>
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

      {/* Funzioni */}
      <section id="funzioni" className="scroll-mt-20 py-20 md:py-28">
        <div className="mx-auto max-w-[1360px] px-5 sm:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-primary">Cosa fa</p>
            <h2 className="mt-3 text-balance text-3xl font-bold tracking-tight md:text-4xl">Un’unica fonte, tutti i formati</h2>
            <p className="mt-4 text-pretty text-muted-foreground md:text-lg">
              Lavori una volta sola sulla conoscenza della tua azienda e la trasformi in corsi, video, audio e post, sempre con il tuo aspetto.
            </p>
          </div>
          <div className="mt-14 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <article
                key={f.title}
                className={`group relative flex flex-col overflow-hidden rounded-2xl border bg-card p-6 shadow-card transition duration-300 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-elevate ${f.className ?? ''}`}
              >
                <div className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full bg-[hsl(var(--platform-accent)/0.10)] blur-2xl transition-opacity duration-300 group-hover:opacity-100" aria-hidden />
                <div className="relative grid size-11 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm">
                  <f.icon className="size-5" />
                </div>
                <h3 className="relative mt-5 text-lg font-semibold">{f.title}</h3>
                <p className="relative mt-2 text-sm leading-relaxed text-muted-foreground">{f.desc}</p>
                <ul className="relative mt-4 space-y-1.5 text-sm">
                  {f.points.map((p) => (
                    <li key={p} className="flex items-start gap-2">
                      <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-[hsl(var(--platform-accent))]" />
                      <span className="text-foreground/80">{p}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Come funziona */}
      <section id="come-funziona" className="scroll-mt-20 border-y bg-muted/40 py-20 md:py-28">
        <div className="mx-auto max-w-[1360px] px-5 sm:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-primary">Come funziona</p>
            <h2 className="mt-3 text-balance text-3xl font-bold tracking-tight md:text-4xl">Dal documento al contenuto pubblicato</h2>
          </div>
          <ol className="relative mt-14 grid gap-6 md:grid-cols-3">
            <div className="pointer-events-none absolute left-[16%] right-[16%] top-7 hidden h-px bg-gradient-to-r from-transparent via-primary/30 to-transparent md:block" aria-hidden />
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative flex flex-col items-center text-center">
                <div className="relative grid size-14 place-items-center rounded-2xl border bg-card shadow-card">
                  <s.icon className="size-6 text-primary" />
                  <span className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{i + 1}</span>
                </div>
                <h3 className="mt-5 text-lg font-semibold">{s.title}</h3>
                <p className="mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">{s.desc}</p>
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
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-primary">
              <ShieldCheck className="size-4" /> Pensata per le aziende
            </p>
            <h2 className="mt-3 text-balance text-3xl font-bold tracking-tight md:text-4xl">Controllo, tracciabilità e costi chiari</h2>
            <p className="mt-4 text-pretty text-muted-foreground md:text-lg">
              Più persone, più clienti, più brand nello stesso posto, senza mescolare i dati e senza sorprese sulla spesa.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {TRUST.map((t) => (
              <div key={t.title} className="rounded-2xl border bg-card p-5 shadow-card">
                <t.icon className="size-5 text-primary" />
                <h3 className="mt-3 font-semibold">{t.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{t.desc}</p>
              </div>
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
