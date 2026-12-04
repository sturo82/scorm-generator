'use client';
import * as React from 'react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

export interface ConfirmOptions {
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Azione che cancella o sostituisce qualcosa: pulsante rosso. Default true. */
  destructive?: boolean;
}
type Ask = (options: ConfirmOptions) => Promise<boolean>;
const ConfirmContext = React.createContext<Ask | null>(null);

/**
 * Conferma con la finestra dell'app al posto di quella del browser: `const ok = await confirm({...})`.
 * Va montato una sola volta, nel layout radice.
 */
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<{ options: ConfirmOptions; resolve: (v: boolean) => void } | null>(null);
  const ask = React.useCallback<Ask>((options) => new Promise<boolean>((resolve) => setState({ options, resolve })), []);
  const close = (v: boolean) => {
    state?.resolve(v);
    setState(null);
  };
  const o = state?.options;
  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      <Dialog open={Boolean(state)} onClose={() => close(false)} title={o?.title ?? ''}>
        <div className="text-sm text-muted-foreground">{o?.message}</div>
        <div className="dialog-footer flex justify-end gap-2">
          <Button variant="ghost" onClick={() => close(false)}>
            {o?.cancelLabel ?? 'Annulla'}
          </Button>
          <Button variant={o?.destructive === false ? 'default' : 'destructive'} onClick={() => close(true)} autoFocus data-testid="confirm-delete">
            {o?.confirmLabel ?? 'Elimina'}
          </Button>
        </div>
      </Dialog>
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): Ask {
  const ctx = React.useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm va usato dentro ConfirmProvider');
  return ctx;
}
