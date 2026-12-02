import * as React from 'react';
import { cn } from '@/lib/cn';

/** Indicatore dei passi, uguale in ogni creazione (corso, video con avatar, podcast). */
export function CreateStepper({ steps, step }: { steps: string[]; step: number }) {
  return (
    <ol className="mb-6 flex items-center gap-2 text-sm" aria-label="Passi della creazione">
      {steps.map((label, i) => (
        <li key={label} className="flex flex-1 items-center gap-2" aria-current={i === step ? 'step' : undefined}>
          <span
            className={cn(
              'grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold',
              i <= step ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
            )}
          >
            {i + 1}
          </span>
          <span className={cn('hidden sm:inline', i === step ? 'font-medium' : 'text-muted-foreground')}>{label}</span>
          {i < steps.length - 1 && <span className="h-px flex-1 bg-border" />}
        </li>
      ))}
    </ol>
  );
}
