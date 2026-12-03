'use client';
import * as React from 'react';
import { useConfirm } from '@/components/ui/use-confirm';

/**
 * Modifiche non salvate: chi ha un modulo da salvare chiama `useUnsavedGuard(dirty)`. Finché è
 * sporco, chiudere o ricaricare la scheda chiede conferma e il cambio di scheda/parte dell'app
 * passa da `useGuardedChange`, che avvisa prima di buttare via il lavoro.
 */
const dirtyIds = new Set<symbol>();

export function useUnsavedGuard(dirty: boolean): void {
  const id = React.useRef(Symbol('unsaved'));
  React.useEffect(() => {
    const key = id.current;
    if (dirty) dirtyIds.add(key);
    else dirtyIds.delete(key);
    return () => {
      dirtyIds.delete(key);
    };
  }, [dirty]);
  React.useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);
}

/** Avvolge un cambio di scheda: se ci sono modifiche non salvate chiede prima conferma. */
export function useGuardedChange<T>(onChange: (v: T) => void): (v: T) => void {
  const confirm = useConfirm();
  return React.useCallback(
    (v: T) => {
      if (dirtyIds.size === 0) {
        onChange(v);
        return;
      }
      void confirm({
        title: 'Modifiche non salvate',
        message: 'Se cambi sezione ora le modifiche che non hai salvato andranno perse.',
        confirmLabel: 'Cambia senza salvare',
        cancelLabel: 'Resta qui',
      }).then((ok) => {
        if (!ok) return;
        dirtyIds.clear();
        onChange(v);
      });
    },
    [confirm, onChange],
  );
}
