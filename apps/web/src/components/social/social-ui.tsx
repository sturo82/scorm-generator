'use client';
import * as React from 'react';
import { Check } from 'lucide-react';
import { SOCIAL_CHANNELS, type SocialChannel } from '@scorm/contracts';
import { cn } from '@/lib/cn';

/** Sigla e colore di ogni piattaforma, per le etichette piccole. */
export const CHANNEL_CHIP: Record<SocialChannel, { short: string; className: string }> = {
  linkedin: { short: 'in', className: 'bg-[#0a66c2] text-white' },
  instagram: { short: 'IG', className: 'bg-gradient-to-br from-[#f58529] via-[#dd2a7b] to-[#8134af] text-white' },
  tiktok: { short: 'TT', className: 'bg-black text-white' },
  youtube_shorts: { short: 'YT', className: 'bg-[#ff0000] text-white' },
  facebook: { short: 'f', className: 'bg-[#1877f2] text-white' },
  x: { short: 'X', className: 'bg-neutral-900 text-white' },
};

export function ChannelChip({ channel, className }: { channel: SocialChannel; className?: string }) {
  return (
    <span title={SOCIAL_CHANNELS[channel].label} className={cn('grid h-5 min-w-5 place-items-center rounded px-1 text-[10px] font-bold leading-none', CHANNEL_CHIP[channel].className, className)}>
      {CHANNEL_CHIP[channel].short}
    </span>
  );
}

/** Etichetta completa: sigla colorata + nome della piattaforma. */
export function ChannelLabel({ channel, extra }: { channel: SocialChannel; extra?: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium">
      <ChannelChip channel={channel} />
      {SOCIAL_CHANNELS[channel].label}
      {extra}
    </span>
  );
}

export interface FlowStep<T extends string> {
  id: T;
  title: string;
  /** Cosa si fa in questo passo (una riga). */
  hint: string;
  done: boolean;
}

/** I passi dell'uscita, con lo stato: si capisce dove si è e cosa manca. */
export function FlowSteps<T extends string>({ steps, current, onGo }: { steps: Array<FlowStep<T>>; current: T; onGo: (id: T) => void }) {
  return (
    <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4" aria-label="Passi dell'uscita">
      {steps.map((s, i) => {
        const active = s.id === current;
        return (
          <li key={s.id}>
            <button
              type="button"
              onClick={() => onGo(s.id)}
              aria-current={active ? 'step' : undefined}
              className={cn(
                'flex h-full w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                active ? 'border-primary bg-primary/5 shadow-sm' : 'bg-card hover:border-primary/40',
              )}
            >
              <span
                className={cn(
                  'grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold',
                  s.done ? 'bg-emerald-600 text-white' : active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
                )}
              >
                {s.done ? <Check className="size-4" /> : i + 1}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{s.title}</span>
                <span className="block text-xs text-muted-foreground">{s.hint}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** Riquadro di spiegazione in testa a ogni scheda: cosa si fa qui e cosa si ottiene. */
export function StepIntro({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
      <div className="min-w-0 max-w-3xl space-y-1">
        <p className="text-sm font-semibold">{title}</p>
        <div className="text-sm text-muted-foreground">{children}</div>
      </div>
      {action}
    </div>
  );
}
