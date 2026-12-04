'use client';
import * as React from 'react';
import { Check, Lightbulb, Loader2, Plus, X } from 'lucide-react';
import type { PodcastView, SavedPodcastIdea } from '@scorm/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { usePodcastActions, usePodcastIdeas } from '@/lib/api/hooks';
import { useConfirm } from '@/components/ui/use-confirm';
import { errText } from './podcast-labels';

/**
 * Idee per le prossime puntate: l'AI propone, l'utente sceglie quali trasformare in puntata. Le idee restano salvate
 * nella serie (sono state pagate) finché l'utente non le cancella.
 */
export function IdeasCard({ podcast, disabled, onUse }: { podcast: PodcastView; disabled: boolean; onUse: (idea: SavedPodcastIdea) => void }) {
  const toast = useToast();
  const act = usePodcastActions(podcast.id);
  const [focus, setFocus] = React.useState('');
  const confirm = useConfirm();
  const list = usePodcastIdeas(podcast.id);
  const ideas = list.data ?? [];
  const pending = ideas.filter((i) => !i.usedEpisodeId);
  const used = ideas.filter((i) => i.usedEpisodeId);
  const [open, setOpen] = React.useState(false);
  const [showUsed, setShowUsed] = React.useState(false);

  async function suggest() {
    try {
      await act.ideas.mutateAsync({ count: 5, focus: focus.trim() || undefined });
      toast.show('Idee salvate nella serie', 'success');
    } catch (e) {
      toast.show(errText(e), 'error');
    }
  }

  if (!open) {
    return (
      <Button variant="outline" onClick={() => setOpen(true)} disabled={disabled}>
        <Lightbulb /> Idee per le prossime puntate{pending.length > 0 ? ` (${pending.length} salvate)` : ''}
      </Button>
    );
  }

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-1.5 font-semibold">
              <Lightbulb className="size-4 text-primary" /> Idee per le prossime puntate
            </h2>
            <p className="text-xs text-muted-foreground">L&apos;AI propone cinque argomenti diversi dalle puntate e dalle idee che hai già. Restano salvate qui finché non le cancelli tu; «Usa» prepara la puntata. Costa quanto un testo breve.</p>
          </div>
          <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
            Chiudi
          </Button>
        </div>
        <div className="flex gap-2">
          <Input aria-label="Argomento su cui orientare le idee" value={focus} maxLength={500} onChange={(e) => setFocus(e.target.value)} placeholder="Su cosa vuoi puntare? (facoltativo)" />
          <Button onClick={() => void suggest()} disabled={act.ideas.isPending}>
            {act.ideas.isPending ? <Loader2 className="animate-spin" /> : null} {pending.length > 0 ? 'Altre idee' : 'Proponi idee'}
          </Button>
        </div>
        {pending.length > 0 ? (
          <ul className="space-y-2">
            {pending.map((i) => (
              <li key={i.id} className="flex items-start justify-between gap-3 rounded-lg border p-3">
                <div className="min-w-0">
                  <p className="font-medium">{i.title}</p>
                  <p className="text-sm text-muted-foreground">{i.summary}</p>
                </div>
                <div className="flex shrink-0 flex-col gap-1">
                  <Button size="sm" variant="outline" onClick={() => onUse(i)}>
                    <Plus /> Usa
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Elimina l'idea «${i.title}»`}
                    onClick={async () => {
                      if (await confirm({ title: 'Elimina l’idea', message: `«${i.title}» sarà tolta dalle idee salvate.`, confirmLabel: 'Elimina' })) act.deleteIdea.mutate(i.id);
                    }}
                  >
                    <X /> Elimina
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          !list.isLoading && <p className="text-sm text-muted-foreground">Nessuna idea da usare: premi «Proponi idee».</p>
        )}
        {used.length > 0 && (
          <div>
            <button type="button" className="text-xs font-medium text-muted-foreground hover:text-foreground" onClick={() => setShowUsed((v) => !v)} aria-expanded={showUsed}>
              {showUsed ? 'Nascondi' : 'Mostra'} le idee già usate ({used.length})
            </button>
            {showUsed && (
              <ul className="mt-2 space-y-1">
                {used.map((i) => (
                  <li key={i.id} className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Check className="size-3.5 text-emerald-600" aria-hidden />
                    <span className="truncate">{i.title}</span>
                    <button type="button" className="ml-auto shrink-0 hover:text-destructive" aria-label={`Elimina l'idea «${i.title}»`} onClick={() => act.deleteIdea.mutate(i.id)}>
                      <X className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
