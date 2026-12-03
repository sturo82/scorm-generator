import { Check, Loader2 } from 'lucide-react';
import { cn } from '@/lib/cn';

/** Indicatore di stato del salvataggio: «Modifiche non salvate», «Salvataggio…» o «Tutto salvato». */
export function SaveState({ dirty, saving, className }: { dirty: boolean; saving?: boolean; className?: string }) {
  return (
    <span role="status" aria-live="polite" className={cn('inline-flex items-center gap-1.5 text-xs font-medium', className)}>
      {saving ? (
        <>
          <Loader2 className="size-3.5 animate-spin" aria-hidden /> <span className="text-muted-foreground">Salvataggio…</span>
        </>
      ) : dirty ? (
        <>
          <span className="size-2 rounded-full bg-amber-500" aria-hidden /> <span className="text-amber-800 dark:text-amber-300">Modifiche non salvate</span>
        </>
      ) : (
        <>
          <Check className="size-3.5 text-emerald-600" aria-hidden /> <span className="text-muted-foreground">Tutto salvato</span>
        </>
      )}
    </span>
  );
}
