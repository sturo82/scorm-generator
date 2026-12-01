'use client';

import * as React from 'react';
import { PageHeader } from '@/components/app/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { EditorialStatusBadge } from '@/components/status-badge';
import { CourseWizard } from '@/components/courses/course-wizard';
import { GeneratingBadge } from '@/components/courses/generating-badge';
import { useDynamicRouteId } from '@/lib/use-dynamic-route-id';
import { useCourse, useActiveJobs, useAutopilot } from '@/lib/api/hooks';
import { AutopilotScreen } from '@/components/courses/autopilot-screen';
import { SlideStudio } from '@/components/courses/slide-studio';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import { CourseHome, type AdvancedTarget } from '@/components/courses/course-home';

/** Vista di dettaglio corso: shell client, dati risolti a runtime via API. */
export function CourseDetailClient() {
  // Export statico: la pagina è lo shell "placeholder" servito per ogni id dal
  // CDN. useParams() restituirebbe "placeholder" (il param di build), quindi
  // leggiamo l'id reale dall'URL del browser.
  const courseId = useDynamicRouteId('courses');
  const course = useCourse(courseId);
  const activeJobs = useActiveJobs(courseId);
  // Generazione automatica: finché non è chiusa, la sua schermata sostituisce i passi guidati.
  const autopilot = useAutopilot(courseId);
  const generating = (activeJobs.data?.length ?? 0) > 0;
  // Rientrando si parte sempre dalla vista semplice (panoramica o Studio video); l'editor completo
  // si apre su richiesta, anche direttamente su una lezione, e non resta «appiccicato» al corso.
  const [advanced, setAdvanced] = React.useState<AdvancedTarget | null>(null);
  React.useEffect(() => {
    setAdvanced(null);
    try {
      // Vecchia preferenza «Editor classico» salvata nel browser: non vale più.
      window.localStorage.removeItem(`course-classic:${courseId}`);
    } catch {
      /* storage non disponibile */
    }
  }, [courseId]);
  const openAdvanced = (target: AdvancedTarget = {}) => {
    setAdvanced(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Finché l'id non è risolto dall'URL (pre-idratazione) o il corso sta
  // caricando, mostriamo lo skeleton: così non lampeggia "Corso non trovato".
  if (!courseId || course.isLoading || autopilot.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-1/3" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (!course.data) return <p className="text-muted-foreground">Corso non trovato.</p>;
  const slidesImportId = course.data.slidesImportId;

  return (
    <>
      <PageHeader
        title={course.data.title}
        description={
          advanced
            ? 'Editor completo: struttura, contenuti, impostazioni e test.'
            : slidesImportId
              ? 'Rivedi il video, correggi i copioni e pubblica.'
              : 'Guarda il corso, modifica le lezioni e pubblica.'
        }
        actions={
          <div className="flex items-center gap-2">
            {generating && <GeneratingBadge />}
            <EditorialStatusBadge status={course.data.status} />
          </div>
        }
      />
      {autopilot.data ? (
        <AutopilotScreen courseId={courseId} view={autopilot.data} />
      ) : advanced ? (
        <>
          <div className="mb-4">
            <Button variant="ghost" size="sm" onClick={() => setAdvanced(null)}>
              <ArrowLeft className="size-4" /> {slidesImportId ? 'Torna allo Studio video' : 'Torna alla panoramica'}
            </Button>
          </div>
          <CourseWizard key={`${advanced.tab ?? ''}:${advanced.lessonId ?? ''}`} courseId={courseId} initialTab={advanced.tab} focusLessonId={advanced.lessonId} />
        </>
      ) : slidesImportId ? (
        <SlideStudio courseId={courseId} importId={slidesImportId} onOpenClassic={() => openAdvanced()} />
      ) : (
        <CourseHome courseId={courseId} onAdvanced={openAdvanced} />
      )}
    </>
  );
}
