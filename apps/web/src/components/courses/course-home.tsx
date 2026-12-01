'use client';

import * as React from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  CircleDashed,
  Clapperboard,
  Eye,
  FileText,
  Layers,
  ListChecks,
  Loader2,
  PencilLine,
  RefreshCw,
  Rocket,
  Settings2,
  Sparkles,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { CoursePreview } from '@/components/courses/course-preview';
import { CoursePricingPanel } from '@/components/courses/course-pricing-panel';
import { ExportDialog } from '@/components/courses/export-dialog';
import { useActiveJobs, useCourse, useModules, useWallet } from '@/lib/api/hooks';
import type { LessonView } from '@/lib/api/types';
import { usePendingAssessments } from '@/lib/use-pending-assessments';
import { cn } from '@/lib/cn';
import type { TabId } from './course-wizard';

/** Dove portare l'utente nell'editor completo. */
export type AdvancedTarget = { tab?: TabId; lessonId?: string };

type HomeTab = 'lessons' | 'preview' | 'publish';
const TABS: Array<{ id: HomeTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'lessons', label: 'Lezioni', icon: Layers },
  { id: 'preview', label: 'Anteprima', icon: Eye },
  { id: 'publish', label: 'Pubblica', icon: Rocket },
];

const FORMAT: Record<NonNullable<LessonView['format']>, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  standard: { label: 'Lezione completa', icon: BookOpen },
  pillola: { label: 'Pillola', icon: Zap },
  pillola_interattiva: { label: 'Pillola interattiva', icon: Sparkles },
  video_first: { label: 'Video-lezione', icon: Clapperboard },
};

function lessonState(l: LessonView): { label: string; tone: string; icon: React.ComponentType<{ className?: string }> } {
  if (l.blocks.length === 0) return { label: 'Da scrivere', tone: 'bg-muted text-muted-foreground', icon: CircleDashed };
  if (l.contentStale) return { label: 'Da aggiornare', tone: 'bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200', icon: RefreshCw };
  if (l.status === 'APPROVED') return { label: 'Approvata', tone: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-400/15 dark:text-emerald-200', icon: CheckCircle2 };
  return { label: 'Pronta', tone: 'bg-sky-100 text-sky-900 dark:bg-sky-400/15 dark:text-sky-200', icon: CheckCircle2 };
}

/**
 * Panoramica del corso: il punto d'ingresso quando si rientra in un corso. Una frase di stato con
 * la prossima azione, l'elenco delle lezioni con «Modifica» su ognuna, l'anteprima e la
 * pubblicazione. L'editor completo (struttura, impostazioni, test) resta a un clic: «Editor completo».
 */
export function CourseHome({ courseId, onAdvanced }: { courseId: string; onAdvanced: (target?: AdvancedTarget) => void }) {
  const course = useCourse(courseId);
  const modules = useModules(courseId);
  const jobs = useActiveJobs(courseId);
  const creditsOn = useWallet().data?.enabled === true;
  const pendingTests = usePendingAssessments(courseId, modules.data ?? []);
  const mods = React.useMemo(() => modules.data ?? [], [modules.data]);
  const lessons = mods.flatMap((m) => m.lessons);
  const hasStructure = lessons.length > 0;
  const ready = lessons.filter((l) => l.blocks.length > 0).length;
  const stale = lessons.filter((l) => l.blocks.length > 0 && l.contentStale).length;
  const allReady = hasStructure && ready === lessons.length;
  const hasCover = Boolean(course.data?.coverImageUrl);
  const generating = (jobs.data?.length ?? 0) > 0;
  const [tab, setTab] = React.useState<HomeTab | null>(null);
  // Scheda iniziale dallo stato reale: corso pronto → anteprima, altrimenti le lezioni.
  const current: HomeTab = tab ?? (allReady && !stale ? 'preview' : 'lessons');

  if (course.isLoading || modules.isLoading) return <Skeleton className="h-72 w-full" />;
  if (!course.data) return null;

  const milestones = [hasStructure, allReady, hasStructure && pendingTests.pendingCount === 0, hasCover];
  const pct = Math.round((milestones.filter(Boolean).length / milestones.length) * 100);
  const next: { text: string; label?: string; run?: () => void } = generating
    ? { text: 'Stiamo generando: il lavoro prosegue sul server anche se chiudi la pagina.' }
    : !hasStructure
      ? { text: 'Il corso non ha ancora moduli e lezioni.', label: 'Crea la struttura', run: () => onAdvanced({ tab: 'content' }) }
      : !allReady
        ? { text: `${lessons.length - ready} ${lessons.length - ready === 1 ? 'lezione da scrivere' : 'lezioni da scrivere'}.`, label: 'Genera i contenuti', run: () => onAdvanced({ tab: 'content' }) }
        : stale > 0
          ? { text: `${stale} ${stale === 1 ? 'lezione da aggiornare' : 'lezioni da aggiornare'}: le impostazioni sono cambiate dopo la generazione.`, label: 'Aggiorna', run: () => onAdvanced({ tab: 'content' }) }
          : pendingTests.pendingCount > 0
            ? { text: pendingTests.pendingCount === 1 ? 'Manca 1 test.' : `Mancano ${pendingTests.pendingCount} test.`, label: 'Vai ai test', run: () => onAdvanced({ tab: 'content' }) }
            : !hasCover
              ? { text: 'Manca la copertina del corso.', label: 'Aggiungi la copertina', run: () => onAdvanced({ tab: 'settings' }) }
              : { text: 'Il corso è pronto: guardalo e pubblicalo.', label: 'Pubblica', run: () => setTab('publish') };

  return (
    <div className="space-y-4">
      {/* Testata: copertina, numeri, stato e prossima azione. */}
      <Card className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary via-emerald-300 to-sky-300" />
        <CardContent className="flex flex-col gap-4 p-4 pt-5 sm:flex-row sm:items-center">
          <div className="aspect-[16/9] w-full shrink-0 overflow-hidden rounded-lg border bg-muted sm:w-44">
            {course.data.coverImageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- URL firmato dinamico
              <img src={course.data.coverImageUrl} alt="" className="size-full object-cover" style={{ objectPosition: `50% ${course.data.coverPosition ?? 50}%` }} />
            ) : (
              <div className="grid size-full place-items-center bg-gradient-to-br from-primary/15 to-sky-200/30">
                <BookOpen className="size-7 text-primary/60" />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-xs text-muted-foreground">
              {mods.length} {mods.length === 1 ? 'modulo' : 'moduli'} · {lessons.length} {lessons.length === 1 ? 'lezione' : 'lezioni'}
              {hasStructure ? ` · ${ready}/${lessons.length} pronte` : ''}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {generating && <Loader2 className="size-4 animate-spin text-primary" />}
              <p className="text-sm font-medium">{next.text}</p>
            </div>
            <div className="h-1.5 w-full max-w-md overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Completamento del corso" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
            </div>
          </div>
          <div className="flex shrink-0 flex-col gap-2 sm:items-end">
            {next.label && next.run && (
              <Button onClick={next.run} disabled={generating}>
                {next.label} <ChevronRight className="size-4" />
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={() => onAdvanced()} title="Struttura, impostazioni, copertina, brand e test: tutte le opzioni">
              <Settings2 className="size-4" /> Editor completo
            </Button>
          </div>
        </CardContent>
      </Card>

      <div role="tablist" aria-label="Sezioni del corso" className="flex gap-1 overflow-x-auto rounded-lg border bg-muted/30 p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={current === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              'flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition-colors',
              current === t.id ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <t.icon className="size-4" /> {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel">
        {current === 'lessons' && (
          <div className="space-y-4">
            {!hasStructure ? (
              <Card className="border-dashed">
                <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
                  <Layers className="size-8 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">Il corso è vuoto: crea moduli e lezioni dall&apos;editor.</p>
                  <Button onClick={() => onAdvanced({ tab: 'content' })}>Crea la struttura</Button>
                </CardContent>
              </Card>
            ) : (
              mods.map((m, mi) => (
                <section key={m.id} className="overflow-hidden rounded-xl border bg-card">
                  <header className="flex items-center gap-3 border-b bg-muted/30 px-4 py-2.5">
                    <span className="grid size-6 shrink-0 place-items-center rounded-md bg-primary/10 text-xs font-semibold text-primary">{mi + 1}</span>
                    <h3 className="min-w-0 flex-1 truncate text-sm font-semibold">{m.title}</h3>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {m.lessons.length} {m.lessons.length === 1 ? 'lezione' : 'lezioni'}
                    </span>
                  </header>
                  <ul className="divide-y">
                    {m.lessons.map((l) => {
                      const f = FORMAT[l.format ?? 'standard'];
                      const st = lessonState(l);
                      return (
                        <li key={l.id} className="group flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-accent/30">
                          <f.icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{l.title}</p>
                            <p className="text-xs text-muted-foreground">{f.label}</p>
                          </div>
                          <span className={cn('hidden shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium sm:inline-flex', st.tone)}>
                            <st.icon className="size-3" /> {st.label}
                          </span>
                          <Button size="sm" variant="outline" onClick={() => onAdvanced({ tab: 'content', lessonId: l.id })} aria-label={`Modifica la lezione ${l.title}`}>
                            <PencilLine className="size-4" /> Modifica
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))
            )}
            {hasStructure && (
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => onAdvanced({ tab: 'content' })}>
                  <ListChecks className="size-4" /> Test del corso{pendingTests.pendingCount > 0 ? ` (${pendingTests.pendingCount} da generare)` : ''}
                </Button>
                <Button variant="outline" size="sm" onClick={() => onAdvanced({ tab: 'settings' })}>
                  <FileText className="size-4" /> Copertina, brand e docente
                </Button>
              </div>
            )}
          </div>
        )}
        {current === 'preview' && <CoursePreview courseId={courseId} />}
        {current === 'publish' && (
          <div className="space-y-4">
            <Card>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <p className="font-medium">Esporta il pacchetto SCORM</p>
                  <p className="text-sm text-muted-foreground">Controlla prima l&apos;anteprima: il pacchetto si carica in qualsiasi LMS.</p>
                </div>
                <ExportDialog courseId={courseId} />
              </CardContent>
            </Card>
            <details className="group rounded-lg border bg-muted/20">
              <summary className="cursor-pointer list-none px-4 py-2.5 text-sm font-medium text-muted-foreground hover:text-foreground">
                {creditsOn ? 'Crediti usati per questo corso' : 'Costo del corso'}
              </summary>
              <div className="border-t p-4">
                <CoursePricingPanel courseId={courseId} />
              </div>
            </details>
          </div>
        )}
      </div>
    </div>
  );
}
