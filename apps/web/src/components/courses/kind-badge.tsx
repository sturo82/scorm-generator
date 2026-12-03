import type * as React from 'react';
import { BookOpen, Clapperboard, Layers, Sparkles, UserRound, Video, Zap } from 'lucide-react';
import type { CourseKind } from '@scorm/contracts';
import { cn } from '@/lib/cn';

interface KindInfo {
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
}

/** Come si riconosce un tipo di corso a colpo d'occhio: icona, nome e tinta. */
export const COURSE_KINDS: Record<CourseKind, KindInfo> = {
  avatar: { label: 'Video con avatar', hint: 'Video-lezione raccontata da un avatar (da slide o da video)', icon: UserRound, tone: 'bg-violet-100 text-violet-900 dark:bg-violet-400/15 dark:text-violet-200' },
  study: { label: 'Corso di studio', hint: 'Lezioni da leggere, con immagini e verifiche', icon: BookOpen, tone: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-400/15 dark:text-emerald-200' },
  video: { label: 'Lezioni con video', hint: 'Lezioni costruite attorno a un video', icon: Video, tone: 'bg-sky-100 text-sky-900 dark:bg-sky-400/15 dark:text-sky-200' },
  pillola: { label: 'Pillole', hint: 'Micro-lezioni da 2-4 minuti con mini-video', icon: Zap, tone: 'bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200' },
  interactive: { label: 'Pillole interattive', hint: 'Storie a bivi in cui si sceglie cosa fare', icon: Sparkles, tone: 'bg-rose-100 text-rose-900 dark:bg-rose-400/15 dark:text-rose-200' },
  mixed: { label: 'Formati misti', hint: 'Lezioni di formati diversi', icon: Layers, tone: 'bg-slate-100 text-slate-800 dark:bg-slate-400/15 dark:text-slate-200' },
};

export function CourseKindBadge({ kind = 'study', className, solid = false }: { kind?: CourseKind; className?: string; /** Su un'immagine: sfondo pieno e ombra, sempre leggibile. */ solid?: boolean }) {
  const k = COURSE_KINDS[kind];
  return (
    <span
      title={k.hint}
      className={cn(
        'inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium',
        solid ? 'bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 shadow-md ring-1 ring-black/15 dark:bg-slate-900 dark:text-slate-50 dark:ring-white/20' : k.tone,
        className,
      )}
    >
      <k.icon className={cn('size-3 shrink-0', solid && 'text-primary')} aria-hidden />
      <span className="truncate">{k.label}</span>
    </span>
  );
}

/** Tipo di un video della libreria: creato con avatar, caricato o collegato da una piattaforma. */
export function VideoKindBadge({ source, avatar, className }: { source: string; avatar: boolean; className?: string }) {
  const label = avatar ? 'Video avatar' : ({ upload: 'Caricato', youtube: 'YouTube', vimeo: 'Vimeo', twitch: 'Twitch' } as Record<string, string>)[source] ?? source;
  const Icon = avatar ? UserRound : source === 'upload' ? Video : Clapperboard;
  return (
    <span
      title={avatar ? 'Video creato con un avatar da slide o da video' : source === 'upload' ? 'Video caricato da te' : 'Video collegato da una piattaforma esterna'}
      className={cn(
        'inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold',
        avatar ? 'bg-violet-600 text-white' : 'bg-black/70 text-white',
        className,
      )}
    >
      <Icon className="size-3 shrink-0" aria-hidden />
      <span className="truncate">{label}</span>
    </span>
  );
}
