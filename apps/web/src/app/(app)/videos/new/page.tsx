'use client';
import * as React from 'react';
import { Clapperboard, GraduationCap, Library, Loader2 } from 'lucide-react';
import { PageHeader } from '@/components/app/page-header';
import { HelpLink } from '@/components/help/help-link';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { NewAvatarLesson } from '@/components/courses/new-avatar-lesson';
import { CreateStepper } from '@/components/resource/create-shell';
import { useCreateCourse, useDeleteCourse } from '@/lib/api/hooks';
import { getApiClient } from '@/lib/api/client';
import { clearVideoDraft, getVideoDraft, type VideoDraft } from '@/lib/video-draft';
import type { SlideImportView } from '@/lib/api/types';
import { cn } from '@/lib/cn';

const LANGUAGES = [
  { id: 'it', label: 'Italiano' },
  { id: 'en', label: 'English' },
  { id: 'fr', label: 'Français' },
  { id: 'de', label: 'Deutsch' },
  { id: 'es', label: 'Español' },
];
const STEPS = ['Dove', 'Dettagli', 'Materiale e avatar'];
type Where = 'library' | 'course';

/**
 * Unico percorso per creare un video con avatar, da un PDF di slide o da uno o più video. Si sceglie
 * dove vive: nella libreria video (da scaricare) oppure in un nuovo corso (con riepilogo, quiz ed
 * esportazione SCORM). Per usarlo in un corso già esistente basta crearlo qui e collegarlo alla
 * lezione con «Dalla libreria».
 */
export default function NewAvatarVideoPage() {
  const toast = useToast();
  const createCourse = useCreateCourse();
  const deleteCourse = useDeleteCourse();
  // Bozza non avviata (materiale già caricato): si può riprendere o scartare.
  const [draft, setDraft] = React.useState<{ meta: VideoDraft; view: SlideImportView } | null>(null);
  const [resumeView, setResumeView] = React.useState<SlideImportView | undefined>(undefined);
  const [step, setStep] = React.useState(0);
  const [where, setWhere] = React.useState<Where>('library');
  const [title, setTitle] = React.useState('');
  const [language, setLanguage] = React.useState('it');
  const [courseId, setCourseId] = React.useState<string | null>(null);

  React.useEffect(() => {
    const dove = new URLSearchParams(window.location.search).get('dove');
    if (dove === 'corso') {
      setWhere('course');
      setStep(1);
    } else if (dove === 'libreria') {
      setWhere('library');
      setStep(1);
    }
  }, []);

  React.useEffect(() => {
    const meta = getVideoDraft();
    if (!meta) return;
    let cancelled = false;
    const api = getApiClient();
    // La bozza vale solo se il materiale esiste ancora e la generazione non è partita.
    Promise.all([api.getSlideImport(meta.courseId, meta.importId), api.getAutopilot(meta.where === 'library' ? `library:${meta.importId}` : meta.courseId).catch(() => null)])
      .then(([view, ap]) => {
        if (cancelled) return;
        if (ap) clearVideoDraft();
        else setDraft({ meta, view });
      })
      .catch(() => clearVideoDraft());
    return () => {
      cancelled = true;
    };
  }, []);

  function resumeDraft() {
    if (!draft) return;
    setWhere(draft.meta.where);
    setTitle(draft.meta.title);
    setLanguage(draft.meta.language);
    setCourseId(draft.meta.where === 'course' ? draft.meta.courseId : null);
    setResumeView(draft.view);
    setStep(2);
    setDraft(null);
  }
  async function discardDraft() {
    if (!draft) return;
    const { meta } = draft;
    clearVideoDraft();
    setDraft(null);
    // Per un corso nato solo per questo video e mai avviato, si toglie anche il corso vuoto.
    if (meta.where === 'course') await deleteCourse.mutateAsync(meta.courseId).catch(() => undefined);
    toast.show('Bozza scartata', 'success');
  }

  const titleOk = title.trim().length >= 2;

  async function goToMaterial() {
    if (where === 'course' && !courseId) {
      try {
        const course = await createCourse.mutateAsync({ title: title.trim(), language });
        setCourseId(course.id);
      } catch (err) {
        toast.show(err instanceof Error ? err.message.replace(/^API \d+:\s*/, '') || 'Creazione non riuscita' : 'Creazione non riuscita', 'error');
        return;
      }
    }
    setStep(2);
  }

  return (
    <>
      <PageHeader
        title="Nuovo video con avatar"
        description="Carica le tue slide o i tuoi video (anche senza audio): un avatar li racconta, con copioni che puoi rivedere."
        actions={<HelpLink guide="video-video">Guida passo per passo</HelpLink>}
      />
      <div className="mx-auto max-w-2xl">
        <CreateStepper steps={STEPS} step={step} />
        <Card>
          <CardContent className="flex flex-col gap-6 pt-6">
            {step === 0 && draft && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4" role="status">
                <div className="min-w-0 text-sm">
                  <p className="font-medium">Hai una bozza non avviata</p>
                  <p className="text-muted-foreground [overflow-wrap:anywhere]">
                    «{draft.meta.title || draft.view.filename}» · {draft.view.slides.length} {draft.meta.kind === 'videos' ? (draft.view.slides.length === 1 ? 'capitolo' : 'capitoli') : 'slide'} già caricati
                    {draft.meta.where === 'course' ? ' · in un nuovo corso' : ' · nella libreria'}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button type="button" variant="ghost" onClick={() => void discardDraft()}>
                    Scarta
                  </Button>
                  <Button type="button" onClick={resumeDraft}>
                    Riprendi
                  </Button>
                </div>
              </div>
            )}
            {step === 0 && (
              <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Dove vuoi il video?">
                {(
                  [
                    { id: 'library', icon: Library, title: 'Nella libreria video', desc: 'Un video da guardare e scaricare in MP4. Lo puoi anche collegare a una lezione di un corso.' },
                    { id: 'course', icon: GraduationCap, title: 'In un nuovo corso', desc: 'Una video-lezione con riepilogo e quiz, pronta da esportare in SCORM.' },
                  ] as const
                ).map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    role="radio"
                    aria-checked={where === o.id}
                    onClick={() => setWhere(o.id)}
                    className={cn(
                      'flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      where === o.id ? 'border-primary bg-primary/10' : 'border-input hover:bg-accent/60',
                    )}
                  >
                    <span className="grid size-10 place-items-center rounded-lg bg-accent text-accent-foreground">
                      <o.icon className="size-5" aria-hidden />
                    </span>
                    <span className="font-semibold">{o.title}</span>
                    <span className="text-sm text-muted-foreground">{o.desc}</span>
                  </button>
                ))}
              </div>
            )}

            {step === 1 && (
              <div className="flex flex-col gap-5">
                <div className="space-y-2">
                  <Label htmlFor="vt" className="text-base">
                    {where === 'course' ? 'Titolo del corso' : 'Titolo del video'}
                  </Label>
                  <Input
                    id="vt"
                    value={title}
                    maxLength={200}
                    autoFocus
                    className="h-12 text-base"
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={where === 'course' ? 'Es. Child Safeguarding Policy' : 'Es. Come si usa il macchinario'}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="vl">Lingua del parlato</Label>
                  <Select id="vl" value={language} onChange={(e) => setLanguage(e.target.value)}>
                    {LANGUAGES.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.label}
                      </option>
                    ))}
                  </Select>
                  <p className="text-xs text-muted-foreground">I copioni dell&apos;avatar sono scritti in questa lingua, anche se slide o video sono in un&apos;altra.</p>
                </div>
              </div>
            )}

            {step === 2 && (where === 'library' || courseId) && (
              <NewAvatarLesson
                key={resumeView?.importId ?? 'new'}
                resume={resumeView}
                library={where === 'library'}
                courseId={where === 'library' ? 'library' : courseId!}
                title={title}
                language={language}
              />
            )}

            <div className="flex items-center justify-between border-t pt-4">
              <Button type="button" variant="ghost" disabled={step === 0 || (step === 2 && Boolean(courseId))} onClick={() => setStep((s) => Math.max(0, s - 1))}>
                Indietro
              </Button>
              {step === 0 && (
                <Button type="button" onClick={() => setStep(1)}>
                  Continua
                </Button>
              )}
              {step === 1 && (
                <Button type="button" disabled={!titleOk || createCourse.isPending} onClick={() => void goToMaterial()}>
                  {createCourse.isPending ? <Loader2 className="size-4 animate-spin" /> : <Clapperboard className="size-4" />}
                  {createCourse.isPending ? 'Creazione…' : 'Continua'}
                </Button>
              )}
              {step === 2 && <span />}
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
