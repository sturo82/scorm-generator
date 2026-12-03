'use client';
import * as React from 'react';
import { ImageIcon, Video } from 'lucide-react';
import { PageHeader } from '@/components/app/page-header';
import { cn } from '@/lib/cn';
import { VideosLibrary } from '@/components/media/videos-library';
import { ImagesLibrary } from '@/components/media/images-library';

type MediaTab = 'video' | 'immagini';

/**
 * Pagina «Media»: video e immagini del team nello stesso posto. La scheda attiva sta
 * nell'indirizzo (?tab=immagini), così il link porta direttamente alla scheda giusta.
 */
export function MediaPage() {
  const [tab, setTab] = React.useState<MediaTab>('video');
  React.useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tab');
    if (t === 'immagini' || t === 'video') setTab(t);
  }, []);
  function choose(t: MediaTab) {
    setTab(t);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', t);
    window.history.replaceState(null, '', url.toString());
  }
  const tabs: Array<{ id: MediaTab; label: string; icon: typeof Video }> = [
    { id: 'video', label: 'Video', icon: Video },
    { id: 'immagini', label: 'Immagini', icon: ImageIcon },
  ];
  return (
    <>
      <PageHeader
        title="Media"
        description="Video e immagini del tuo team: caricati da te, generati con l’AI o con un avatar, presi da YouTube o dalle foto stock. Vedi dove sono usati e riusali nei corsi."
      />
      <div role="tablist" aria-label="Tipo di media" className="mb-5 inline-flex gap-1 rounded-lg border bg-muted/30 p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => choose(t.id)}
            className={cn(
              'inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              tab === t.id ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <t.icon className="size-4" aria-hidden /> {t.label}
          </button>
        ))}
      </div>
      {tab === 'video' ? <VideosLibrary /> : <ImagesLibrary />}
    </>
  );
}
