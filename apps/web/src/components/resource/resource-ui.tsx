'use client';
import * as React from 'react';
import { Eye, FileText, Hand, Layers, Palette, Rocket, type LucideIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/cn';
import { useGuardedChange } from '@/lib/unsaved';

/**
 * Schede comuni a ogni risorsa (corso, video con avatar, podcast): stesso nome, stessa icona,
 * stesso ordine. «Contenuti» sono le lezioni di un corso o i copioni e le clip di un video;
 * «Aspetto» raccoglie brand, copertina e regia; «Pubblica» porta fuori il risultato (SCORM, MP4, feed).
 */
export type ResourceTabId = 'overview' | 'content' | 'look' | 'preview' | 'publish';
export const RESOURCE_TABS: Record<ResourceTabId, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  overview: { label: 'Panoramica', icon: Layers },
  content: { label: 'Contenuti', icon: FileText },
  look: { label: 'Aspetto', icon: Palette },
  preview: { label: 'Anteprima', icon: Eye },
  publish: { label: 'Pubblica', icon: Rocket },
};

export interface ResourceTabItem<T extends string = ResourceTabId> {
  id: T;
  /** Pallino con un numero (es. clip da rifare). */
  badge?: number;
  /** Etichetta diversa da quella standard, solo se serve davvero. */
  label?: string;
}

/** Barra delle schede, identica in ogni pagina di risorsa. */
export function ResourceTabs<T extends ResourceTabId>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: Array<ResourceTabItem<T>>;
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  const listRef = React.useRef<HTMLDivElement>(null);
  const guarded = useGuardedChange(onChange);
  // Frecce, Home e End spostano la selezione (pattern WAI-ARIA tabs, attivazione automatica).
  function onKeyDown(e: React.KeyboardEvent) {
    const i = tabs.findIndex((t) => t.id === value);
    let next = -1;
    if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    if (next < 0) return;
    e.preventDefault();
    guarded(tabs[next]!.id);
    listRef.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
  }
  return (
    <div ref={listRef} role="tablist" aria-label={label} onKeyDown={onKeyDown} className="flex gap-1 overflow-x-auto rounded-lg border bg-muted/30 p-1">
      {tabs.map((t) => {
        const def = RESOURCE_TABS[t.id];
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={value === t.id}
            tabIndex={value === t.id ? 0 : -1}
            onClick={() => guarded(t.id)}
            className={cn(
              'flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              value === t.id ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <def.icon className="size-4" aria-hidden /> {t.label ?? def.label}
            {t.badge ? <span className="rounded-full bg-amber-500 px-1.5 text-xs font-semibold tabular-nums text-white">{t.badge}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Testata di una risorsa: miniatura o icona, riga di stato e azione principale. Uguale per corsi
 * e video, così chi sa usare l'una sa usare l'altra.
 */
export function ResourceSummary({
  lead,
  badge,
  status,
  children,
  actions,
}: {
  /** Copertina o icona della risorsa. */
  lead: React.ReactNode;
  /** Badge del tipo (CourseKindBadge / VideoKindBadge). */
  badge?: React.ReactNode;
  /** Riga di stato: conteggi e avanzamento. */
  status?: React.ReactNode;
  /** Corpo libero (frase di stato, barra di avanzamento…). */
  children?: React.ReactNode;
  /** Azione principale e secondarie, a destra. */
  actions?: React.ReactNode;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
        <div className="shrink-0">{lead}</div>
        <div className="min-w-0 flex-1 space-y-2">
          {(badge || status) && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {badge}
              {status}
            </div>
          )}
          {children}
        </div>
        {actions && <div className="flex shrink-0 flex-col gap-2 sm:items-end">{actions}</div>}
      </CardContent>
    </Card>
  );
}

/** Icona quadrata per le risorse senza copertina (video, podcast). */
export function ResourceIcon({ children }: { children: React.ReactNode }) {
  return <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">{children}</div>;
}

/** Scheda di impostazione: titolo, spiegazione in una riga e contenuto. Uguale per ogni opzione di un corso. */
export function SettingsCard({
  title,
  description,
  status,
  saving,
  children,
}: {
  title: string;
  description?: React.ReactNode;
  /** Valore attuale in breve (es. nome del brand scelto). */
  status?: React.ReactNode;
  saving?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <header className="flex flex-wrap items-start justify-between gap-2 border-b bg-muted/30 px-5 py-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">{title}</h3>
          {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
        </div>
        {status && <span className="shrink-0 rounded-full bg-background px-2.5 py-0.5 text-xs font-medium text-foreground ring-1 ring-border">{status}</span>}
      </header>
      <fieldset disabled={saving} className="min-w-0 p-5">
        {children}
      </fieldset>
    </section>
  );
}

/** Titolo di un gruppo di impostazioni, con la frase che dice a cosa servono. */
export function SettingsGroup({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="border-b pb-2">
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

export interface SubSection {
  id: string;
  label: string;
  /** Una riga: cosa si fa qui. Compare sopra il contenuto. */
  hint: string;
  icon: LucideIcon;
  /** Numero o testo breve accanto al nome (es. «2» cose da fare). */
  badge?: React.ReactNode;
  /** Contenuto: si crea solo quando la sezione è aperta. */
  render: () => React.ReactNode;
}

/**
 * Le parti di una scheda, una alla volta: elenco a sinistra (in alto su schermi stretti) e, a
 * destra, il titolo della parte, a cosa serve e il suo contenuto. Così non si scorre una pagina
 * lunghissima per scoprire cosa si può fare: si vede subito l'elenco e si apre ciò che serve.
 */
export function SubSections({
  sections,
  value,
  onChange,
  label,
}: {
  sections: SubSection[];
  value: string;
  onChange: (id: string) => void;
  label: string;
}) {
  const guarded = useGuardedChange(onChange);
  const current = sections.find((s) => s.id === value) ?? sections[0];
  if (!current) return null;
  return (
    <div className="grid gap-5 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <nav aria-label={label} className="flex gap-1 overflow-x-auto rounded-xl border bg-card p-1.5 lg:flex-col lg:gap-0.5 lg:self-start lg:overflow-visible">
        {sections.map((sec) => {
          const active = sec.id === current.id;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => guarded(sec.id)}
              aria-current={active ? 'true' : undefined}
              className={cn(
                'flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:whitespace-normal',
                active ? 'bg-primary/10 font-semibold text-primary' : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
              )}
            >
              <sec.icon className="size-4 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1">{sec.label}</span>
              {sec.badge !== undefined && sec.badge !== null && sec.badge !== '' && (
                <span className="shrink-0 rounded-full bg-amber-500/90 px-1.5 text-xs font-semibold text-white">{sec.badge}</span>
              )}
            </button>
          );
        })}
      </nav>
      <div role="region" aria-label={current.label} className="min-w-0 space-y-4">
        <header className="border-b pb-3">
          <h2 className="text-lg font-semibold">{current.label}</h2>
          <p className="text-sm text-muted-foreground">{current.hint}</p>
        </header>
        {current.render()}
      </div>
    </div>
  );
}

/**
 * Avviso «il processo è fermo e aspetta te»: dice che cosa è in pausa, che cosa succede se
 * confermi e dà un unico pulsante ben visibile. Si usa ogni volta che un passo richiede il via
 * dell'utente (approvare i copioni, confermare la struttura, avviare le clip a pagamento).
 */
export function AwaitingYou({
  title,
  children,
  action,
  className,
  sticky = false,
}: {
  title: string;
  children?: React.ReactNode;
  /** Il pulsante che conferma e fa ripartire il processo. */
  action?: React.ReactNode;
  className?: string;
  /** Resta visibile in alto mentre scorri una pagina lunga. */
  sticky?: boolean;
}) {
  return (
    <div
      role="status"
      className={cn(
        'flex flex-col gap-3 rounded-xl border-2 border-amber-400/70 bg-amber-50 p-4 text-amber-950 dark:border-amber-400/50 dark:bg-amber-400/10 dark:text-amber-100 sm:flex-row sm:items-center',
        sticky && 'sticky top-[76px] z-20 shadow-float',
        className,
      )}
    >
      <span className="relative grid size-10 shrink-0 place-items-center rounded-full bg-amber-400/30" aria-hidden>
        <span className="absolute inset-0 rounded-full bg-amber-400/40 motion-safe:animate-ping" />
        <Hand className="relative size-5" />
      </span>
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">In pausa · serve la tua conferma</p>
        <p className="text-base font-semibold leading-snug">{title}</p>
        {children && <div className="text-sm text-amber-900/90 dark:text-amber-100/90">{children}</div>}
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}
