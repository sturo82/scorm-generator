'use client';
import * as React from 'react';
import { Loader2, Pause, Play } from 'lucide-react';
import { SOCIAL_CHANNELS, SocialChannel, type CreateSocialSeries, type SocialSeriesView } from '@scorm/contracts';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog } from '@/components/ui/dialog';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { PODCAST_LANGUAGES, errText } from '@/components/podcasts/podcast-labels';
import { useBrands, useCourses, useKnowledge, useSocialVoices } from '@/lib/api/hooks';

const CHANNELS = SocialChannel.options;

/** Crea o modifica un filone: il tema, a chi parla, su quali canali esce e da quale materiale parte. */
export function SeriesDialog({ open, onClose, series, onSave }: { open: boolean; onClose: () => void; series?: SocialSeriesView; onSave: (input: CreateSocialSeries) => Promise<unknown> }) {
  const toast = useToast();
  const courses = useCourses();
  const brands = useBrands();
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
          <div className="space-y-1.5">
            <Label htmlFor="sf-brand">Brand (colori dei video)</Label>
            <Select id="sf-brand" value={form.brandId ?? ''} onChange={(e) => set('brandId', e.target.value || null)}>
              <option value="">Nessuno</option>
              {(brands.data ?? []).map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </Select>
          </div>
        </div>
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

function blank(s?: SocialSeriesView): CreateSocialSeries {
  return s
    ? { title: s.title, objective: s.objective, audience: s.audience, tone: s.tone, language: s.language, channels: s.channels, sourceCourseId: s.sourceCourseId, knowledgeDocIds: s.knowledgeDocIds, brandId: s.brandId, voice: s.voice }
    : { title: '', objective: '', audience: '', tone: '', language: 'it', channels: ['linkedin', 'instagram'], sourceCourseId: null, knowledgeDocIds: [], brandId: null, voice: null };
}
