'use client';
import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  ChevronDown,
  Clapperboard,
  Clock,
  Coins,
  Compass,
  Database,
  FileText,
  FolderOpen,
  Globe,
  Info,
  Layers,
  LifeBuoy,
  Lightbulb,
  ListChecks,
  Mic,
  Palette,
  PencilLine,
  Presentation,
  Rocket,
  RotateCcw,
  Scissors,
  Search,
  Sparkles,
  UserRound,
  Video,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/cn';
import {
  HELP_CATEGORIES,
  HELP_GUIDES,
  HELP_TASKS,
  guideSearchText,
  normalizeForSearch,
  type GuideIcon,
  type HelpBlock,
  type HelpGuide,
} from '@/lib/help/guides';

const ICONS: Record<GuideIcon, React.ComponentType<{ className?: string }>> = {
  compass: Compass,
  layers: Layers,
  coins: Coins,
  topic: Globe,
  files: FolderOpen,
  slides: Presentation,
  video: Video,
  library: Clapperboard,
  podcast: Mic,
  avatar: UserRound,
  reopen: RotateCcw,
  edit: PencilLine,
  knowledge: Database,
  test: ListChecks,
  script: FileText,
  timeline: Scissors,
  director: Palette,
  publish: Rocket,
  brand: Palette,
  help: LifeBuoy,
};

const CALLOUT: Record<'tip' | 'warn' | 'cost' | 'info', { icon: React.ComponentType<{ className?: string }>; box: string; label: string }> = {
  tip: { icon: Lightbulb, box: 'border-emerald-300/60 bg-emerald-50 text-emerald-950 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-100', label: 'Suggerimento' },
  warn: { icon: AlertTriangle, box: 'border-amber-300/70 bg-amber-50 text-amber-950 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-100', label: 'Attenzione' },
  cost: { icon: Coins, box: 'border-sky-300/60 bg-sky-50 text-sky-950 dark:border-sky-400/30 dark:bg-sky-400/10 dark:text-sky-100', label: 'Costi' },
  info: { icon: Info, box: 'border-primary/25 bg-primary/5 text-foreground', label: 'Da sapere' },
};

const GUIDE_BY_ID = new Map(HELP_GUIDES.map((g) => [g.id, g]));

/** Testo con `**etichetta**` (chip) e `[[guida|testo]]` (rimando). */
function RichText({ text, onOpen }: { text: string; onOpen: (id: string) => void }) {
  const parts = text.split(/(\*\*[^*]+\*\*|__[^_]+__|\[\[[^\]]+\]\])/g).filter(Boolean);
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith('**')) {
          return (
            <span key={i} className="mx-px whitespace-nowrap rounded-md border bg-muted/60 px-1.5 py-px text-[0.92em] font-medium text-foreground">
              {p.slice(2, -2)}
            </span>
          );
        }
        if (p.startsWith('__')) return <strong key={i} className="font-semibold text-foreground">{p.slice(2, -2)}</strong>;
        if (p.startsWith('[[')) {
          const [id, label] = p.slice(2, -2).split('|');
          const target = GUIDE_BY_ID.get(id ?? '');
          if (!target) return <React.Fragment key={i}>{label ?? id}</React.Fragment>;
          return (
            <button
              key={i}
              type="button"
              onClick={() => onOpen(target.id)}
              className="font-medium text-primary underline-offset-2 hover:underline focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {label ?? target.title}
            </button>
          );
        }
        return <React.Fragment key={i}>{p}</React.Fragment>;
      })}
    </>
  );
}

function Blocks({ blocks, onOpen }: { blocks: HelpBlock[]; onOpen: (id: string) => void }) {
  return (
    <div className="space-y-5">
      {blocks.map((b, i) => {
        if (b.kind === 'text') {
          return (
            <p key={i} className="text-sm leading-relaxed text-muted-foreground">
              <RichText text={b.text} onOpen={onOpen} />
            </p>
          );
        }
        if (b.kind === 'steps') {
          return (
            <section key={i} className="space-y-3">
              {b.title && <h4 className="text-sm font-semibold">{b.title}</h4>}
              <ol className="space-y-3">
                {b.items.map((s, n) => (
                  <li key={n} className="flex gap-3">
                    <span
                      aria-hidden
                      className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
                    >
                      {n + 1}
                    </span>
                    <div className="min-w-0 flex-1 text-sm leading-relaxed">
                      <p>
                        <span className="sr-only">Passo {n + 1}: </span>
                        <RichText text={s.text} onOpen={onOpen} />
                      </p>
                      {s.detail && (
                        <p className="mt-1 text-[13px] text-muted-foreground">
                          <RichText text={s.detail} onOpen={onOpen} />
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          );
        }
        if (b.kind === 'list') {
          return (
            <section key={i} className="space-y-2">
              {b.title && <h4 className="text-sm font-semibold">{b.title}</h4>}
              <ul className="space-y-1.5 text-sm leading-relaxed">
                {b.items.map((t, n) => (
                  <li key={n} className="flex gap-2">
                    <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-primary/70" />
                    <span>
                      <RichText text={t} onOpen={onOpen} />
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          );
        }
        if (b.kind === 'table') {
          return (
            <div key={i} className="overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[32rem] text-left text-sm">
                <thead className="bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    {b.head.map((h) => (
                      <th key={h} scope="col" className="px-3 py-2 font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {b.rows.map((r, n) => (
                    <tr key={n} className="align-top">
                      {r.map((c, k) => (
                        <td key={k} className={cn('px-3 py-2.5 leading-relaxed', k === 0 ? 'font-medium' : 'text-muted-foreground')}>
                          <RichText text={c} onOpen={onOpen} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        const c = CALLOUT[b.tone];
        return (
          <aside key={i} className={cn('flex gap-3 rounded-lg border p-3 text-sm', c.box)}>
            <c.icon className="mt-0.5 size-4 shrink-0" aria-hidden />
            <div className="min-w-0 space-y-0.5">
              <p className="font-semibold">{b.title ?? c.label}</p>
              <p className="leading-relaxed opacity-90">
                <RichText text={b.text} onOpen={onOpen} />
              </p>
            </div>
          </aside>
        );
      })}
    </div>
  );
}

function GuideCard({ guide, open, onToggle, onOpen }: { guide: HelpGuide; open: boolean; onToggle: () => void; onOpen: (id: string) => void }) {
  const Icon = ICONS[guide.icon];
  const panelId = `guide-panel-${guide.id}`;
  return (
    <article id={guide.id} className={cn('scroll-mt-24 overflow-hidden rounded-xl border bg-card shadow-sm transition-shadow', open && 'shadow-md ring-1 ring-primary/20')}>
      <h3>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={panelId}
          className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
            <Icon className="size-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold leading-snug">{guide.title}</span>
            <span className="block text-sm text-muted-foreground">{guide.summary}</span>
          </span>
          <span className="hidden shrink-0 items-center gap-1.5 sm:flex">
            {guide.time && (
              <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                <Clock className="size-3" aria-hidden /> {guide.time}
              </span>
            )}
            {guide.cost === 'credits' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-medium text-sky-900 dark:bg-sky-400/15 dark:text-sky-200">
                <Coins className="size-3" aria-hidden /> Usa crediti
              </span>
            )}
          </span>
          <ChevronDown className={cn('size-5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none', open && 'rotate-180')} aria-hidden />
        </button>
      </h3>
      {open && (
        <div id={panelId} role="region" aria-label={guide.title} className="space-y-5 border-t px-4 py-5 sm:px-6">
          {guide.needs && guide.needs.length > 0 && (
            <div className="rounded-lg bg-muted/40 p-3">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Cosa ti serve</p>
              <ul className="space-y-1 text-sm">
                {guide.needs.map((n) => (
                  <li key={n} className="flex gap-2">
                    <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-primary/70" />
                    <span>
                      <RichText text={n} onOpen={onOpen} />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Blocks blocks={guide.blocks} onOpen={onOpen} />
          {(guide.action || (guide.related && guide.related.length > 0)) && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
              {guide.related && guide.related.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5 text-sm">
                  <span className="text-muted-foreground">Vedi anche:</span>
                  {guide.related.map((id) => {
                    const g = GUIDE_BY_ID.get(id);
                    return g ? (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onOpen(id)}
                        className="rounded-full border bg-background px-2.5 py-1 text-xs font-medium hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {g.title}
                      </button>
                    ) : null;
                  })}
                </div>
              ) : (
                <span />
              )}
              {guide.action && (
                <Button asChild>
                  <Link href={guide.action.href}>
                    {guide.action.label} <ArrowRight className="size-4" />
                  </Link>
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}

/**
 * Centro guida: «Cosa vuoi fare?», un indice laterale e le guide passo per passo raggruppate per
 * argomento. Ogni guida si apre in linea (una alla volta) e ha un indirizzo proprio (`#id`), così
 * si può condividere o linkare da altre pagine. La ricerca scorre tutto il testo delle guide.
 */
export function HelpCenter() {
  const [query, setQuery] = React.useState('');
  const [openId, setOpenId] = React.useState<string | null>(null);
  const searchRef = React.useRef<HTMLInputElement>(null);
  const pendingScroll = React.useRef<string | null>(null);

  // Apre la guida indicata dall'indirizzo (#id), anche se cambia mentre la pagina è aperta.
  React.useEffect(() => {
    const fromHash = () => {
      const id = decodeURIComponent(window.location.hash.replace(/^#/, ''));
      if (id && GUIDE_BY_ID.has(id)) {
        pendingScroll.current = id;
        setQuery('');
        setOpenId(id);
      }
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    return () => window.removeEventListener('hashchange', fromHash);
  }, []);

  // Dopo l'apertura porta la guida in vista.
  React.useEffect(() => {
    const id = pendingScroll.current;
    if (!id || openId !== id) return;
    pendingScroll.current = null;
    const el = document.getElementById(id);
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    requestAnimationFrame(() => el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }));
  }, [openId, query]);

  const open = React.useCallback((id: string) => {
    pendingScroll.current = id;
    setQuery('');
    setOpenId(id);
    window.history.replaceState(null, '', `#${id}`);
  }, []);

  const toggle = (id: string) => {
    setOpenId((cur) => {
      const next = cur === id ? null : id;
      window.history.replaceState(null, '', next ? `#${next}` : window.location.pathname + window.location.search);
      if (next) pendingScroll.current = next;
      return next;
    });
  };

  const index = React.useMemo(() => HELP_GUIDES.map((g) => ({ g, text: guideSearchText(g) })), []);
  const words = React.useMemo(() => normalizeForSearch(query).split(/\s+/).filter((w) => w.length > 0), [query]);
  const searching = words.length > 0;
  const matches = React.useMemo(() => (searching ? new Set(index.filter((x) => words.every((w) => x.text.includes(w))).map((x) => x.g.id)) : null), [index, words, searching]);
  const visible = (g: HelpGuide) => !matches || matches.has(g.id);
  const total = matches ? matches.size : HELP_GUIDES.length;

  // Con un solo risultato la guida si apre da sola.
  React.useEffect(() => {
    if (matches && matches.size === 1) setOpenId([...matches][0]!);
  }, [matches]);

  // «/» porta il cursore sulla ricerca (come nelle documentazioni).
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key === '/' && t && !/^(input|textarea|select)$/i.test(t.tagName) && !t.isContentEditable) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="space-y-8">
      {/* Ricerca */}
      <div role="search" className="relative max-w-2xl">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          ref={searchRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cerca nella guida: es. «knowledge», «rigenerare», «SCORM»"
          aria-label="Cerca nella guida"
          className="h-12 pl-11 pr-11 text-base"
          autoComplete="off"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              searchRef.current?.focus();
            }}
            aria-label="Cancella la ricerca"
            className="absolute right-3 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-4" />
          </button>
        )}
        <p className="sr-only" role="status" aria-live="polite">
          {searching ? `${total} ${total === 1 ? 'guida trovata' : 'guide trovate'}` : ''}
        </p>
      </div>

      {/* Cosa vuoi fare? */}
      {!searching && (
        <section aria-labelledby="help-tasks">
          <h2 id="help-tasks" className="mb-3 text-base font-semibold">
            Cosa vuoi fare?
          </h2>
          <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
            {HELP_TASKS.map((t) => {
              const g = GUIDE_BY_ID.get(t.guide);
              if (!g) return null;
              const Icon = ICONS[g.icon];
              return (
                <button
                  key={t.guide}
                  type="button"
                  onClick={() => open(t.guide)}
                  className="group flex items-center gap-3 rounded-xl border bg-card p-3.5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
                    <Icon className="size-[18px]" aria-hidden />
                  </span>
                  <span className="flex-1 text-sm font-medium leading-snug">{t.label}</span>
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden />
                </button>
              );
            })}
          </div>
        </section>
      )}

      <div className="grid gap-8 lg:grid-cols-[15rem_minmax(0,1fr)]">
        {/* Indice */}
        <nav aria-label="Indice della guida" className="hidden lg:block">
          <div className="space-y-5 pr-1">
            {HELP_CATEGORIES.map((c) => {
              const guides = HELP_GUIDES.filter((g) => g.category === c.id && visible(g));
              if (guides.length === 0) return null;
              return (
                <div key={c.id}>
                  <p className="mb-1.5 px-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{c.title}</p>
                  <ul className="space-y-0.5">
                    {guides.map((g) => (
                      <li key={g.id}>
                        <button
                          type="button"
                          onClick={() => open(g.id)}
                          aria-current={openId === g.id ? 'true' : undefined}
                          className={cn(
                            'w-full rounded-md px-2 py-1.5 text-left text-sm leading-snug transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                            openId === g.id ? 'bg-primary/10 font-medium text-foreground' : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                          )}
                        >
                          {g.title}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </nav>

        {/* Guide */}
        <div className="min-w-0 space-y-10">
          {searching && total === 0 && (
            <div className="rounded-xl border border-dashed p-8 text-center">
              <BookOpen className="mx-auto mb-2 size-8 text-muted-foreground" aria-hidden />
              <p className="font-medium">Nessuna guida corrisponde a «{query}»</p>
              <p className="mt-1 text-sm text-muted-foreground">Prova con una parola più semplice (es. «corso», «video», «knowledge») oppure sfoglia tutte le guide.</p>
              <Button variant="outline" className="mt-4" onClick={() => setQuery('')}>
                <Sparkles className="size-4" /> Mostra tutte le guide
              </Button>
            </div>
          )}
          {HELP_CATEGORIES.map((c) => {
            const guides = HELP_GUIDES.filter((g) => g.category === c.id && visible(g));
            if (guides.length === 0) return null;
            return (
              <section key={c.id} aria-labelledby={`cat-${c.id}`} className="space-y-3">
                <div>
                  <h2 id={`cat-${c.id}`} className="text-lg font-semibold">
                    {c.title}
                  </h2>
                  <p className="text-sm text-muted-foreground">{c.hint}</p>
                </div>
                <div className="space-y-3">
                  {guides.map((g) => (
                    <GuideCard key={g.id} guide={g} open={openId === g.id} onToggle={() => toggle(g.id)} onOpen={open} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
