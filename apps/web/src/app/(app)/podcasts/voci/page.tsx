'use client';
import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { PageHeader } from '@/components/app/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { VoiceStudio } from '@/components/podcasts/voice-studio';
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
          ) : (
            <p className="text-sm text-muted-foreground">Lo studio voci è disponibile solo per gli utenti Knowkube.</p>
          )}
        </CardContent>
      </Card>
    </>
  );
}
