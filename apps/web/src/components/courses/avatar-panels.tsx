'use client';
import * as React from 'react';
import { CheckCircle2, CircleDashed, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ChapterTimeline } from '@/components/courses/chapter-timeline';
import { StudioScripts } from '@/components/courses/slide-studio';
import { SlidePipeline } from '@/components/courses/slide-video-dialog';
import { VideoDirector } from '@/components/courses/video-director';
import type { ResourceTabId } from '@/components/resource/resource-ui';
import { useSlideChanges, useSlideClips, useSlideImport, useSlideLesson, useSlideScripts } from '@/lib/api/hooks';

/**
 * Pannelli di un video con avatar, identici che il video sia in un corso o nella libreria. Sono i
 * contenuti delle schede standard: «Contenuti» (copioni, clip e linea del tempo), «Aspetto» (regia,
 * copertina, schermata finale, sottotitoli e brand) e «Panoramica» (a che punto è il lavoro).
 */
export function AvatarContentPanel({ courseId, importId, library = false }: { courseId: string; importId: string; library?: boolean }) {
  const changes = useSlideChanges(courseId, importId);
  return (
    <div className="space-y-8">
      <ChapterTimeline courseId={courseId} importId={importId} />
      <StudioScripts courseId={courseId} importId={importId} changes={changes.data} />
      <SlidePipeline courseId={courseId} importId={importId} show={['header', 'clips']} library={library} />
    </div>
  );
}

export function AvatarLookPanel({ courseId, importId, library = false }: { courseId: string; importId: string; library?: boolean }) {
  return (
    <div className="space-y-4">
      <VideoDirector courseId={courseId} importId={importId} library={library} />
      <details className="group rounded-lg border bg-muted/20">
        <summary className="cursor-pointer list-none px-4 py-2.5 text-sm font-medium text-muted-foreground hover:text-foreground">
          Copertina, schermata finale, sottotitoli e brand
        </summary>
        <div className="border-t p-4">
          <SlidePipeline courseId={courseId} importId={importId} show={['lesson']} library={library} />
        </div>
      </details>
    </div>
  );
}

/** A che punto è il video: copioni, clip e montaggio, con un tasto per andare dove serve. */
export function AvatarOverview({
  courseId,
  importId,
  onGo,
}: {
  courseId: string;
  importId: string;
  onGo: (tab: ResourceTabId) => void;
}) {
  const imp = useSlideImport(courseId, importId);
  const scripts = useSlideScripts(courseId, importId);
  const clips = useSlideClips(courseId, importId);
  const lesson = useSlideLesson(courseId, importId);
  const changes = useSlideChanges(courseId, importId);
  const sdoc = scripts.data && 'slides' in scripts.data ? scripts.data : null;
  const cdoc = clips.data && 'clips' in clips.data ? clips.data : null;
  const ldoc = lesson.data && 'step' in lesson.data ? lesson.data : null;
  const chapters = imp.data?.slides.length ?? 0;
  const active = sdoc ? sdoc.slides.filter((s) => !s.skip).length : 0;
  const clipsDone = cdoc ? cdoc.progress.completed : 0;
  const clipsTotal = cdoc ? cdoc.progress.total : 0;
  const built = ldoc?.status === 'completed';
  const rows: Array<{ label: string; state: 'done' | 'todo' | 'busy'; text: string; go: ResourceTabId; cta: string }> = [
    {
      label: 'Copioni',
      state: sdoc ? (sdoc.status === 'approved' ? 'done' : 'todo') : 'todo',
      text: sdoc ? `${active} ${active === 1 ? 'copione' : 'copioni'} · ${sdoc.status === 'approved' ? 'approvati' : 'da approvare'}` : 'Non ancora scritti',
      go: 'content',
      cta: 'Rivedi i copioni',
    },
    {
      label: 'Clip con l’avatar',
      state: cdoc && clipsTotal > 0 && clipsDone === clipsTotal ? 'done' : cdoc?.status === 'running' ? 'busy' : 'todo',
      text: cdoc ? `${clipsDone}/${clipsTotal} pronte${(changes.data?.clips.slides ?? 0) > 0 ? ` · ${changes.data!.clips.slides} da rifare` : ''}` : 'Non ancora generate',
      go: 'content',
      cta: 'Vai alle clip',
    },
    {
      label: 'Video montato',
      state: built ? 'done' : ldoc?.status === 'running' ? 'busy' : 'todo',
      text: built ? 'Pronto' : ldoc?.status === 'running' ? 'Montaggio in corso' : 'Non ancora montato',
      go: 'preview',
      cta: 'Guarda l’anteprima',
    },
  ];
  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-1 p-2">
          <p className="px-3 pb-1 pt-2 text-sm text-muted-foreground">
            {chapters} {imp.data?.kind === 'videos' ? (chapters === 1 ? 'capitolo' : 'capitoli') : chapters === 1 ? 'slide' : 'slide'}
          </p>
          <ul className="divide-y">
            {rows.map((r) => (
              <li key={r.label} className="flex flex-wrap items-center gap-3 px-3 py-3">
                {r.state === 'done' ? (
                  <CheckCircle2 className="size-5 shrink-0 text-emerald-600" aria-hidden />
                ) : r.state === 'busy' ? (
                  <Loader2 className="size-5 shrink-0 animate-spin text-primary" aria-hidden />
                ) : (
                  <CircleDashed className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{r.label}</p>
                  <p className="text-xs text-muted-foreground">{r.text}</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => onGo(r.go)}>
                  {r.cta}
                </Button>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
