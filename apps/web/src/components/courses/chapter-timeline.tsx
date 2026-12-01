'use client';
import * as React from 'react';
import { Check, Loader2, Pause, Play, RotateCcw, Scissors } from 'lucide-react';
import { VIDEO_SCRIPT } from '@scorm/contracts';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { WordMeter } from '@/components/courses/word-meter';
import { cn } from '@/lib/cn';
import { useSlideChanges, useSlideClips, useSlideImport, useSlideScripts, useTrimImportVideo } from '@/lib/api/hooks';

const fmt = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const fmt1 = (sec: number) => `${fmt(sec)}.${Math.floor((sec % 1) * 10)}`;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const round1 = (v: number) => Math.round(v * 10) / 10;

/**
 * Linea del tempo dei capitoli di un video avatar da video. Ogni capitolo è largo quanto dura; il
 * colore dice a che punto è (clip aggiornata, da rifare, esclusa). Selezionandone uno si vede il
 * video sorgente e si sceglie il tratto con il cursore: funziona anche a copioni e clip già
 * generati (il video si adatta alla voce al rimontaggio, l'eventuale taratura del copione si fa sotto).
 */
export function ChapterTimeline({ courseId, importId }: { courseId: string; importId: string }) {
  const toast = useToast();
  const imp = useSlideImport(courseId, importId);
  const scripts = useSlideScripts(courseId, importId);
  const clips = useSlideClips(courseId, importId);
  const changes = useSlideChanges(courseId, importId);
  const trim = useTrimImportVideo(courseId, importId);
  const [sel, setSel] = React.useState<number | null>(null);
  const videoEl = React.useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = React.useState(false);
  const [range, setRange] = React.useState<{ start: number; end: number } | null>(null);

  const chapters = (imp.data?.slides ?? []).filter((s) => s.video);
  const doc = scripts.data && 'slides' in scripts.data ? scripts.data : null;
  const clipsView = clips.data && 'clips' in clips.data ? clips.data : null;
  const stale = new Set(changes.data?.clips.indexes ?? []);
  const current = chapters.find((c) => c.index === sel) ?? null;
  const v = current?.video;

  // Il tratto in modifica riparte da quello salvato quando si cambia capitolo o si salva.
  React.useEffect(() => {
    if (v) setRange(v.trim ?? { start: 0, end: v.fileDurationSec });
    setPlaying(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, v?.trim?.start, v?.trim?.end]);

  if (!imp.data || imp.data.kind !== 'videos' || chapters.length === 0) return null;
  const total = chapters.reduce((n, c) => n + c.video!.durationSec, 0);
  const full = v?.fileDurationSec ?? 0;
  const len = range ? range.end - range.start : 0;
  const saved = v ? (v.trim ?? { start: 0, end: v.fileDurationSec }) : null;
  const dirty = Boolean(range && saved && (Math.abs(range.start - saved.start) > 0.05 || Math.abs(range.end - saved.end) > 0.05));
  const tooLong = len > VIDEO_SCRIPT.maxChapterSec + 0.5;
  const entry = doc?.slides.find((e) => e.index === sel);

  function setBound(k: 'start' | 'end', val: number) {
    if (!range) return;
    const t = round1(clamp(val, 0, full));
    setRange(k === 'start' ? { start: Math.min(t, range.end - 2), end: range.end } : { start: range.start, end: Math.max(t, range.start + 2) });
  }
  function togglePlay() {
    const el = videoEl.current;
    if (!el || !range) return;
    if (playing) {
      el.pause();
      return;
    }
    if (el.currentTime < range.start || el.currentTime >= range.end - 0.1) el.currentTime = range.start;
    void el.play();
  }
  async function save(next: { start: number; end: number } | null) {
    if (sel === null) return;
    try {
      await trim.mutateAsync({ index: sel, trim: next });
      toast.show('Tratto salvato: rimonta il video dalla barra delle modifiche', 'success');
    } catch (err) {
      toast.show(err instanceof Error ? err.message.replace(/^API \d+:\s*/, '').slice(0, 180) : 'Salvataggio non riuscito', 'error');
    }
  }

  return (
    <section className="space-y-3 rounded-xl border bg-card p-4 shadow-sm" aria-label="Linea del tempo dei capitoli">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold">Linea del tempo</h3>
          <p className="text-xs text-muted-foreground">
            {chapters.length} {chapters.length === 1 ? 'capitolo' : 'capitoli'} · {fmt(total)} di video. Scegli un capitolo per rivedere il suo tratto.
          </p>
        </div>
      </div>

      <div className="flex gap-1 overflow-x-auto pb-1" role="listbox" aria-label="Capitoli">
        {chapters.map((c) => {
          const e = doc?.slides.find((x) => x.index === c.index);
          const clip = clipsView?.clips.find((x) => x.index === c.index);
          const state = e?.skip ? 'skip' : clip?.state === 'failed' ? 'failed' : stale.has(c.index) ? 'stale' : clip?.state === 'completed' ? 'ok' : 'wait';
          const tone = {
            ok: 'bg-emerald-100 border-emerald-300 text-emerald-900',
            stale: 'bg-amber-100 border-amber-300 text-amber-900',
            failed: 'bg-red-100 border-red-300 text-red-900',
            skip: 'bg-muted border-border text-muted-foreground line-through',
            wait: 'bg-muted/60 border-border text-foreground',
          }[state];
          const label = { ok: 'clip aggiornata', stale: 'clip da rifare', failed: 'clip con errore', skip: 'esclusa', wait: 'in attesa' }[state];
          return (
            <button
              key={c.index}
              type="button"
              role="option"
              aria-selected={sel === c.index}
              onClick={() => setSel(sel === c.index ? null : c.index)}
              title={`Capitolo ${c.index} · ${fmt(c.video!.durationSec)} · ${label}`}
              style={{ flexGrow: Math.max(1, c.video!.durationSec), flexBasis: 0, minWidth: 56 }}
              className={cn(
                'flex h-14 flex-col items-start justify-between overflow-hidden rounded-md border px-2 py-1 text-left text-[11px] transition',
                tone,
                sel === c.index && 'ring-2 ring-primary ring-offset-1',
              )}
            >
              <span className="font-semibold">{c.index}</span>
              <span className="truncate opacity-80">{fmt(c.video!.durationSec)}</span>
            </button>
          );
        })}
      </div>
      <p className="flex flex-wrap gap-x-3 text-[11px] text-muted-foreground">
        <Legend tone="bg-emerald-300" text="clip aggiornata" />
        <Legend tone="bg-amber-300" text="clip da rifare" />
        <Legend tone="bg-red-300" text="errore" />
        <Legend tone="bg-muted-foreground/40" text="esclusa" />
      </p>

      {current && v && range && (
        <div className="grid gap-4 border-t pt-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="space-y-2">
            <div className="relative overflow-hidden rounded-lg bg-black">
              {/* eslint-disable-next-line jsx-a11y/media-has-caption -- anteprima del video sorgente */}
              <video
                key={v.url}
                ref={videoEl}
                src={`${v.url}#t=${range.start || 0.1}`}
                muted
                playsInline
                preload="metadata"
                className="aspect-video w-full object-contain"
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onTimeUpdate={(e) => {
                  if (e.currentTarget.currentTime >= range.end) e.currentTarget.pause();
                }}
              />
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" size="sm" variant="outline" onClick={togglePlay}>
                {playing ? <Pause className="size-4" /> : <Play className="size-4" />} {playing ? 'Pausa' : 'Guarda il tratto'}
              </Button>
              <span className="text-xs text-muted-foreground">Dura {fmt1(len)}</span>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <p className="font-medium">
              Capitolo {current.index}: da {fmt1(range.start)} a {fmt1(range.end)} <span className="font-normal text-muted-foreground">di {fmt(full)}</span>
            </p>
            {(['start', 'end'] as const).map((k) => (
              <div key={k} className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">{k === 'start' ? 'Inizio' : 'Fine'}</span>
                  <button
                    type="button"
                    className="text-[11px] text-primary hover:underline"
                    onClick={() => setBound(k, videoEl.current?.currentTime ?? 0)}
                  >
                    {k === 'start' ? 'Inizia qui' : 'Finisci qui'}
                  </button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={full}
                  step={0.1}
                  value={range[k]}
                  aria-label={k === 'start' ? 'Inizio del tratto' : 'Fine del tratto'}
                  className="w-full accent-[hsl(var(--primary))]"
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setBound(k, val);
                    if (videoEl.current) videoEl.current.currentTime = val;
                  }}
                />
              </div>
            ))}
            {tooLong && (
              <p className="rounded-md border border-red-300/60 bg-red-50 p-2 text-red-900">
                Un capitolo può durare al massimo {VIDEO_SCRIPT.maxChapterSec / 60} minuti.
              </p>
            )}
            {entry && !entry.skip && <WordMeter text={entry.script} durationSec={Math.max(1, len)} wordsPerSec={doc?.wordsPerSec} />}
            {dirty && entry && !entry.skip && (
              <p className="text-muted-foreground">Dopo il salvataggio, usa «Adatta alla durata» nel copione per tarare le parole sul nuovo tratto.</p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" disabled={!dirty || tooLong || trim.isPending} onClick={() => void save(range)}>
                {trim.isPending ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Salva il tratto
              </Button>
              {v.trim && (
                <Button type="button" size="sm" variant="ghost" disabled={trim.isPending} onClick={() => void save(null)}>
                  <RotateCcw className="size-4" /> Usa tutto il video
                </Button>
              )}
              {dirty && (
                <Button type="button" size="sm" variant="ghost" onClick={() => setRange(saved)}>
                  Annulla
                </Button>
              )}
            </div>
            <p className="flex items-start gap-1.5 text-muted-foreground">
              <Scissors className="mt-0.5 size-3.5 shrink-0" /> Le clip dell&apos;avatar non cambiano: se il tratto è molto diverso dalla voce, il video rallenta, accelera o si ferma sull&apos;ultimo fotogramma.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}

function Legend({ tone, text }: { tone: string; text: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className={cn('size-2 rounded-sm', tone)} /> {text}
    </span>
  );
}
