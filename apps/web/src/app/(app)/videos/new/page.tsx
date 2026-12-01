'use client';
import { HelpLink } from '@/components/help/help-link';
import * as React from 'react';
import { PageHeader } from '@/components/app/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { NewFromVideos } from '@/components/courses/new-from-videos';

const LANGUAGES = [
  { id: 'it', label: 'Italiano' },
  { id: 'en', label: 'English' },
  { id: 'fr', label: 'Français' },
  { id: 'de', label: 'Deutsch' },
  { id: 'es', label: 'Español' },
];

/** Nuovo video avatar a partire dai tuoi video: capitoli, copioni, avatar e generazione automatica. */
export default function NewAvatarVideoPage() {
  const [title, setTitle] = React.useState('');
  const [language, setLanguage] = React.useState('it');
  return (
    <>
      <PageHeader
        title="Nuovo video avatar da video"
        description="Carica i tuoi video (anche senza audio): l’avatar li racconta, con la knowledge che scegli per ogni capitolo."
        actions={<HelpLink guide="video-video">Guida passo per passo</HelpLink>}
      />
      <Card>
        <CardContent className="space-y-5 p-5">
          <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
            <div className="space-y-1.5">
              <Label htmlFor="vt">Titolo del video</Label>
              <Input id="vt" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Es. Come si usa il macchinario" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="vl">Lingua del parlato</Label>
              <select
                id="vl"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <NewFromVideos library courseId="library" title={title} language={language} />
        </CardContent>
      </Card>
    </>
  );
}
