'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, Clapperboard, Download, Eye, FileText, Loader2, Palette, Workflow } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import { ChangesBar, StudioScripts } from '@/components/courses/slide-studio';
import { SlidePipeline } from '@/components/courses/slide-video-dialog';
import { VideoDirector } from '@/components/courses/video-director';
import { ChapterTimeline } from '@/components/courses/chapter-timeline';
import { AutopilotScreen } from '@/components/courses/autopilot-screen';
import { useAutopilot, useSlideChanges, useSlideImport, useSlideLesson, useVideos } from '@/lib/api/hooks';

const LIBRARY = 'library';

type Tab = 'preview' | 'scripts' | 'look' | 'download';
const TABS: Array<{ id: Tab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'preview', label: 'Anteprima', icon: Eye },
  { id: 'scripts', label: 'Copioni e clip', icon: FileText },
  { id: 'look', label: 'Regia', icon: Palette },
  { id: 'download', label: 'Scarica', icon: Download },
];

/**
 * Studio di un video avatar della libreria, a pagina intera. Finché il video non è montato mostra
 * il percorso guidato (copioni, clip, montaggio); dopo, le schede come nello Studio dei corsi:
 * anteprima del video, copioni con le clip, regia e download. Le modifiche si applicano insieme.
 */
export function LibraryVideoStudio({ importId }: { importId: string }) {
  const imp = useSlideImport(LIBRARY, importId);
  const lesson = useSlideLesson(LIBRARY, importId);
  const changes = useSlideChanges(LIBRARY, importId);
  const videos = useVideos();
  const autopilot = useAutopilot(`library:${importId}`);
  const [tab, setTab] = React.useState<Tab>('preview');
  const view = lesson.data && 'step' in lesson.data ? lesson.data : null;
  const built = Boolean(view && (view.status === 'completed' || view.remaster));
  const produced = (videos.data ?? []).filter((v) => v.slideImportId === importId);
  const isVideo = imp.data?.kind === 'videos';

  if (imp.isLoading || lesson.isLoading || autopilot.isLoading) return <Skeleton className="h-96 w-full" />;
  if (imp.isError || !imp.data) {
    return (
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
          <p className="text-sm text-muted-foreground">Questo video non esiste più o non è accessibile.</p>
          <Button asChild variant="outline">
            <Link href="/videos/">
              <ArrowLeft className="size-4" /> Torna ai video
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary via-emerald-300 to-sky-300" />
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 pt-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
              <Clapperboard className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{imp.data.filename}</p>
              <p className="text-xs text-muted-foreground">
                {imp.data.slides.length} {isVideo ? (imp.data.slides.length === 1 ? 'capitolo' : 'capitoli') : 'slide'}
                {view?.status === 'completed' ? ' · video pronto' : view?.status === 'running' ? ' · montaggio in corso' : built ? '' : ' · in preparazione'}
              </p>
            </div>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link href="/videos/">
              <ArrowLeft className="size-4" /> Tutti i video
            </Link>
          </Button>
        </CardContent>
      </Card>

      {autopilot.data ? (
        <AutopilotScreen courseId={`library:${importId}`} view={autopilot.data} />
      ) : !built ? (
        // Video non ancora montato: il percorso guidato, passo per passo.
        <Card>
          <CardContent className="space-y-2 p-5">
            <p className="flex items-center gap-2 text-sm font-medium">
              <Workflow className="size-4 text-primary" /> Completa i passi per creare il video
            </p>
            <SlidePipeline courseId={LIBRARY} importId={importId} show={['header', 'scripts', 'clips', 'lesson']} library />
          </CardContent>
        </Card>
      ) : (
        <>
          <ChangesBar courseId={LIBRARY} importId={importId} view={changes.data} loading={changes.isLoading} />
          <div role="tablist" aria-label="Sezioni dello Studio video" className="flex gap-1 overflow-x-auto rounded-lg border bg-muted/30 p-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  'flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition-colors',
                  tab === t.id ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <t.icon className="size-4" /> {t.label}
                {t.id === 'scripts' && (changes.data?.clips.slides ?? 0) > 0 && (
                  <span className="rounded-full bg-amber-500 px-1.5 text-[10px] font-semibold text-white">{changes.data!.clips.slides}</span>
                )}
              </button>
            ))}
          </div>
          <div role="tabpanel">
            {tab === 'preview' && <Produced items={produced} loading={videos.isLoading} running={view?.status === 'running'} />}
            {tab === 'scripts' && (
              <div className="space-y-8">
                <ChapterTimeline courseId={LIBRARY} importId={importId} />
                <StudioScripts courseId={LIBRARY} importId={importId} changes={changes.data} />
                <SlidePipeline courseId={LIBRARY} importId={importId} show={['header', 'clips']} library />
              </div>
            )}
            {tab === 'look' && (
              <div className="space-y-4">
                <VideoDirector courseId={LIBRARY} importId={importId} library />
                <details className="group rounded-lg border bg-muted/20">
                  <summary className="cursor-pointer list-none px-4 py-2.5 text-sm font-medium text-muted-foreground hover:text-foreground">
                    Copertina, schermata finale, sottotitoli e brand
                  </summary>
                  <div className="border-t p-4">
                    <SlidePipeline courseId={LIBRARY} importId={importId} show={['lesson']} library />
                  </div>
                </details>
              </div>
            )}
            {tab === 'download' && <Produced items={produced} loading={videos.isLoading} running={view?.status === 'running'} download />}
          </div>
        </>
      )}
    </div>
  );
}

function Produced({
  items,
  loading,
  running,
  download = false,
}: {
  items: Array<{ id: string; title: string; url: string | null; downloadUrl: string | null; thumbnailUrl: string | null; durationSec: number | null }>;
  loading: boolean;
  running: boolean;
  download?: boolean;
}) {
  if (loading) return <Skeleton className="aspect-video w-full" />;
  if (items.length === 0) {
    return <p className="rounded-lg border bg-muted/30 p-4 text-sm text-muted-foreground">Il video comparirà qui appena montato.</p>;
  }
  return (
    <div className="space-y-4">
      {running && (
        <p className="flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm">
          <Loader2 className="size-4 animate-spin text-primary" /> Sto rimontando il video: qui vedi ancora la versione precedente.
        </p>
      )}
      <div className={cn('grid gap-4', items.length > 1 && 'md:grid-cols-2')}>
        {items.map((v) => (
          <Card key={v.id} className="overflow-hidden">
            {v.url && !download ? (
              // eslint-disable-next-line jsx-a11y/media-has-caption -- la trascrizione è nella libreria
              <video src={v.url} poster={v.thumbnailUrl ?? undefined} controls className="aspect-video w-full bg-black" />
            ) : (
              v.thumbnailUrl && (
                // eslint-disable-next-line @next/next/no-img-element -- miniatura firmata
                <img src={v.thumbnailUrl} alt="" className="aspect-video w-full object-cover" />
              )
            )}
            <CardContent className="flex items-center justify-between gap-3 p-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{v.title}</p>
                {v.durationSec ? (
                  <p className="text-xs text-muted-foreground">
                    {Math.floor(v.durationSec / 60)}:{String(v.durationSec % 60).padStart(2, '0')}
                  </p>
                ) : null}
              </div>
              {v.downloadUrl && (
                <Button asChild size="sm" variant={download ? 'default' : 'outline'}>
                  <a href={v.downloadUrl}>
                    <Download className="size-4" /> Scarica MP4
                  </a>
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
