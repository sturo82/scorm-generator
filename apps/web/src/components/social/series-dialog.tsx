'use client';
import * as React from 'react';
import { Check, Loader2, Pause, Play } from 'lucide-react';
import Link from 'next/link';
import { SOCIAL_CHANNELS, SocialChannel, type CreateSocialSeries, type SocialSeriesView } from '@scorm/contracts';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog } from '@/components/ui/dialog';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/cn';
import { PODCAST_LANGUAGES, errText } from '@/components/podcasts/podcast-labels';
import { useBrands, useCourses, useKnowledge, useSocialVoices } from '@/lib/api/hooks';

const CHANNELS = SocialChannel.options;

/** Crea o modifica un filone: il tema, a chi parla, su quali canali esce e da quale materiale parte. */
export function SeriesDialog({ open, onClose, series, onSave }: { open: boolean; onClose: () => void; series?: SocialSeriesView; onSave: (input: CreateSocialSeries) => Promise<unknown> }) {
  const toast = useToast();
  const courses = useCourses();
  const docs = useKnowledge();
  const [playing, setPlaying] = React.useState<string | null>(null);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const [form, setForm] = React.useState<CreateSocialSeries>(() => blank(series));
  const [saving, setSaving] = React.useState(false);
  React.useEffect(() => {
    if (open) setForm(blank(series));
  }, [open, series]);
  const set = <K extends keyof CreateSocialSeries>(k: K, v: CreateSocialSeries[K]) => setForm((f) => ({ ...f, [k]: v }));
  const toggle = <T extends string>(list: T[], v: T): T[] => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const voices = useSocialVoices(form.language);
  const voiceList = voices.data ?? [];
  const voiceValue = form.voice ? `${form.voice.provider}:${form.voice.id}` : '';
  function preview(url: string | null, key: string) {
    audioRef.current?.pause();
    if (!url || playing === key) {
      setPlaying(null);
      return;
    }
    const a = new Audio(url);
    audioRef.current = a;
    a.onended = () => setPlaying(null);
    void a.play().catch(() => setPlaying(null));
    setPlaying(key);
  }
  React.useEffect(() => () => audioRef.current?.pause(), []);
  const chosen = voiceList.find((v) => `${v.provider}:${v.id}` === voiceValue) ?? voiceList[0];
  const valid = form.title.trim().length > 0 && form.channels.length > 0;
  async function save() {
    setSaving(true);
    try {
      await onSave({ ...form, title: form.title.trim() });
      onClose();
    } catch (e) {
      toast.show(errText(e), 'error');
    } finally {
      setSaving(false);
    }
  }
  return (
    <Dialog open={open} onClose={onClose} title={series ? 'Modifica filone' : 'Nuovo filone'} size="lg">
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="sf-title">Nome del filone</Label>
          <Input id="sf-title" value={form.title} maxLength={140} onChange={(e) => set('title', e.target.value)} placeholder="es. Formazione che funziona" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sf-obj">Obiettivo</Label>
          <Textarea id="sf-obj" rows={2} value={form.objective} onChange={(e) => set('objective', e.target.value)} placeholder="Cosa vuoi ottenere da questi contenuti" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="sf-aud">A chi parli</Label>
            <Input id="sf-aud" value={form.audience} onChange={(e) => set('audience', e.target.value)} placeholder="es. Responsabili HR" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sf-tone">Tono</Label>
            <Input id="sf-tone" value={form.tone} onChange={(e) => set('tone', e.target.value)} placeholder="es. Diretto, concreto" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sf-lang">Lingua</Label>
            <Select id="sf-lang" value={form.language} onChange={(e) => set('language', e.target.value)}>
              {PODCAST_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>{l.label}</option>
              ))}
            </Select>
          </div>
        </div>
        <BrandSection form={form} set={set} />
        <div className="space-y-1.5">
          <Label htmlFor="sf-voice">Voce dei video</Label>
          <div className="flex gap-2">
            <div className="flex-1">
              <Select
                id="sf-voice"
                value={voiceValue}
                onChange={(e) => {
                  const v = voiceList.find((x) => `${x.provider}:${x.id}` === e.target.value);
                  set('voice', v ? { provider: v.provider, id: v.id, name: v.name } : null);
                }}
                disabled={voices.isLoading}
              >
                <option value="">{voices.isLoading ? 'Carico le voci…' : `Predefinita${voiceList[0] ? ` (${voiceList[0].name})` : ''}`}</option>
                {voiceList.map((v) => (
                  <option key={`${v.provider}:${v.id}`} value={`${v.provider}:${v.id}`}>
                    {v.name}
                    {v.gender === 'female' ? ' · donna' : v.gender === 'male' ? ' · uomo' : ''}
                    {v.mine ? ' · vostra' : ''}
                    {v.accent ? ' · con accento' : ''}
                  </option>
                ))}
              </Select>
            </div>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={playing ? 'Ferma l’ascolto' : 'Ascolta la voce'}
              disabled={!chosen?.previewUrl}
              onClick={() => chosen && preview(chosen.previewUrl, `${chosen.provider}:${chosen.id}`)}
            >
              {playing ? <Pause /> : <Play />}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">Cambiando voce, la voce dei video si rifà alla prossima generazione.</p>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Canali</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {CHANNELS.map((c) => (
              <Checkbox key={c} checked={form.channels.includes(c)} onChange={() => set('channels', toggle(form.channels, c))} label={`${SOCIAL_CHANNELS[c].label} · ${SOCIAL_CHANNELS[c].format}`} />
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Si crea un video per ogni formato diverso, non uno per canale: Instagram, TikTok, YouTube Shorts e Facebook condividono il 9:16.</p>
        </fieldset>
        <div className="space-y-1.5">
          <Label htmlFor="sf-course">Da quale corso partire (facoltativo)</Label>
          <Select id="sf-course" value={form.sourceCourseId ?? ''} onChange={(e) => set('sourceCourseId', e.target.value || null)}>
            <option value="">Nessun corso</option>
            {(courses.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>{c.title}</option>
            ))}
          </Select>
        </div>
        {(docs.data ?? []).length > 0 && (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Documenti di riferimento (facoltativo)</legend>
            <div className="max-h-32 space-y-1.5 overflow-y-auto rounded-md border p-2">
              {(docs.data ?? []).map((d) => (
                <Checkbox key={d.id} checked={form.knowledgeDocIds.includes(d.id)} onChange={() => set('knowledgeDocIds', toggle(form.knowledgeDocIds, d.id))} label={d.filename} />
              ))}
            </div>
          </fieldset>
        )}
        <div className="space-y-1">
          <Checkbox checked={form.madeWith} onChange={(v) => set('madeWith', v)} label="Firma «Creato con K.Coach» nei tormentoni" />
          <p className="text-xs text-muted-foreground">Una firma piccola nella chiusura del video e una riga in fondo ai testi dei post (solo se ci sta nei limiti della piattaforma). Vale per le uscite in formato Tormentone.</p>
        </div>
        <div className="dialog-footer flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Annulla</Button>
          <Button onClick={save} disabled={!valid || saving}>
            {saving && <Loader2 className="animate-spin" />} {series ? 'Salva' : 'Crea filone'}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

/** Brand dei video: colori, scheda iniziale e logo, con un'anteprima di come si apre il video. */
function BrandSection({ form, set }: { form: CreateSocialSeries; set: <K extends keyof CreateSocialSeries>(k: K, v: CreateSocialSeries[K]) => void }) {
  const brands = useBrands();
  const list = brands.data ?? [];
  const chosen = list.find((b) => b.id === form.brandId);
  const primary = chosen?.colors?.primary ?? '#0f766e';
  const accent = chosen?.colors?.secondary ?? '#facc15';
  return (
    <fieldset className="space-y-3 rounded-xl border bg-muted/20 p-4">
      <legend className="px-1 text-sm font-medium">Brand dei video</legend>
      <p className="text-xs text-muted-foreground">
        Il brand dà i colori ai video e alle copertine (frasi a schermo, parole evidenziate, chiusura). Puoi aprire il video con una scheda del brand e mostrare il logo in modo discreto. Senza brand si usano i colori di base e nessun logo.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <button type="button" aria-pressed={!form.brandId} onClick={() => set('brandId', null)} className={cn('flex items-center gap-3 rounded-lg border bg-background p-3 text-left text-sm font-medium transition', !form.brandId ? 'border-primary ring-1 ring-primary' : 'hover:bg-accent/30')}>
          <span className="size-6 shrink-0 rounded-full border bg-gradient-to-br from-teal-700 to-yellow-400" aria-hidden />
          Nessun brand
          {!form.brandId && <Check className="ml-auto size-3.5 text-primary" />}
        </button>
        {list.map((b) => {
          const on = form.brandId === b.id;
          return (
            <button key={b.id} type="button" aria-pressed={on} onClick={() => set('brandId', b.id)} className={cn('flex items-center gap-3 rounded-lg border bg-background p-3 text-left text-sm font-medium transition', on ? 'border-primary ring-1 ring-primary' : 'hover:bg-accent/30')}>
              <span className="flex shrink-0 -space-x-1.5" aria-hidden>
                <span className="size-6 rounded-full border-2 border-background" style={{ background: b.colors?.primary ?? '#888' }} />
                {b.colors?.secondary && <span className="size-6 rounded-full border-2 border-background" style={{ background: b.colors.secondary }} />}
              </span>
              <span className="min-w-0 flex-1 truncate">{b.name}</span>
              {on && <Check className="size-3.5 shrink-0 text-primary" />}
            </button>
          );
        })}
      </div>
      {list.length === 0 && !brands.isLoading && (
        <p className="text-xs text-muted-foreground">
          Non hai ancora un brand: <Link href="/brands/new" className="underline">creane uno</Link> (colori e logo) e poi sceglilo qui.
        </p>
      )}
      {chosen && (
        <div className="flex flex-wrap items-start gap-4">
          <div className="space-y-2">
            <Checkbox checked={form.brandIntro} onChange={(v) => set('brandIntro', v)} label="Apri il video con la scheda del brand" />
            <Checkbox checked={form.brandLogo} onChange={(v) => set('brandLogo', v)} label="Mostra il logo nel video" />
            <p className="max-w-sm text-xs text-muted-foreground">
              {form.brandIntro ? 'Il primo secondo è una scheda con il colore e il logo del brand (diventa anche l’anteprima del video su molte piattaforme); poi parte il gancio. ' : 'Il video parte subito dal gancio. '}
              {form.brandLogo ? 'Il logo resta piccolo in alto a sinistra, ricompare nella chiusura e sulla copertina.' : 'Nessun logo: nella scheda iniziale compare il nome del brand.'}{' '}
              {chosen.logoDisplayUrl ? '' : 'Questo brand non ha un logo caricato: aggiungilo nella sezione «Brand».'}
            </p>
          </div>
          <div className="flex gap-2" aria-label="Anteprima della scheda iniziale e del video">
            <div className="relative grid aspect-[9/16] w-[72px] place-items-center overflow-hidden rounded-md border text-center" style={{ background: form.brandIntro ? primary : '#0b0b0f' }}>
              {form.brandIntro ? (
                form.brandLogo && chosen.logoDisplayUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- URL firmato dinamico
                  <img src={chosen.logoDisplayUrl} alt="" className="max-h-8 max-w-[56px] rounded-sm bg-white/90 object-contain p-0.5" />
                ) : (
                  <span className="px-1 text-[8px] font-bold uppercase leading-tight tracking-wider text-white">{chosen.name}</span>
                )
              ) : (
                <span className="px-1 text-[8px] font-extrabold uppercase leading-tight text-white">Gancio</span>
              )}
              <span className="absolute bottom-3 h-[3px] w-6 rounded-full" style={{ background: accent }} />
            </div>
            <div className="relative grid aspect-[9/16] w-[72px] place-items-center overflow-hidden rounded-md border bg-neutral-800">
              {form.brandLogo && chosen.logoDisplayUrl && (
                // eslint-disable-next-line @next/next/no-img-element -- URL firmato dinamico
                <img src={chosen.logoDisplayUrl} alt="" className="absolute left-1.5 top-2 max-h-3 max-w-[28px] rounded-[2px] bg-white/90 object-contain" />
              )}
              <span className="rounded px-1 py-0.5 text-[7px] font-black uppercase" style={{ background: accent, color: '#111' }}>Frase</span>
            </div>
          </div>
        </div>
      )}
    </fieldset>
  );
}

function blank(s?: SocialSeriesView): CreateSocialSeries {
  return s
    ? { title: s.title, objective: s.objective, audience: s.audience, tone: s.tone, language: s.language, channels: s.channels, sourceCourseId: s.sourceCourseId, knowledgeDocIds: s.knowledgeDocIds, brandId: s.brandId, brandLogo: s.brandLogo, brandIntro: s.brandIntro, madeWith: s.madeWith, voice: s.voice }
    : { title: '', objective: '', audience: '', tone: '', language: 'it', channels: ['linkedin', 'instagram'], sourceCourseId: null, knowledgeDocIds: [], brandId: null, brandLogo: true, brandIntro: true, madeWith: true, voice: null };
}
