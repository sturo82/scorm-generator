'use client';
import { HelpLink } from '@/components/help/help-link';
import * as React from 'react';
import { PageHeader } from '@/components/app/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { LibraryVideoStudio } from '@/components/courses/library-video-studio';

/** Studio di un video avatar della libreria: /videos/studio?import=<id> (export statico: id dalla query). */
export default function VideoStudioPage() {
  const [importId, setImportId] = React.useState<string | null>(null);
  React.useEffect(() => {
    setImportId(new URLSearchParams(window.location.search).get('import') ?? '');
  }, []);
  return (
    <>
      <PageHeader
        title="Studio video"
        description="Rivedi il video, correggi i copioni, cambia la regia e scaricalo."
        actions={<HelpLink guide="studio-copioni">Come funziona?</HelpLink>}
      />
      {importId === null ? (
        <Skeleton className="h-96 w-full" />
      ) : importId ? (
        <LibraryVideoStudio importId={importId} />
      ) : (
        <p className="text-sm text-muted-foreground">Nessun video selezionato.</p>
      )}
    </>
  );
}
