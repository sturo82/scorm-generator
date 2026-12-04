'use client';
import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * Dialog modale su Radix: focus trap, blocco dello scroll, chiusura con Esc e click fuori,
 * ripristino del focus all'elemento che l'ha aperto. Il corpo scorre se il contenuto è alto.
 */
const DIALOG_SIZE: Record<string, string> = {
  md: 'max-w-md',
  lg: 'max-w-2xl',
  xl: 'max-w-5xl',
  full: 'max-w-[min(96vw,1440px)]',
};

export function Dialog({
  open,
  onClose,
  title,
  children,
  size = 'md',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  /** Larghezza massima del dialog. 'md' default; 'xl' per gli editor con anteprima. */
  size?: 'md' | 'lg' | 'xl' | 'full';
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 animate-fade-in" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className={`fixed left-1/2 top-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-1.5rem)] -translate-x-1/2 -translate-y-1/2 flex-col ${DIALOG_SIZE[size]} rounded-xl border bg-card p-4 shadow-float sm:p-6 focus:outline-none`}
        >
          <div className="mb-4 flex shrink-0 items-center justify-between gap-2">
            <DialogPrimitive.Title className="text-lg font-semibold">{title}</DialogPrimitive.Title>
            <DialogPrimitive.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Chiudi">
                <X className="size-4" />
              </Button>
            </DialogPrimitive.Close>
          </div>
          <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">{children}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
