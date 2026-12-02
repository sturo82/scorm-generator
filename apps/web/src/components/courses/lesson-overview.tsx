'use client';
import * as React from 'react';
import { BookOpen, CheckCircle2, CircleDashed, Clapperboard, Layers, PencilLine, RefreshCw, Sparkles, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/cn';
import type { LessonView, ModuleView } from '@/lib/api/types';

const FORMAT: Record<NonNullable<LessonView['format']>, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  standard: { label: 'Lezione completa', icon: BookOpen },
  pillola: { label: 'Pillola', icon: Zap },
  pillola_interattiva: { label: 'Pillola interattiva', icon: Sparkles },
  video_first: { label: 'Video-lezione', icon: Clapperboard },
};

function lessonState(l: LessonView): { label: string; tone: string; icon: React.ComponentType<{ className?: string }> } {
  if (l.blocks.length === 0) return { label: 'Da scrivere', tone: 'bg-muted text-muted-foreground', icon: CircleDashed };
  if (l.contentStale) return { label: 'Da rigenerare', tone: 'bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200', icon: RefreshCw };
  if (l.status === 'APPROVED') return { label: 'Approvata', tone: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-400/15 dark:text-emerald-200', icon: CheckCircle2 };
  return { label: 'Pronta', tone: 'bg-sky-100 text-sky-900 dark:bg-sky-400/15 dark:text-sky-200', icon: CheckCircle2 };
}

/** Elenco di moduli e lezioni con lo stato di ciascuna; «Modifica» porta alla lezione nella scheda Contenuti. */
export function LessonOverview({
  modules,
  onEdit,
  onStructure,
}: {
  modules: ModuleView[];
  onEdit: (lessonId: string) => void;
  onStructure: () => void;
}) {
  const has = modules.some((m) => m.lessons.length > 0);
  if (!has) {
    return (
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <Layers className="size-8 text-muted-foreground" aria-hidden />
          <p className="text-sm text-muted-foreground">Il corso è vuoto: crea moduli e lezioni.</p>
          <Button onClick={onStructure}>Crea la struttura</Button>
        </CardContent>
      </Card>
    );
  }
  return (
    <div className="space-y-4">
      {modules.map((m, mi) => (
        <section key={m.id} className="overflow-hidden rounded-xl border bg-card">
          <header className="flex items-center gap-3 border-b bg-muted/30 px-4 py-2.5">
            <span className="grid size-6 shrink-0 place-items-center rounded-md bg-primary/10 text-xs font-semibold text-primary">{mi + 1}</span>
            <h3 className="min-w-0 flex-1 text-sm font-semibold [overflow-wrap:anywhere]">{m.title}</h3>
            <span className="shrink-0 text-xs text-muted-foreground">
              {m.lessons.length} {m.lessons.length === 1 ? 'lezione' : 'lezioni'}
            </span>
          </header>
          <ul className="divide-y">
            {m.lessons.map((l) => {
              const f = FORMAT[l.format ?? 'standard'];
              const st = lessonState(l);
              return (
                <li key={l.id} className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-accent/30">
                  <f.icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium [overflow-wrap:anywhere]">{l.title}</p>
                    <p className="text-xs text-muted-foreground">{f.label}</p>
                  </div>
                  <span className={cn('hidden shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium sm:inline-flex', st.tone)}>
                    <st.icon className="size-3" aria-hidden /> {st.label}
                  </span>
                  <Button size="sm" variant="outline" onClick={() => onEdit(l.id)} aria-label={`Modifica la lezione ${l.title}`}>
                    <PencilLine className="size-4" /> Modifica
                  </Button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
