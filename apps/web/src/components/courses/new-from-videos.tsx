'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  FileText,
  Film,
  Info,
  Lightbulb,
  Loader2,
  Mic,
  Volume2,
  VolumeX,
  PenLine,
  Plus,
  Scissors,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { VIDEO_SCRIPT, videoWordBudget } from '@scorm/contracts';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Dropzone } from '@/components/knowledge/dropzone';
import { useToast } from '@/components/ui/toast';
import { SlideAvatarPicker, type AvatarChoice } from '@/components/courses/slide-avatar-picker';
import { WordMeter } from '@/components/courses/word-meter';
import { cn } from '@/lib/cn';
import { getApiClient } from '@/lib/api/client';
import { useQueryClient } from '@tanstack/react-query';
import { useKnowledge, useSlideImportEstimate, useWallet } from '@/lib/api/hooks';
import type { SlideImportView } from '@/lib/api/types';
import { clearVideoDraft, saveVideoDraft } from '@/lib/video-draft';
import { videoDuration, videoHasAudio, videoStills } from '@/lib/video-frames';

const fmt = (n: number) => n.toLocaleString('it-IT');
const fmtTime = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;
const ACCEPT = 'video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov';
const TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];

type Mode = 'frames' | 'hint' | 'manual';
interface Item {
  id: string;
  /** Il file da cui nasce: più spezzoni dello stesso video hanno lo stesso `src` e si caricano una volta sola. */
  src: string;
  file: File;
  url: string;
  durationSec: number;
  trim: { start: number; end: number } | null;
  mode: Mode;
  hint: string;
  script: string;
  progress?: number;
  /** Il file ha una traccia audio (null = non si capisce: si lascia scegliere). */
  hasAudio: boolean | null;
  /** Conoscenza solo di questo capitolo: sostituisce quella generale. */
  docIds: string[];
}

const MODES: Array<{ id: Mode; label: string; icon: React.ComponentType<{ className?: string }>; hint: string }> = [
  { id: 'frames', label: 'L’AI guarda il video', icon: Eye, hint: 'Scrive il copione da ciò che si vede (funziona anche senza audio)' },
  { id: 'hint', label: 'Indicazione per l’AI', icon: Lightbulb, hint: 'Due righe su cosa deve dire: l’AI scrive il copione' },
  { id: 'manual', label: 'Scrivo io', icon: PenLine, hint: 'Copione esatto, tarato sulla durata' },
];

const len = (it: Item) => (it.trim ? Math.max(0.5, it.trim.end - it.trim.start) : it.durationSec);
const MAX_SEC = VIDEO_SCRIPT.maxChapterSec;

/**
 * Percorso "da video": carichi i video (ognuno diventa un capitolo, come una slide), scegli per
 * ognuno come nasce il copione — tarato sulla sua durata — e l'avatar che li racconta. Il resto
 * lo fa la generazione automatica: copioni, revisione, clip con l'avatar e montaggio.
 */
export function NewFromVideos({
  courseId,
  title,
  language,
  initialFiles,
  onSwitch,
  library = false,
  resume,
}: {
  /** Bozza da riprendere: video già caricati, si riparte dalla scelta dell'avatar. */
  resume?: SlideImportView;
  /** Video della libreria: nessun corso, `courseId` è "library". */
  library?: boolean;
  courseId: string;
  title: string;
  language: string;
  /** Video già scelti nel passo precedente: si leggono subito. */
  initialFiles?: File[];
  /** Torna alla scelta del materiale (per caricare un PDF invece dei video). */
  onSwitch?: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const wallet = useWallet();
  const knowledge = useKnowledge('GLOBAL');
  const [items, setItems] = React.useState<Item[]>([]);
  const [reading, setReading] = React.useState(0);
  const [uploading, setUploading] = React.useState(false);
  const [imported, setImported] = React.useState<SlideImportView | null>(resume ?? null);
  // Materiale caricato ma non ancora avviato: si ricorda per poterlo riprendere.
  React.useEffect(() => {
    if (imported) saveVideoDraft({ importId: imported.importId, courseId, where: library ? 'library' : 'course', title, language, kind: 'videos' });
  }, [imported, courseId, library, title, language]);
  const [choice, setChoice] = React.useState<AvatarChoice | null>(null);
  const [docIds, setDocIds] = React.useState<string[]>([]);
  const [reviewScripts, setReviewScripts] = React.useState(true);
  const [sections, setSections] = React.useState(false);
  const [starting, setStarting] = React.useState(false);
  /** Per file (`src`): il copione usa anche il parlato del video (trascrizione). */
  const [speech, setSpeech] = React.useState<Record<string, boolean>>({});
  /** Per file (`src`): audio originale in sottofondo (altrimenti muto). */
  const [background, setBackground] = React.useState<Record<string, boolean>>({});

  React.useEffect(() => () => items.forEach((i) => URL.revokeObjectURL(i.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const readyDocs = React.useMemo(() => (knowledge.data ?? []).filter((d) => d.status === 'READY'), [knowledge.data]);
  const estimate = useSlideImportEstimate(courseId, imported?.importId ?? '', sections, Boolean(imported), {
    engine: choice?.engine,
    avatarType: choice?.avatarType,
  });
  const quote = estimate.data ? (docIds.length > 0 ? estimate.data.withKnowledge : estimate.data.slidesOnly) : null;
  const available = wallet.data?.available ?? wallet.data?.balance;
  const notEnough = Boolean(quote?.priced && estimate.data?.billed && available !== undefined && available < quote.total);

  const patch = (id: string, p: Partial<Item>) => setItems((cur) => cur.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const move = (i: number, d: -1 | 1) =>
    setItems((cur) => {
      const next = [...cur];
      const j = i + d;
      if (j < 0 || j >= next.length) return cur;
      [next[i], next[j]] = [next[j]!, next[i]!];
      return next;
    });

  /** Nuovo spezzone dello stesso video, subito dopo questo: parte dal punto in cui è fermo il video. */
  function addChapter(it: Item) {
    if (items.length >= VIDEO_SCRIPT.maxVideos) {
      toast.show(`Al massimo ${VIDEO_SCRIPT.maxVideos} capitoli`, 'error');
      return;
    }
    const el = document.getElementById(`vid-${it.id}`) as HTMLVideoElement | null;
    let start = el ? Math.round(el.currentTime * 10) / 10 : (it.trim?.end ?? 0);
    if (start >= it.durationSec - 2) start = Math.max(0, Math.round((it.durationSec - 15) * 10) / 10);
    const end = Math.min(it.durationSec, Math.round((start + 15) * 10) / 10);
    setItems((cur) => {
      const at = cur.findIndex((x) => x.id === it.id);
      const next = [...cur];
      next.splice(at + 1, 0, { ...it, id: crypto.randomUUID(), trim: { start, end }, mode: 'frames', hint: '', script: '', progress: undefined, docIds: [] });
      return next;
    });
  }

  /** Toglie un capitolo; l'anteprima del file si libera solo quando non serve a nessun altro spezzone. */
  function removeChapter(it: Item) {
    if (!items.some((x) => x.id !== it.id && x.src === it.src)) URL.revokeObjectURL(it.url);
    setItems((cur) => cur.filter((x) => x.id !== it.id));
  }

  async function onFiles(files: File[]) {
    const room = VIDEO_SCRIPT.maxVideos - items.length;
    if (room <= 0) {
      toast.show(`Al massimo ${VIDEO_SCRIPT.maxVideos} video`, 'error');
      return;
    }
    for (const f of files.slice(0, room)) {
      if (!TYPES.includes(f.type) && !/\.(mp4|webm|mov)$/i.test(f.name)) {
        toast.show(`${f.name}: usa MP4, WebM o MOV`, 'error');
        continue;
      }
      if (f.size > VIDEO_SCRIPT.maxVideoBytes) {
        toast.show(`${f.name}: troppo grande (max ${VIDEO_SCRIPT.maxVideoBytes / 1024 / 1024} MB)`, 'error');
        continue;
      }
      setReading((n) => n + 1);
      try {
        const durationSec = await videoDuration(f, { longSide: VIDEO_SCRIPT.maxLongSidePx, shortSide: VIDEO_SCRIPT.maxShortSidePx });
        const hasAudio = await videoHasAudio(f);
        // Un capitolo lungo oltre il limite si divide da subito in parti di circa 3 minuti.
        const src = crypto.randomUUID();
        const parts = durationSec > MAX_SEC ? Math.ceil(durationSec / 180) : 1;
        const url = URL.createObjectURL(f);
        setItems((cur) => [
          ...cur,
          ...Array.from({ length: parts }, (_, k) => ({
            id: crypto.randomUUID(),
            src,
            file: f,
            url,
            durationSec,
            trim: parts > 1 ? { start: round1((durationSec / parts) * k), end: round1((durationSec / parts) * (k + 1)) } : null,
            mode: 'frames' as Mode,
            hint: '',
            script: '',
            hasAudio,
            docIds: [] as string[],
          })),
        ]);
        if (parts > 1) toast.show(`${f.name}: dura più di ${MAX_SEC / 60} minuti, l’ho diviso in ${parts} capitoli (puoi cambiare i tratti)`, 'info');
        if (hasAudio === true) setSpeech((cur) => ({ ...cur, [src]: false }));
      } catch (err) {
        toast.show(`${f.name}: ${err instanceof Error ? err.message : 'video non leggibile'}`, 'error');
      } finally {
        setReading((n) => n - 1);
      }
    }
  }

  const started = React.useRef(false);
  React.useEffect(() => {
    if (initialFiles?.length && !started.current) {
      started.current = true;
      void onFiles(initialFiles);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFiles]);

  const problems = items
    .map((it, i) => {
      if (it.mode === 'manual' && !it.script.trim()) return `Scrivi il copione del video ${i + 1}`;
      if (it.mode === 'hint' && !it.hint.trim()) return `Scrivi l’indicazione per il video ${i + 1}`;
      if (it.mode === 'manual') {
        const w = it.script.trim().split(/\s+/).length;
        if (w > videoWordBudget(len(it)).max) return `Il copione del video ${i + 1} è più lungo del video`;
      }
      if (len(it) > MAX_SEC) return `Il capitolo ${i + 1} dura più di ${MAX_SEC / 60} minuti: accorcia il tratto o aggiungi uno spezzone`;
      if (it.trim && it.trim.end - it.trim.start < 2) return `Il tratto del capitolo ${i + 1} è troppo corto (almeno 2 secondi)`;
      return null;
    })
    .filter(Boolean) as string[];

  /** Carica i video (con copertina e fotogrammi del tratto), poi salva ordine, tratti e copioni. */
  async function upload() {
    setUploading(true);
    const api = getApiClient();
    try {
      const imp = await api.createVideoImport(courseId, { title: title.trim() || undefined, language });
      let view: SlideImportView = imp;
      // Ogni file si invia una volta sola: gli altri spezzoni dello stesso video mandano solo copertina e fotogrammi.
      const uploaded = new Map<string, string>();
      for (const it of items) {
        patch(it.id, { progress: 0 });
        const stills = await videoStills(it.file, it.trim ?? undefined);
        const known = uploaded.get(it.src);
        view = await api.addImportVideo(
          courseId,
          imp.importId,
          known
            ? { sourceId: known, poster: stills.poster, frames: stills.frames, durationSec: it.durationSec }
            : { file: it.file, poster: stills.poster, frames: stills.frames, durationSec: it.durationSec },
          (p) => patch(it.id, { progress: p }),
        );
        if (!known) {
          const added = view.slides[view.slides.length - 1]?.video;
          if (added) uploaded.set(it.src, added.sourceId);
        }
        patch(it.id, { progress: 1 });
      }
      // Gli indici seguono l'ordine di caricamento, che è quello scelto.
      view = await api.updateImportVideos(courseId, imp.importId, {
        videos: items.map((it, i) => ({
          index: view.slides[i]!.index,
          mode: it.mode,
          ...(it.mode === 'hint' ? { hint: it.hint.trim() } : {}),
          ...(it.mode === 'manual' ? { script: it.script.trim() } : {}),
          ...(it.trim ? { trim: it.trim } : {}),
          ...(it.mode !== 'manual' && it.hasAudio !== false && speech[it.src] ? { transcribe: true } : {}),
          hasAudio: it.hasAudio !== false,
          originalAudio: it.hasAudio !== false && background[it.src] ? ('background' as const) : ('muted' as const),
          ...(it.mode !== 'manual' && it.docIds.length ? { knowledgeDocIds: it.docIds } : {}),
        })),
      });
      setImported(view);
    } catch (err) {
      const msg = err instanceof Error ? err.message.replace(/^API \d+:\s*/, '') : '';
      toast.show(msg.slice(0, 200) || 'Caricamento non riuscito', 'error');
      setItems((cur) => cur.map((x) => ({ ...x, progress: undefined })));
    } finally {
      setUploading(false);
    }
  }

  async function start() {
    if (!imported || !choice) return;
    setStarting(true);
    try {
      await getApiClient().startAutopilot(library ? `library:${imported.importId}` : courseId, {
        reviewStructure: false,
        slides: {
          importId: imported.importId,
          avatarId: choice.avatarId,
          avatarType: choice.avatarType,
          engine: choice.engine,
          ...(choice.voiceId ? { voiceId: choice.voiceId } : {}),
          knowledgeDocIds: docIds,
          reviewScripts,
          moduleTitle: title.trim() || undefined,
          sections,
        },
      });
      clearVideoDraft();
      if (library) {
        router.push(`/videos/studio?import=${encodeURIComponent(imported.importId)}`);
        return;
      }
      try {
        window.localStorage.setItem(`slide-video-import:${courseId}`, imported.importId);
      } catch {
        /* storage non disponibile */
      }
      router.push(`/courses/${courseId}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message.replace(/^API \d+:\s*/, '') : '';
      toast.show(msg || 'Generazione non avviata', 'error');
      setStarting(false);
    }
  }

  // Con una bozza ripresa i capitoli non sono in memoria: i numeri si leggono dal server.
  const totalSec = items.length > 0 ? items.reduce((t, it) => t + len(it), 0) : (imported?.slides ?? []).reduce((t, s) => t + (s.video?.durationSec ?? 0), 0);
  const manualCount = items.length > 0 ? items.filter((x) => x.mode === 'manual').length : (imported?.slides ?? []).filter((s) => s.video?.mode === 'manual').length;
  const aiCount = (imported?.slides.length ?? items.length) - manualCount;

  // --- Dopo il caricamento: avatar e avvio --------------------------------------
  if (imported) {
    return (
      <div className="flex flex-col gap-5">
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium">1. I tuoi video</p>
            <Button type="button" size="sm" variant="ghost" onClick={() => setImported(null)} disabled={starting}>
              Modifica i video
            </Button>
          </div>
          <div className="flex items-center gap-3 rounded-lg border border-emerald-300/60 dark:border-emerald-400/30 bg-emerald-50 dark:bg-emerald-400/10 p-3 text-sm text-emerald-900 dark:text-emerald-200">
            <CheckCircle2 className="size-5 shrink-0" aria-hidden />
            <span>
              {imported.slides.length} {imported.slides.length === 1 ? 'capitolo' : 'capitoli'} · {fmtTime(totalSec)} in tutto. Copioni:{' '}
              {manualCount} scritti da te, {aiCount} dall&apos;AI.
            </span>
          </div>
        </section>

        <section className="space-y-2">
          <p className="text-sm font-medium">2. Chi li racconta</p>
          <SlideAvatarPicker courseId={courseId} language={language} onChange={setChoice} />
        </section>

        {readyDocs.length > 0 && items.some((x) => x.mode !== 'manual') && (
          <section className="space-y-2">
            <p className="text-sm font-medium">
              3. Knowledge per l&apos;AI <span className="font-normal text-muted-foreground">(facoltativa)</span>
            </p>
            <div className="flex max-h-40 flex-col gap-1 overflow-auto rounded-lg border p-2">
              {readyDocs.map((d) => (
                <label key={d.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-accent/50">
                  <input
                    type="checkbox"
                    className="size-4 accent-[hsl(var(--primary))]"
                    checked={docIds.includes(d.id)}
                    onChange={(e) => setDocIds((prev) => (e.target.checked ? [...prev, d.id] : prev.filter((x) => x !== d.id)))}
                  />
                  <FileText className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 truncate">{d.filename}</span>
                </label>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-2">
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 accent-[hsl(var(--primary))]" checked={reviewScripts} onChange={(e) => setReviewScripts(e.target.checked)} />
            <span>
              Voglio rivedere i copioni prima di generare i video
              <span className="block text-xs text-muted-foreground">
                La generazione si ferma dopo i copioni. Si ferma da sola anche se un copione non è tarato sulla durata del suo video.
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 accent-[hsl(var(--primary))]" checked={sections} onChange={(e) => setSections(e.target.checked)} />
            <span>
              Dividi in sezioni, ognuna con il suo quiz
              <span className="block text-xs text-muted-foreground">Utile con molti video; altrimenti è una sola video-lezione.</span>
            </span>
          </label>
        </section>

        <section className="rounded-lg border bg-accent/30 p-3 text-sm">
          {!estimate.data && estimate.isLoading ? (
            <Skeleton className="h-5 w-56" />
          ) : quote && estimate.data?.billed ? (
            quote.priced ? (
              <p>
                Al massimo <strong>{fmt(quote.total)} crediti</strong> per circa {quote.minutes} min: copioni, clip con l&apos;avatar, montaggio, riepilogo e quiz.
                Paghi solo quanto viene usato davvero.
              </p>
            ) : (
              <p className="text-muted-foreground">Il prezzo di alcune voci non è ancora disponibile.</p>
            )
          ) : (
            <p className="text-muted-foreground">Il costo dipende dalla durata dei video.</p>
          )}
        </section>

        {notEnough && quote && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300/60 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-400/10 p-3 text-sm text-amber-900 dark:text-amber-200">
            <span>
              Servono fino a <strong>{fmt(quote.total)}</strong> crediti, ne hai <strong>{fmt(available ?? 0)}</strong>.
            </span>
            <a href="/wallet" className="font-medium underline">
              Ricarica
            </a>
          </div>
        )}

        <div className="flex items-start gap-2 rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          Se voce e video differiscono di poco, il video rallenta o accelera appena per finire insieme. Alla fine trovi tutto nell&apos;anteprima, pronto da
          rivedere.
        </div>

        <Button type="button" size="lg" disabled={!choice || starting || notEnough} onClick={() => void start()}>
          {starting ? <Loader2 className="size-4 animate-spin" /> : <Wand2 className="size-4" />}
          {starting ? 'Avvio…' : choice ? (library ? 'Crea e genera il video' : 'Crea e genera il corso') : 'Scegli un avatar'}
        </Button>
      </div>
    );
  }

  // --- Prima del caricamento: video, ordine, tratti e copioni -------------------
  return (
    <div className="flex flex-col gap-4">
      <div className="space-y-2">
        <p className="text-sm font-medium">1. I tuoi video, nell&apos;ordine in cui vanno raccontati</p>
        <Dropzone
          onFiles={(f) => void onFiles(f)}
          accept={ACCEPT}
          disabled={uploading}
          title={items.length ? 'Aggiungi altri video' : 'Trascina qui i tuoi video'}
          hint={`MP4, WebM o MOV · fino a 1080p e ${VIDEO_SCRIPT.maxVideoBytes / 1024 / 1024} MB ciascuno`}
        />
        <p className="text-xs text-muted-foreground">
          Al massimo {VIDEO_SCRIPT.maxVideos} capitoli. Ogni video diventa un capitolo con l&apos;avatar che lo racconta; di un video lungo puoi
          usare più spezzoni, ognuno con il suo copione: il file si carica una volta sola.
        </p>
        {reading > 0 && (
          <p className="inline-flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" /> Leggo i video…
          </p>
        )}
        {onSwitch && items.length === 0 && reading === 0 && (
          <button type="button" className="text-xs text-muted-foreground underline" onClick={onSwitch}>
            Hai un PDF di slide invece dei video?
          </button>
        )}
      </div>

      <ol className="space-y-3">
        {items.map((it, i) => {
          const duration = len(it);
          const b = videoWordBudget(duration);
          return (
            <li key={it.id} className="rounded-xl border bg-card p-3 shadow-sm">
              <div className="grid gap-3 sm:grid-cols-[200px_1fr]">
                <div className="space-y-1.5">
                  <div className="relative aspect-video overflow-hidden rounded-lg bg-black">
                    {/* eslint-disable-next-line jsx-a11y/media-has-caption -- anteprima locale */}
                    <video
                      src={`${it.url}#t=${it.trim?.start ?? 0.1}`}
                      controls
                      muted
                      playsInline
                      preload="metadata"
                      className="size-full object-contain"
                      id={`vid-${it.id}`}
                    />
                    <span className="absolute left-1.5 top-1.5 rounded bg-black/70 px-1.5 text-[11px] font-semibold text-white">{i + 1}</span>
                  </div>
                  <p className="truncate text-xs text-muted-foreground" title={it.file.name}>
                    <Film className="mr-1 inline size-3" />
                    {it.file.name}
                  </p>
                  <p className="text-xs">
                    Durata usata <strong>{fmtTime(duration)}</strong>
                    {it.trim ? <span className="text-muted-foreground"> di {fmtTime(it.durationSec)}</span> : null}
                  </p>
                  {it.progress !== undefined && (
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-label="Caricamento">
                      <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.round(it.progress * 100)}%` }} />
                    </div>
                  )}
                </div>

                <div className="min-w-0 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1 rounded-lg bg-muted/50 p-1" role="radiogroup" aria-label={`Copione del video ${i + 1}`}>
                      {MODES.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          role="radio"
                          aria-checked={it.mode === m.id}
                          title={m.hint}
                          onClick={() => patch(it.id, { mode: m.id })}
                          className={cn(
                            'inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition',
                            it.mode === m.id ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                          )}
                        >
                          <m.icon className="size-3.5" /> {m.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-1">
                      <Button type="button" size="icon" variant="ghost" className="size-8" onClick={() => move(i, -1)} disabled={i === 0 || uploading} aria-label="Sposta su">
                        <ArrowUp className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="size-8"
                        onClick={() => move(i, 1)}
                        disabled={i === items.length - 1 || uploading}
                        aria-label="Sposta giù"
                      >
                        <ArrowDown className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="size-8 text-muted-foreground"
                        onClick={() => removeChapter(it)}
                        disabled={uploading}
                        aria-label="Togli il capitolo"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </div>

                  {it.mode === 'frames' && (
                    <p className="rounded-md bg-muted/40 px-2.5 py-2 text-xs text-muted-foreground">
                      L&apos;AI guarda il video{speech[it.src] ? ' e ascolta il parlato' : ''} e scrive un copione di circa <strong>{b.target} parole</strong>,
                      tarato sui {fmtTime(duration)} del video. Potrai rivederlo prima di generare le clip.
                    </p>
                  )}
                  {it.mode === 'hint' && (
                    <div className="space-y-1">
                      <textarea
                        value={it.hint}
                        onChange={(e) => patch(it.id, { hint: e.target.value })}
                        rows={2}
                        maxLength={1000}
                        placeholder="Es. Spiega come si indossa il casco e perché va allacciato bene"
                        className="w-full rounded-md border bg-background p-2 text-sm"
                        aria-label={`Indicazione per il video ${i + 1}`}
                      />
                      <p className="text-[11px] text-muted-foreground">
                        L&apos;AI segue la tua indicazione, guarda il video e scrive circa {b.target} parole.
                      </p>
                    </div>
                  )}
                  {it.mode === 'manual' && (
                    <div className="space-y-1.5">
                      <textarea
                        value={it.script}
                        onChange={(e) => patch(it.id, { script: e.target.value })}
                        rows={Math.min(8, Math.max(3, Math.ceil(it.script.length / 80)))}
                        maxLength={4000}
                        placeholder={`Il testo esatto che l’avatar dirà (circa ${b.target} parole)`}
                        className="w-full rounded-md border bg-background p-2 text-sm leading-relaxed"
                        aria-label={`Copione del video ${i + 1}`}
                      />
                      <WordMeter text={it.script} durationSec={duration} />
                    </div>
                  )}

                  <AudioChoice
                    hasAudio={it.hasAudio}
                    background={Boolean(background[it.src])}
                    disabled={uploading}
                    onBackground={(v) => setBackground((cur) => ({ ...cur, [it.src]: v }))}
                    onHasAudio={(v) => setItems((cur) => cur.map((x) => (x.src === it.src ? { ...x, hasAudio: v } : x)))}
                  />

                  {it.mode !== 'manual' && it.hasAudio !== false && (
                    <label className="flex cursor-pointer items-start gap-2 rounded-md bg-muted/40 px-2.5 py-2 text-xs">
                      <input
                        type="checkbox"
                        className="mt-0.5 size-4 accent-[hsl(var(--primary))]"
                        checked={Boolean(speech[it.src])}
                        disabled={uploading}
                        onChange={(e) => setSpeech((cur) => ({ ...cur, [it.src]: e.target.checked }))}
                      />
                      <span>
                        <span className="inline-flex items-center gap-1 font-medium">
                          <Mic className="size-3.5" /> Usa il parlato del video per scrivere il copione
                        </span>
                        <span className="block text-muted-foreground">
                          Il video si trascrive una volta sola e ogni spezzone usa il testo del suo tratto. Si paga in crediti, al minuto di video, e il costo
                          compare nel preventivo. Se è spento, l&apos;AI guarda solo le immagini.
                        </span>
                      </span>
                    </label>
                  )}

                  {it.mode !== 'manual' && (
                    <ChapterKnowledge
                      value={it.docIds}
                      general={docIds}
                      disabled={uploading}
                      onChange={(ids) => patch(it.id, { docIds: ids })}
                    />
                  )}

                  <ChapterRange
                    item={it}
                    siblings={items.map((x, n) => ({ item: x, n: n + 1 })).filter((x) => x.item.src === it.src)}
                    disabled={uploading}
                    onTrim={(trim) => patch(it.id, { trim })}
                    onAdd={() => addChapter(it)}
                  />
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      {items.length > 0 && (
        <div className="space-y-2">
          {problems.length > 0 && (
            <ul className="list-disc space-y-0.5 rounded-lg border border-amber-300/60 dark:border-amber-400/30 bg-amber-50 dark:bg-amber-400/10 py-2 pl-6 pr-3 text-xs text-amber-900 dark:text-amber-200">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm text-muted-foreground">
              {items.length} video · {fmtTime(totalSec)} in tutto
            </span>
            <Button type="button" size="lg" onClick={() => void upload()} disabled={uploading || reading > 0 || problems.length > 0}>
              {uploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
              {uploading ? 'Carico i video…' : 'Carica e continua'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

const clampT = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const round1 = (v: number) => Math.round(v * 10) / 10;

/**
 * Tratto del video usato da un capitolo: una barra con tutti gli spezzoni dello stesso file (quello
 * attuale evidenziato; un clic porta l'anteprima in quel punto), due cursori per inizio e fine, i
 * pulsanti per prendere il punto in cui è fermo il video e quello per aggiungere un altro spezzone.
 */
function ChapterRange({
  item,
  siblings,
  disabled,
  onTrim,
  onAdd,
}: {
  item: Item;
  siblings: Array<{ item: Item; n: number }>;
  disabled: boolean;
  onTrim: (trim: { start: number; end: number } | null) => void;
  onAdd: () => void;
}) {
  const d = item.durationSec;
  const cur = item.trim ?? { start: 0, end: d };
  const player = () => document.getElementById(`vid-${item.id}`) as HTMLVideoElement | null;
  /** Un tratto che copre tutto il file equivale a "tutto il video". */
  const set = (start: number, end: number) => {
    const s = round1(clampT(start, 0, d));
    const e = round1(clampT(end, 0, d));
    onTrim(s <= 0.05 && e >= d - 0.05 ? null : { start: s, end: e });
  };
  const seekFromBar = (ev: React.MouseEvent<HTMLDivElement>) => {
    const el = player();
    if (!el) return;
    const r = ev.currentTarget.getBoundingClientRect();
    el.currentTime = clampT(((ev.clientX - r.left) / r.width) * d, 0, d);
  };
  return (
    <div className="space-y-2 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-muted-foreground">
          <Scissors className="size-3.5" /> Tratto usato: <strong className="text-foreground">{fmtTime(cur.start)}</strong> →{' '}
          <strong className="text-foreground">{fmtTime(cur.end)}</strong> di {fmtTime(d)}
        </span>
        <Button type="button" size="sm" variant="outline" className="h-7 gap-1 px-2" onClick={onAdd} disabled={disabled} title="Aggiunge un capitolo con un altro tratto di questo video, partendo dal punto in cui è fermo">
          <Plus className="size-3.5" /> Aggiungi spezzone
        </Button>
      </div>
      <div
        className="relative h-7 cursor-pointer overflow-hidden rounded-md bg-muted"
        onClick={seekFromBar}
        role="presentation"
        title="Clicca per portare il video in quel punto"
      >
        {siblings.map(({ item: s, n }) => {
          const t = s.trim ?? { start: 0, end: s.durationSec };
          return (
            <div
              key={s.id}
              className={cn(
                'absolute inset-y-0 flex items-center justify-center overflow-hidden text-[10px] font-semibold',
                s.id === item.id ? 'bg-primary text-primary-foreground' : 'bg-primary/25 text-foreground',
              )}
              style={{ left: `${(t.start / d) * 100}%`, width: `${Math.max(1.5, ((t.end - t.start) / d) * 100)}%` }}
            >
              {n}
            </div>
          );
        })}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {(['start', 'end'] as const).map((k) => (
          <div key={k} className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">{k === 'start' ? 'Inizio' : 'Fine'}</span>
              <button
                type="button"
                className="text-[11px] text-primary underline-offset-2 hover:underline disabled:opacity-50"
                disabled={disabled}
                onClick={() => {
                  const t = round1(player()?.currentTime ?? 0);
                  if (k === 'start') set(t, Math.max(cur.end, t + 1));
                  else set(Math.min(cur.start, t - 1), t);
                }}
              >
                {k === 'start' ? 'Inizia qui' : 'Finisci qui'}
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={d}
              step={0.1}
              value={cur[k]}
              disabled={disabled}
              aria-label={k === 'start' ? 'Inizio del tratto' : 'Fine del tratto'}
              className="w-full accent-[hsl(var(--primary))]"
              onChange={(e) => {
                const v = Number(e.target.value);
                if (k === 'start') set(Math.min(v, cur.end - 1), cur.end);
                else set(cur.start, Math.max(v, cur.start + 1));
              }}
            />
          </div>
        ))}
      </div>
      {item.trim && (
        <Button type="button" size="sm" variant="ghost" className="h-7 px-2" disabled={disabled} onClick={() => onTrim(null)}>
          Usa tutto il video
        </Button>
      )}
    </div>
  );
}

/**
 * Audio originale del video: muto (si sente solo l'avatar) oppure in sottofondo, a volume basso.
 * Se il file non ha audio la scelta non serve e lo si dice; se non si riesce a capirlo, la si lascia.
 */
function AudioChoice({
  hasAudio,
  background,
  disabled,
  onBackground,
  onHasAudio,
}: {
  hasAudio: boolean | null;
  background: boolean;
  disabled: boolean;
  onBackground: (v: boolean) => void;
  onHasAudio: (v: boolean) => void;
}) {
  if (hasAudio === false) {
    return (
      <p className="flex items-center justify-between gap-2 rounded-md bg-muted/40 px-2.5 py-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <VolumeX className="size-3.5" /> Questo video non ha audio: si sente solo l&apos;avatar.
        </span>
        <button type="button" className="underline" disabled={disabled} onClick={() => onHasAudio(true)} title="Se il rilevamento si è sbagliato">
          Ha l&apos;audio
        </button>
      </p>
    );
  }
  return (
    <div className="space-y-1 text-xs">
      <span className="text-muted-foreground">Audio originale del video</span>
      <div className="flex gap-1 rounded-lg bg-muted/50 p-1" role="radiogroup" aria-label="Audio originale">
        {[
          { v: false, label: 'Muto', icon: VolumeX, hint: 'Si sente solo l’avatar' },
          { v: true, label: 'In sottofondo', icon: Volume2, hint: 'L’audio del video resta a volume basso sotto la voce dell’avatar' },
        ].map((o) => (
          <button
            key={o.label}
            type="button"
            role="radio"
            aria-checked={background === o.v}
            title={o.hint}
            disabled={disabled}
            onClick={() => onBackground(o.v)}
            className={cn(
              'inline-flex flex-1 items-center justify-center gap-1 rounded-md px-2 py-1 font-medium transition',
              background === o.v ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <o.icon className="size-3.5" /> {o.label}
          </button>
        ))}
      </div>
      {hasAudio === null && (
        <button type="button" className="text-[11px] text-muted-foreground underline" disabled={disabled} onClick={() => onHasAudio(false)}>
          Non so se ha l&apos;audio: è un video senza audio
        </button>
      )}
    </div>
  );
}

/**
 * Knowledge di un solo capitolo (sostituisce quella generale): si sceglie tra i documenti pronti
 * o se ne carica uno al volo, senza passare dalla libreria. Il documento è disponibile appena
 * elaborato; nel frattempo compare "in elaborazione".
 */
function ChapterKnowledge({
  value,
  general,
  disabled,
  onChange,
}: {
  value: string[];
  general: string[];
  disabled: boolean;
  onChange: (ids: string[]) => void;
}) {
  const toast = useToast();
  const qc = useQueryClient();
  const knowledge = useKnowledge('GLOBAL');
  const input = React.useRef<HTMLInputElement>(null);
  const [open, setOpen] = React.useState(value.length > 0);
  const [busy, setBusy] = React.useState(false);
  const docs = knowledge.data ?? [];
  const pending = React.useRef<string[]>([]);

  // I documenti caricati qui si selezionano da soli quando diventano pronti.
  React.useEffect(() => {
    const ready = docs.filter((d) => d.status === 'READY' && pending.current.includes(d.id));
    if (ready.length) {
      pending.current = pending.current.filter((id) => !ready.some((d) => d.id === id));
      onChange([...new Set([...value, ...ready.map((d) => d.id)])]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docs]);

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const f of Array.from(files)) {
        const doc = await getApiClient().uploadKnowledge(f, 'GLOBAL');
        pending.current.push(doc.id);
      }
      await qc.invalidateQueries({ queryKey: ['knowledge'] });
      await knowledge.refetch();
    } catch (err) {
      toast.show(err instanceof Error ? err.message.slice(0, 160) : 'Caricamento non riuscito', 'error');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  const summary = value.length ? `${value.length} ${value.length === 1 ? 'documento' : 'documenti'} solo per questo capitolo` : general.length ? 'Uso la knowledge generale' : 'Nessuna';
  return (
    <div className="rounded-md border border-dashed text-xs">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <span className="inline-flex items-center gap-1.5 font-medium">
          <FileText className="size-3.5" /> Knowledge del capitolo <span className="font-normal text-muted-foreground">(facoltativa)</span>
        </span>
        <span className="text-muted-foreground">{summary}</span>
      </button>
      {open && (
        <div className="space-y-2 border-t p-2.5">
          <p className="text-muted-foreground">
            I documenti scelti qui valgono solo per questo capitolo e sostituiscono quelli generali. Puoi anche caricarne uno nuovo adesso.
          </p>
          {docs.length > 0 && (
            <div className="flex max-h-32 flex-col gap-0.5 overflow-auto rounded-md border p-1">
              {docs.map((d) => (
                <label key={d.id} className={cn('flex items-center gap-2 rounded px-1.5 py-1', d.status === 'READY' ? 'cursor-pointer hover:bg-accent/50' : 'opacity-60')}>
                  <input
                    type="checkbox"
                    className="size-3.5 accent-[hsl(var(--primary))]"
                    checked={value.includes(d.id)}
                    disabled={disabled || d.status !== 'READY'}
                    onChange={(e) => onChange(e.target.checked ? [...value, d.id] : value.filter((x) => x !== d.id))}
                  />
                  <span className="min-w-0 truncate">{d.filename}</span>
                  {d.status === 'PENDING' || d.status === 'PROCESSING' ? (
                    <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-muted-foreground">
                      <Loader2 className="size-3 animate-spin" /> in elaborazione
                    </span>
                  ) : d.status === 'FAILED' ? (
                    <span className="ml-auto shrink-0 text-destructive">non letto</span>
                  ) : null}
                </label>
              ))}
            </div>
          )}
          <input ref={input} type="file" multiple hidden accept=".pdf,.doc,.docx,.txt,.md,.pptx" onChange={(e) => void onFiles(e.target.files)} />
          <Button type="button" size="sm" variant="outline" className="h-7 gap-1 px-2" disabled={disabled || busy} onClick={() => input.current?.click()}>
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />} Carica un documento
          </Button>
        </div>
      )}
    </div>
  );
}
