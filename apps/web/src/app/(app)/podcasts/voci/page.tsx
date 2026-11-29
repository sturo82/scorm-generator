'use client';
import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { PageHeader } from '@/components/app/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { VoiceLibrary, VoiceStudio } from '@/components/podcasts/voice-studio';
import { usePodcastVoiceCapabilities } from '@/lib/api/hooks';

/** Studio voci: crea voci da una descrizione guidata o clonando la propria, con ascolto di prova. */
export default function VoiceStudioPage() {
  const caps = usePodcastVoiceCapabilities();
  return (
    <>
      <PageHeader
        title="Studio voci"
        description="Crea una voce descrivendola (lingua, accento, età, timbro, carattere) oppure clona la tua da una registrazione. La ascolti prima di tenerla."
        actions={
          <Button variant="outline" asChild>
            <Link href="/podcasts">
              <ArrowLeft className="size-4" /> Podcast
            </Link>
          </Button>
        }
      />
      <Card>
        <CardContent className="p-5">
          {caps.isLoading ? (
            <Skeleton className="h-64 w-full" />
          ) : caps.data?.design ? (
            <VoiceStudio showLibrary />
          ) : caps.data?.library ? (
            <div className="space-y-4">
              <p className="rounded-md bg-muted/40 p-3 text-sm text-muted-foreground">
                Per ora la creazione di voci nuove è riservata allo staff Knowkube: i posti voce sono limitati. Qui puoi ascoltare e gestire le voci che hai già.
              </p>
              <VoiceLibrary language="it" />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Lo studio voci non è disponibile in questo momento.</p>
          )}
        </CardContent>
      </Card>
    </>
  );
}
