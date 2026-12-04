'use client';
import * as React from 'react';
import type { FolderView } from '@scorm/contracts';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Label } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { flatOptions } from '@/components/courses/folder-dialog';

/**
 * «Sposta in cartella»: si sceglie la destinazione e poi si conferma con «Sposta». Cambiare
 * l'opzione con le frecce della tastiera non sposta nulla finché non si preme il pulsante.
 */
export function MoveFolderDialog({
  open,
  noun,
  title,
  currentFolderId,
  folders,
  onClose,
  onMove,
}: {
  open: boolean;
  /** «corso» o «podcast»: compare nel titolo. */
  noun: string;
  /** Nome di ciò che si sposta. */
  title: string;
  currentFolderId: string | null;
  folders: FolderView[];
  onClose: () => void;
  onMove: (folderId: string | null) => void | Promise<void>;
}) {
  const [value, setValue] = React.useState(currentFolderId ?? '');
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    if (open) setValue(currentFolderId ?? '');
  }, [open, currentFolderId]);
  const unchanged = value === (currentFolderId ?? '');
  return (
    <Dialog open={open} onClose={onClose} title={`Sposta ${noun} in una cartella`}>
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">Scegli la cartella di destinazione per «{title}».</p>
        <div className="space-y-1">
          <Label htmlFor="move-folder-select">Cartella</Label>
          <Select id="move-folder-select" value={value} onChange={(e) => setValue(e.target.value)}>
            <option value="">— Nessuna cartella (livello principale) —</option>
            {flatOptions(folders).map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </Select>
        </div>
        <div className="dialog-footer flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Annulla
          </Button>
          <Button
            disabled={unchanged || busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onMove(value || null);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? 'Sposto…' : 'Sposta'}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
