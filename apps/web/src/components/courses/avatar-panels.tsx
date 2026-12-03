'use client';
import * as React from 'react';
import { CheckCircle2, CircleDashed, Clapperboard, FileText, Film, Loader2, Subtitles, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ChapterTimeline } from '@/components/courses/chapter-timeline';
import { StudioScripts } from '@/components/courses/slide-studio';
import { SlidePipeline } from '@/components/courses/slide-video-dialog';
import { VideoDirector } from '@/components/courses/video-director';
import { AwaitingYou, SubSections, type ResourceTabId, type SubSection } from '@/components/resource/resource-ui';
import { useSlideChanges, useSlideClips, useSlideImport, useSlideLesson, useSlideScripts } from '@/lib/api/hooks';

/**
 * Pannelli di un video con avatar, identici che il video sia in un corso o nella libreria. Sono i
 * contenuti delle schede standard: «Contenuti» (copioni, clip e linea del tempo), «Aspetto» (regia,
 * copertina, schermata finale, sottotitoli e brand) e «Panoramica» (a che punto è il lavoro).
 */
interface AvatarSectionArgs {
  courseId: string;
  importId: string;
  library?: boolean;
  /** Clip da rifare (pallino sul nome della parte «Copioni»). */
  staleClips?: number;
}

/** Le parti di «Contenuti» per un video con avatar: linea del tempo, copioni, clip. */
export function avatarContentSections({ courseId, importId, library = false, staleClips }: AvatarSectionArgs): SubSection[] {
  return [
    {
      id: 'timeline',
      label: 'Linea del tempo',
      hint: 'I capitoli del video: scegli il tratto di ognuno, dividili, duplicali, riordinali o eliminali.',
      icon: Film,
      render: () => <ChapterTimeline courseId={courseId} importId={importId} />,
    },
    {
      id: 'scripts',
      label: 'Copioni',
      hint: 'Il testo che l’avatar pronuncia in ogni capitolo. Modificalo e salva: le clip da rifare si sommano nella barra «Modifiche da applicare».',
      icon: FileText,
      badge: staleClips || undefined,
      render: () => <ScriptsPane courseId={courseId} importId={importId} />,
    },
    {
      id: 'clips',
      label: 'Clip e avatar',
      hint: 'Le clip con l’avatar: generale, cambia avatar o voce e correggi la pronuncia di nomi e sigle.',
      icon: UserRound,
      render: () => <SlidePipeline courseId={courseId} importId={importId} show={['header', 'clips']} library={library} />,
    },
  ];
}

/** Le parti di «Aspetto» per un video con avatar: regia e copertina/finale. */
export function avatarLookSections({ courseId, importId, library = false }: AvatarSectionArgs): SubSection[] {
  return [
    {
      id: 'director',
      label: 'Regia del video',
      hint: 'Disposizione di slide e avatar, inquadratura e resa dell’immagine. Si rimonta senza rifare le clip.',
      icon: Clapperboard,
      render: () => <VideoDirector courseId={courseId} importId={importId} library={library} />,
    },
    {
      id: 'cards',
      label: 'Copertina e finale',
      hint: 'Copertina iniziale, schermata finale, sottotitoli e brand del video.',
      icon: Subtitles,
      render: () => <SlidePipeline courseId={courseId} importId={importId} show={['lesson']} library={library} />,
    },
  ];
}

function ScriptsPane({ courseId, importId }: { courseId: string; importId: string }) {
  const changes = useSlideChanges(courseId, importId);
  return <StudioScripts courseId={courseId} importId={importId} changes={changes.data} />;
}

/** «Contenuti» di un video della libreria (stessi pannelli di un video in un corso). */
export function AvatarContentPanel({ courseId, importId, library = false, initial = 'timeline' }: { courseId: string; importId: string; library?: boolean; initial?: string }) {
  const [sub, setSub] = React.useState(initial);
  const changes = useSlideChanges(courseId, importId);
  return <SubSections label="Parti dei contenuti" sections={avatarContentSections({ courseId, importId, library, staleClips: changes.data?.clips.slides })} value={sub} onChange={setSub} />;
}

/** «Aspetto» di un video della libreria. */
export function AvatarLookPanel({ courseId, importId, library = false }: { courseId: string; importId: string; library?: boolean }) {
  const [sub, setSub] = React.useState('director');
  return <SubSections label="Parti dell’aspetto" sections={avatarLookSections({ courseId, importId, library })} value={sub} onChange={setSub} />;
}

/** A che punto è il video: copioni, clip e montaggio, con un tasto per andare dove serve. */
export function AvatarOverview({
  courseId,
  importId,
  onGo,
}: {
  courseId: string;
  importId: string;
  onGo: (tab: ResourceTabId, section?: string) => void;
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
  const rows: Array<{ label: string; state: 'done' | 'todo' | 'busy'; text: string; go: ResourceTabId; section?: string; cta: string }> = [
    {
      label: 'Copioni',
      state: sdoc ? (sdoc.status === 'approved' ? 'done' : 'todo') : 'todo',
      text: sdoc ? `${active} ${active === 1 ? 'copione' : 'copioni'} · ${sdoc.status === 'approved' ? 'approvati' : 'da approvare'}` : 'Non ancora scritti',
      go: 'content',
      section: 'scripts',
      cta: 'Rivedi i copioni',
    },
    {
      label: 'Clip con l’avatar',
      state: cdoc && clipsTotal > 0 && clipsDone === clipsTotal ? 'done' : cdoc?.status === 'running' ? 'busy' : 'todo',
      text: cdoc ? `${clipsDone}/${clipsTotal} pronte${(changes.data?.clips.slides ?? 0) > 0 ? ` · ${changes.data!.clips.slides} da rifare` : ''}` : 'Non ancora generate',
      go: 'content',
      section: 'clips',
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
  const waiting = sdoc && sdoc.status !== 'approved' ? 'scripts' : sdoc && !cdoc ? 'clips' : null;
  return (
    <div className="space-y-4">
      {waiting === 'scripts' && (
        <AwaitingYou
          title="I copioni aspettano la tua approvazione"
          action={
            <Button size="lg" onClick={() => onGo('content', 'scripts')}>
              Rivedi e approva i copioni
            </Button>
          }
        >
          Finché non li approvi non parte nessuna clip e non si usano crediti.
        </AwaitingYou>
      )}
      {waiting === 'clips' && (
        <AwaitingYou
          title="Copioni approvati: manca l’avvio delle clip"
          action={
            <Button size="lg" onClick={() => onGo('content', 'clips')}>
              Scegli l’avatar e genera le clip
            </Button>
          }
        >
          Le clip partono solo quando le avvii tu.
        </AwaitingYou>
      )}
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
                <Button size="sm" variant="outline" onClick={() => onGo(r.go, r.section)}>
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
