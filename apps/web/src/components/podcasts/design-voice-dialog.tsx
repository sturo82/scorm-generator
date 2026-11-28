'use client';
import { Dialog } from '@/components/ui/dialog';
import { VoiceStudio } from './voice-studio';

/**
 * Studio voci in una finestra, dal partecipante di un podcast: crea una voce (da descrizione o
 * clonando una registrazione), la fa ascoltare e, se va bene, la assegna al partecipante.
 */
export function DesignVoiceDialog({
  open,
  language,
  onClose,
  onCreated,
}: {
  open: boolean;
  language: string;
  onClose: () => void;
  /** Chiamata quando la voce è tenuta, con la sua chiave (`heygen:<id>`). */
  onCreated: (voiceKey: string) => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} title="Studio voci" size="lg">
      {open && (
        <div className="max-h-[75vh] overflow-y-auto pr-1">
          <VoiceStudio
            initialLanguage={language}
            lockLanguage
            onUse={(key) => {
              onCreated(key);
              onClose();
            }}
          />
        </div>
      )}
    </Dialog>
  );
}
