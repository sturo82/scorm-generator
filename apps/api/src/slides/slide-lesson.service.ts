import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { generateJson } from '../common/llm-json.js';
import { randomUUID } from 'node:crypto';
import {
  Assessment,
  tidyAssessment,
  assessmentJsonSchema,
  BRAND_STORAGE_PREFIX,
  computeSlideTimeline,
  globalCues,
  slideVideoSegments,
  type Block,
  type SlideCardInput,
  type SlideVideoCard,
  type PipPosition,
  type AvatarFrame,
  type AvatarLook,
  type SlideShot,
  type SlideVideoLayout,
  type SlideVideoTheme,
  SLIDE_SCRIPT_CAPS,
  VIDEO_SCRIPT,
  videoTiming,
  type SlideImportEstimateView,
} from '@scorm/contracts';
import type { LLMProvider, ObjectStorage } from '@scorm/domain';
import type { AppConfig } from '../config/configuration.js';
import { ModulesService } from '../courses/modules.service.js';
import { assessmentPrompt, systemPrompt } from '../generation/prompts.js';
import { UsageMeterService } from '../metering/usage-meter.service.js';
import { ensureDefaultBrandId } from '../brands/default-brand.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { LLM_PROVIDER, OBJECT_STORAGE } from '../providers/provider.constants.js';
import { buildSlideVideoSpec, type AssemblySlide } from './slide-assembly.js';
import { autoDirection, type SlideDirection } from './slide-direction.js';
import { createHash } from 'node:crypto';
import { SlideClipsService } from './slide-clips.service.js';
import { SlideScriptsService } from './slide-scripts.service.js';
import { isLibrary, meterCourseId } from './slide-owner.js';
import { BillingService, ESTIMATE_MARGIN, avatarFeature, type Reservation } from '../billing/billing.service.js';
import { SlidesService, videoDurationSec, type ChapterLayoutItem, type SlideImportView } from './slides.service.js';
import { currentPayer, runWithPayer } from '../billing/payer-context.js';

const MEDIA_URL_TTL_SEC = 3 * 3600;
const LEASE_MS = 90_000;
const HEARTBEAT_MS = 30_000;
/** Durata (secondi) delle schede di copertina e finale. */
const CARD_COVER_SEC = 4;
const CARD_OUTRO_SEC = 5;
/** Indice oltre ogni slide reale: l'ultima parte include anche le slide "extra" (indici alti). */
const OPEN_END = 1_000_000;

type Step = 'render' | 'summary' | 'lesson' | 'quiz' | 'final_quiz' | 'done';

/**
 * Una "parte" è una lezione video con il suo modulo: nel caso "una sola lezione" ce n'è
 * una che copre tutte le slide; con le sezioni ce n'è una per sezione.
 */
export interface LessonPart {
  id: string;
  title: string;
  /** Intervallo di slide (indici inclusi). L'ultima parte arriva a OPEN_END. */
  from: number;
  to: number;
  /** Avanzamento persistito: ogni passo completato non si ripete dopo un riavvio. */
  videoKey?: string;
  videoDurationSec?: number;
  transcriptKey?: string;
  summaryHtml?: string;
  keyPointsHtml?: string;
  moduleId?: string;
  lessonId?: string;
  /** True quando i blocchi della lezione sono stati scritti (lessonId può esistere prima). */
  lessonReady?: boolean;
  assessmentId?: string;
  /** True quando tutte le domande del quiz sono state salvate. */
  quizReady?: boolean;
  /** Libreria: id del VideoAsset creato per questa parte. */
  videoAssetId?: string;
  /** Durante un rimontaggio: true quando il video di questa parte è stato rifatto e sostituito. */
  remasterDone?: boolean;
}

export interface SlideLessonDoc {
  importId: string;
  courseId: string;
  status: 'running' | 'completed' | 'failed';
  step: Step;
  error?: string;
  layout: SlideVideoLayout;
  /** Posizione di default del cerchio avatar (layout pip) e override per slide (indice → posizione). */
  pipPosition?: PipPosition;
  slidePositions?: Record<string, PipPosition>;
  /** Inquadrature scelte dall'utente per slide (layout dynamic); le altre seguono la regia automatica. */
  slideShots?: Record<string, SlideShot>;
  /** Resa e inquadratura dell'avatar modificate per singole slide. */
  slideLooks?: Record<string, Partial<AvatarLook>>;
  slideFrames?: Record<string, Partial<AvatarFrame>>;
  /** Inquadratura della persona nella clip avatar (punto al centro e zoom). */
  avatarFrame?: Partial<AvatarFrame>;
  /** Resa dell'avatar (dimensione, forma, bordo, ombra, correzione dell'immagine). */
  avatarLook?: Partial<AvatarLook>;
  /** Sottotitoli incisi nel video. Assente nei documenti precedenti, che li avevano: vale true. */
  burnCaptions?: boolean;
  /** Copertina e schermata finale (assenti = nessuna). */
  cover?: SlideCardInput;
  outro?: SlideCardInput;
  /** Brand scelto per colori e logo; senza, nei corsi vale il brand principale del corso. */
  brandId?: string;
  /** Titolo del corso/modulo (modalità "una lezione") o del gruppo di sezioni. */
  moduleTitle: string;
  mode: 'single' | 'sections';
  parts: LessonPart[];
  /** Indice (0-based) della parte in lavorazione. */
  currentPart: number;
  finalAssessmentId?: string;
  finalQuizReady?: boolean;
  /** True durante il rimontaggio dei video con le slide aggiornate (le clip avatar non si rigenerano). */
  remaster?: boolean;
  /**
   * Crediti prenotati per questa esecuzione (wallet di Manager) e consumo reale finora: a fine
   * esecuzione si addebita il reale (montaggio in secondi, riepiloghi, quiz) e si libera il resto.
   */
  billing?: { reservation: Reservation; renderedSec: number; summaries: number; quizzes: number };
  createdAt: string;
  updatedAt: string;
  owner?: string;
  leaseUntil?: number;
}

/** Modifiche in attesa sul video da slide: clip da rifare e rimontaggio, con il costo complessivo. */
export interface SlideChangesView {
  billed: boolean;
  /** Clip da rigenerare perché copioni o pronuncia sono cambiati dopo la generazione. */
  clips: { slides: number; minutes: number; credits: number | null; indexes: number[] };
  /** Montaggio del video (necessario dopo nuove clip). */
  render: { minutes: number; credits: number | null };
  /** Slide escluse dopo la generazione: le loro clip vanno tolte dal video. */
  removed: number;
  /** Le clip sono più recenti dell'ultimo montaggio. */
  outdated: boolean;
  /** C'è qualcosa da applicare. */
  pending: boolean;
  /** Cosa sta girando adesso, se qualcosa. */
  running: 'clips' | 'lesson' | null;
  /** Totale massimo in crediti (null se manca un prezzo). */
  total: number | null;
}

export interface SlideLessonView {
  importId: string;
  courseId: string;
  status: SlideLessonDoc['status'];
  step: Step;
  error?: string;
  layout: SlideVideoLayout;
  pipPosition: PipPosition;
  slidePositions: Record<string, PipPosition>;
  slideShots: Record<string, SlideShot>;
  slideLooks: Record<string, Partial<AvatarLook>>;
  slideFrames: Record<string, Partial<AvatarFrame>>;
  avatarFrame: Partial<AvatarFrame>;
  avatarLook: Partial<AvatarLook>;
  burnCaptions: boolean;
  cover?: SlideCardInput;
  outro?: SlideCardInput;
  brandId?: string;
  moduleTitle: string;
  mode: SlideLessonDoc['mode'];
  remaster: boolean;
  /** Ultimo salvataggio del montaggio: a lavoro concluso coincide con la fine dell'ultimo (ri)montaggio. */
  updatedAt: string;
  currentPart: number;
  parts: Array<{ id: string; title: string; done: boolean; moduleId?: string; lessonId?: string; videoAssetId?: string }>;
  /** Primo modulo/lezione creati (compatibilità con la modalità "una lezione"). */
  moduleId?: string;
  lessonId?: string;
}

export interface SectionInput {
  title: string;
  /** Prima slide della sezione (1-based). */
  from: number;
}

const SUMMARY_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string', description: 'Riepilogo scritto in HTML semplice (<p>, <ul>, <li>, <strong>).' },
    keyPoints: { type: 'array', items: { type: 'string' }, description: 'Da 4 a 7 punti chiave, una frase ciascuno.' },
  },
  required: ['summary', 'keyPoints'],
  additionalProperties: false,
} as const;

const SECTIONS_SCHEMA = {
  type: 'object',
  properties: {
    sections: {
      type: 'array',
      items: {
        type: 'object',
        properties: { title: { type: 'string' }, startIndex: { type: 'integer' } },
        required: ['title', 'startIndex'],
      },
    },
  },
  required: ['sections'],
  additionalProperties: false,
} as const;

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Fase finale della pipeline "slide + avatar": monta il video (Remotion), scrive
 * riepilogo e quiz a partire dai copioni approvati e crea modulo + lezione
 * video-first con trascrizione. Può creare UNA lezione con tutte le slide oppure UN
 * MODULO PER SEZIONE (un video, un riepilogo e un quiz per sezione, più un quiz
 * finale). Lo stato (con i passi già completati) vive in `lesson.json` accanto
 * all'import: dopo un riavvio si riprende dal passo successivo senza rifare render
 * o chiamate LLM già fatte.
 */
@Injectable()
export class SlideLessonService {
  private readonly logger = new Logger(SlideLessonService.name);
  private readonly instanceId = randomUUID();
  private readonly active = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly slides: SlidesService,
    private readonly scripts: SlideScriptsService,
    private readonly clips: SlideClipsService,
    private readonly modules: ModulesService,
    private readonly meter: UsageMeterService,
    private readonly billing: BillingService,
    private readonly config: ConfigService<AppConfig, true>,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    @Inject(LLM_PROVIDER) private readonly llm: LLMProvider,
  ) {}

  private docKey(tenantId: string, courseId: string, importId: string): string {
    return `media/${tenantId}/${courseId}/slides/${importId}/lesson.json`;
  }
  private runKey(tenantId: string, importId: string): string {
    return `${tenantId}:${importId}`;
  }
  private prefix(tenantId: string, doc: { courseId: string; importId: string }): string {
    return `media/${tenantId}/${doc.courseId}/slides/${doc.importId}`;
  }

  // --- Sezioni ---------------------------------------------------------------

  /** Propone la divisione in sezioni (titoli e slide di inizio) leggendo il testo delle slide. */
  async proposeSections(tenantId: string, courseId: string, importId: string): Promise<SectionInput[]> {
    // Una proposta di sezioni è una piccola operazione di testo (`text_light`).
    return this.billing.run(tenantId, `kscorm:slide-sections:${importId}:${randomUUID()}`, [{ feature: 'text_light', units: 1 }], async () => ({
      result: await this.proposeSectionsUnbilled(tenantId, courseId, importId),
    }), { courseId: meterCourseId(courseId) ?? undefined });
  }

  private async proposeSectionsUnbilled(tenantId: string, courseId: string, importId: string): Promise<SectionInput[]> {
    const manifest = await this.slides.loadManifest(tenantId, courseId, importId);
    const language = await this.courseLanguage(tenantId, courseId, importId);
    // Un deck molto lungo non entra in un solo prompt: oltre un tetto si descrive meno testo per slide (gli indici restano tutti).
    const perSlide = manifest.slides.length > 150 ? 60 : 160;
    const deck = manifest.slides
      .map((s) => `Slide ${s.index}: ${s.text.replace(/\s+/g, ' ').trim().slice(0, perSlide) || '(solo grafica)'}`)
      .join('\n');
    const result = await generateJson(this.llm, {
      system: systemPrompt(),
      messages: [
        {
          role: 'user',
          content: [
            `Lingua dei titoli: ${language}.`,
            'Dividi questa presentazione in SEZIONI tematiche coerenti, ciascuna destinata a diventare un modulo di corso con un video.',
            'Se ci sono slide divisorie o titoli di capitolo ("Introduction 1", "Abuse 2"…), usale come confini. Di norma 2-8 sezioni, ciascuna con almeno 3 slide quando possibile.',
            'Per ogni sezione dai un titolo breve e l\'indice della sua PRIMA slide. La prima sezione parte dalla slide 1; gli indici sono crescenti.',
            '',
            deck,
          ].join('\n'),
        },
      ],
      schema: SECTIONS_SCHEMA as unknown as Record<string, unknown>,
      temperature: 0.2,
      maxTokens: 1500,
    });
    await this.recordLlm(tenantId, courseId, importId, result, 'slide_sections');
    const parsed = JSON.parse(result.text) as { sections?: Array<{ title?: string; startIndex?: number }> };
    const max = manifest.slides.length;
    const out: SectionInput[] = [];
    for (const s of parsed.sections ?? []) {
      const from = Number(s.startIndex);
      const title = (s.title ?? '').trim();
      if (!title || !Number.isInteger(from) || from < 1 || from > max) continue;
      if (out.length > 0 && from <= out[out.length - 1]!.from) continue;
      out.push({ title, from });
    }
    if (out.length === 0) return [{ title: 'Sezione 1', from: 1 }];
    out[0]!.from = 1;
    return out;
  }

  /**
   * Preventivo massimo del video prima dei copioni, dal numero di slide e dai limiti di parole dei
   * copioni (SLIDE_SCRIPT_CAPS): copioni, clip avatar (con il margine che si prenota), montaggio e,
   * in un corso, riepiloghi e quiz. Sezioni: fino a SLIDE_SCRIPT_CAPS.maxSections parti.
   */
  async estimateImport(
    tenantId: string,
    courseId: string,
    importId: string,
    q: { engine?: string; avatarType?: string; sections?: boolean },
  ): Promise<SlideImportEstimateView> {
    const manifest = await this.slides.loadManifest(tenantId, courseId, importId);
    const n = manifest.slides.length;
    const engine = (q.engine || this.config.get('heygen', { infer: true }).engine || 'avatar_iii').toLowerCase();
    const type = q.avatarType ?? 'photo';
    const course = !isLibrary(courseId);
    const parts = q.sections ? Math.min(SLIDE_SCRIPT_CAPS.maxSections, Math.max(1, Math.ceil(n / 3))) : 1;
    // Da video: la voce non supera la durata dei video; i copioni si pagano solo se li scrive l'AI.
    const videos = manifest.kind === 'videos';
    const videoSec = manifest.slides.reduce((t, x) => t + (x.video ? videoDurationSec(x.video) : 0), 0);
    const aiScripts = manifest.slides.filter((x) => x.video && x.video.mode !== 'manual').length;
    // Trascrizione del parlato: una volta per file, al minuto intero, solo per i file che la richiedono.
    const transcribeFiles = new Map<string, number>();
    for (const x of manifest.slides) {
      if (x.video?.transcribe && x.video.mode !== 'manual') transcribeFiles.set(x.video.key, x.video.fileDurationSec);
    }
    const transcribeMin = [...transcribeFiles.values()].reduce((t, sec) => t + Math.max(1, Math.ceil(sec / 60)), 0);
    const build = (knowledge: boolean) => {
      const words =
        n * (knowledge ? SLIDE_SCRIPT_CAPS.knowledgeMaxWords : SLIDE_SCRIPT_CAPS.slidesOnlyMaxWords) +
        (knowledge ? SLIDE_SCRIPT_CAPS.extraSlides * SLIDE_SCRIPT_CAPS.extraMaxWords : 0);
      const speechMin = videos ? (videoSec * (1 + VIDEO_SCRIPT.speedTolerance)) / 60 : words / SLIDE_SCRIPT_CAPS.wordsPerSec / 60;
      const clipsMin = Math.ceil(speechMin * ESTIMATE_MARGIN * 10) / 10;
      const renderMin = speechMin + (parts * (CARD_COVER_SEC + CARD_OUTRO_SEC)) / 60;
      const lines = [
        videos
          ? { kind: 'scripts' as const, quantity: aiScripts, credits: aiScripts > 0 ? this.billing.quote([{ feature: 'text_light', units: aiScripts }]) : { priced: true, total: 0 } }
          : { kind: 'scripts' as const, quantity: 1, credits: this.billing.quote([{ feature: 'text_standard', units: 1 }]) },
        ...(transcribeMin > 0
          ? [{ kind: 'transcription' as const, quantity: transcribeMin, credits: this.billing.quote([{ feature: 'video_transcription', units: transcribeMin }]) }]
          : []),
        ...(q.sections ? [{ kind: 'sections' as const, quantity: 1, credits: this.billing.quote([{ feature: 'text_light', units: 1 }]) }] : []),
        { kind: 'clips' as const, quantity: clipsMin, credits: this.billing.quote([{ feature: avatarFeature(engine, type), units: clipsMin }]) },
        { kind: 'render' as const, quantity: renderMin, credits: this.billing.quote([{ feature: 'video_render', units: renderMin }]) },
        ...(course
          ? [
              { kind: 'summaries' as const, quantity: parts, credits: this.billing.quote([{ feature: 'text_light', units: parts }]) },
              {
                kind: 'quizzes' as const,
                quantity: parts + (q.sections && parts > 1 ? 1 : 0),
                credits: this.billing.quote([{ feature: 'text_standard', units: parts + (q.sections && parts > 1 ? 1 : 0) }]),
              },
            ]
          : []),
      ].map((l) => ({ ...l, quantity: Math.round(l.quantity * 10) / 10, credits: l.credits.priced ? l.credits.total : null }));
      return {
        minutes: Math.round(speechMin * 10) / 10,
        lines,
        total: lines.reduce((t, l) => t + (l.credits ?? 0), 0),
        priced: lines.every((l) => l.credits !== null),
      };
    };
    return { billed: await this.billing.isBilled(tenantId), slides: n, slidesOnly: build(false), withKnowledge: build(true) };
  }

  /**
   * Da video: come combaciano video e voce per ogni elemento, con le clip generate. Entro la
   * tolleranza il video cambia appena velocità; oltre si ferma sull'ultimo fotogramma o si taglia.
   */
  async videoTimings(
    tenantId: string,
    courseId: string,
    importId: string,
  ): Promise<Array<{ index: number; videoSec: number; voiceSec: number; mode: 'match' | 'speed' | 'freeze' | 'cut'; rate: number }>> {
    const manifest = await this.slides.loadManifest(tenantId, courseId, importId);
    if (manifest.kind !== 'videos') return [];
    const clips = await this.clips.status(tenantId, courseId, importId);
    const out: Array<{ index: number; videoSec: number; voiceSec: number; mode: 'match' | 'speed' | 'freeze' | 'cut'; rate: number }> = [];
    for (const c of clips?.clips ?? []) {
      const v = manifest.slides.find((x) => x.index === c.index)?.video;
      if (!v || c.state !== 'completed' || !c.durationSec) continue;
      const videoSec = videoDurationSec(v);
      const t = videoTiming(videoSec, c.durationSec);
      out.push({ index: c.index, videoSec, voiceSec: Math.round(c.durationSec * 10) / 10, mode: t.mode, rate: t.rate });
    }
    return out;
  }

  /**
   * Modifiche da applicare al video già creato: clip da rigenerare (copioni o pronuncia cambiati) e
   * rimontaggio. Un solo preventivo per tutto, così le correzioni si fanno in blocco.
   */
  async changes(tenantId: string, courseId: string, importId: string): Promise<SlideChangesView> {
    const [clipsView, doc, billed] = await Promise.all([
      this.clips.status(tenantId, courseId, importId),
      this.load(tenantId, courseId, importId),
      this.billing.isBilled(tenantId),
    ]);
    const empty: SlideChangesView = {
      billed,
      clips: { slides: 0, minutes: 0, credits: 0, indexes: [] },
      render: { minutes: 0, credits: 0 },
      removed: 0,
      outdated: false,
      pending: false,
      running: null,
      total: 0,
    };
    if (!clipsView || !doc || doc.status === 'failed') return empty;
    const running = clipsView.status === 'running' ? 'clips' : doc.status === 'running' ? 'lesson' : null;
    if (running || doc.status !== 'completed' || clipsView.status !== 'completed') return { ...empty, running };
    const est = await this.clips.estimate(tenantId, courseId, importId, clipsView.engine, clipsView.avatarType as never);
    const manifestNow = await this.slides.loadManifest(tenantId, courseId, importId);
    // Cambi di tratto fatti dopo l'ultimo montaggio contano come modifiche da applicare.
    const outdated = Boolean(
      (clipsView.updatedAt && doc.updatedAt && clipsView.updatedAt > doc.updatedAt) || (manifestNow.editedAt && doc.updatedAt && manifestNow.editedAt > doc.updatedAt),
    );
    const scriptsDoc = await this.scripts.get(tenantId, courseId, importId);
    const skipped = new Set((scriptsDoc?.slides ?? []).filter((x) => x.skip).map((x) => x.index));
    const removed = clipsView.clips.filter((c) => skipped.has(c.index)).length;
    const pending = est.slides > 0 || outdated || removed > 0;
    if (!pending) return empty;
    const feature = avatarFeature(clipsView.engine, clipsView.avatarType);
    const clipUnits = Math.ceil(est.minutes * ESTIMATE_MARGIN * 10) / 10;
    const clipQuote = est.slides > 0 ? this.billing.quote([{ feature, units: clipUnits }]) : null;
    const cards = (doc.cover ? CARD_COVER_SEC : 0) + (doc.outro ? CARD_OUTRO_SEC : 0);
    const renderMin = Math.round(((clipsView.totalDurationSec + cards * doc.parts.length) / 60) * 10) / 10;
    const renderQuote = this.billing.quote([{ feature: 'video_render', units: renderMin }]);
    const clipsCredits = clipQuote ? (clipQuote.priced ? clipQuote.total : null) : 0;
    const renderCredits = renderQuote.priced ? renderQuote.total : null;
    return {
      billed,
      clips: { slides: est.slides, minutes: est.minutes, credits: clipsCredits, indexes: est.indexes },
      render: { minutes: renderMin, credits: renderCredits },
      removed,
      outdated,
      pending: true,
      running: null,
      total: clipsCredits === null || renderCredits === null ? null : clipsCredits + renderCredits,
    };
  }

  /**
   * Nuovo assetto dei capitoli dopo la generazione: ordine, eliminazioni, divisioni e duplicati.
   * Rinumera in blocco manifest, copioni, clip e regia per capitolo; le clip dei capitoli mantenuti
   * restano, i capitoli nuovi partono senza copione. Il video va poi rimontato (barra delle modifiche).
   */
  async arrangeChapters(tenantId: string, courseId: string, importId: string, items: ChapterLayoutItem[]): Promise<SlideImportView> {
    const doc = await this.load(tenantId, courseId, importId);
    if (doc?.status === 'running' && (doc.leaseUntil ?? 0) > Date.now()) throw new ConflictException('Montaggio in corso: riprova a fine lavoro.');
    const clipsNow = await this.clips.status(tenantId, courseId, importId);
    if (clipsNow?.status === 'running') throw new ConflictException('Clip in generazione: riprova a fine lavoro.');
    if (!(await this.scripts.get(tenantId, courseId, importId))) {
      throw new ConflictException('I copioni non sono ancora stati generati: usa l\u2019elenco dei video del passo precedente.');
    }
    const { manifest, plan } = await this.slides.planChapters(tenantId, courseId, importId, items);

    // Sezioni: ognuna deve restare un blocco contiguo, nello stesso ordine.
    let parts = doc?.parts;
    if (doc && parts && parts.length > 1) {
      let prevEnd = 0;
      parts = parts.map((p, n) => {
        const members = plan.filter((x) => x.origin >= p.from && x.origin <= p.to).map((x) => x.index);
        if (members.length === 0) throw new ConflictException(`La sezione «${p.title}» rimarrebbe senza capitoli: sposta o elimina le sezioni dal montaggio.`);
        const from = Math.min(...members);
        const end = Math.max(...members);
        if (end - from + 1 !== members.length || from !== prevEnd + 1) {
          throw new ConflictException('Il video è diviso in sezioni: sposta i capitoli solo dentro la loro sezione.');
        }
        prevEnd = end;
        return { ...p, from, to: n === doc.parts.length - 1 && p.to >= OPEN_END ? OPEN_END : end };
      });
    }
    const remapKeys = <T,>(rec: Record<string, T> | undefined): Record<string, T> => {
      const out: Record<string, T> = {};
      for (const p of plan) {
        const v = rec?.[String(p.origin)];
        if (v !== undefined) out[String(p.index)] = v;
      }
      return out;
    };

    // Scrittura: copioni, montaggio, clip (per ultime: così risultano più recenti del montaggio) e manifest.
    await this.scripts.remap(tenantId, courseId, importId, plan);
    if (doc) {
      const next: SlideLessonDoc = {
        ...doc,
        parts: parts ?? doc.parts,
        slidePositions: remapKeys(doc.slidePositions),
        slideShots: remapKeys(doc.slideShots),
        slideLooks: remapKeys(doc.slideLooks),
        slideFrames: remapKeys(doc.slideFrames),
      };
      if (!parts && doc.parts.length === 1) next.parts = [{ ...doc.parts[0]!, from: 1, to: OPEN_END }];
      await this.save(tenantId, next, false);
    }
    await this.clips.remap(
      tenantId,
      courseId,
      importId,
      plan.filter((p) => !p.copy).map((p) => ({ old: p.origin, new: p.index })),
    );
    return this.slides.saveChapters(tenantId, manifest);
  }

  /** Cambia il tratto di un capitolo dopo la generazione e ritara la durata del suo copione. */
  async trimChapter(
    tenantId: string,
    courseId: string,
    importId: string,
    index: number,
    trim: { start: number; end: number } | null,
  ): Promise<SlideImportView> {
    const running = await this.load(tenantId, courseId, importId);
    if (running?.status === 'running' && (running.leaseUntil ?? 0) > Date.now()) throw new ConflictException('Montaggio in corso: riprova a fine lavoro.');
    const { view, durationSec } = await this.slides.trimChapter(tenantId, courseId, importId, index, trim);
    await this.scripts.retarget(tenantId, courseId, importId, index, durationSec);
    return view;
  }

  /**
   * Applica in blocco le modifiche: rigenera solo le clip cambiate e poi rimonta il video. Le clip
   * partono subito (errori di crediti o budget tornano all'utente); il rimontaggio segue sul server
   * appena le clip sono pronte, anche se l'utente lascia la pagina.
   */
  async applyChanges(tenantId: string, courseId: string, importId: string): Promise<SlideChangesView> {
    const ch = await this.changes(tenantId, courseId, importId);
    if (ch.running) throw new ConflictException('Un\u2019operazione è già in corso su questo video.');
    if (!ch.pending) throw new ConflictException('Non ci sono modifiche da applicare.');
    if (ch.clips.slides > 0 || ch.removed > 0) {
      const v = (await this.clips.status(tenantId, courseId, importId))!;
      await this.clips.start(tenantId, courseId, importId, {
        avatarId: v.avatarId,
        avatarType: v.avatarType as 'photo' | 'studio' | 'digital_twin',
        engine: v.engine as 'avatar_iii' | 'avatar_iv' | 'avatar_v',
        ...(v.voiceId ? { voiceId: v.voiceId } : {}),
      });
      // Il rimontaggio parte quando le nuove clip sono pronte (lavoro in background, con lo stesso pagatore).
      void runWithPayer(currentPayer(), async () => {
        const end = Date.now() + 60 * 60_000;
        while (Date.now() < end) {
          await new Promise<void>((r) => setTimeout(r, 5000));
          const c = await this.clips.status(tenantId, courseId, importId);
          if (!c || c.status === 'running') continue;
          if (c.status === 'completed') await this.remaster(tenantId, courseId, importId, {});
          return;
        }
      }).catch((err) => this.logger.warn(`Rimontaggio dopo le nuove clip non riuscito (import ${importId}): ${errMsg(err)}`));
    } else {
      await this.remaster(tenantId, courseId, importId, {});
    }
    return this.changes(tenantId, courseId, importId);
  }

  // --- Avvio e stato -----------------------------------------------------------

  async start(
    tenantId: string,
    courseId: string,
    importId: string,
    input: {
      layout?: SlideVideoLayout;
      moduleTitle?: string;
      sections?: SectionInput[];
      pipPosition?: PipPosition;
      slidePositions?: Record<string, PipPosition>;
      slideShots?: Record<string, SlideShot>;
      slideLooks?: Record<string, Partial<AvatarLook>>;
      slideFrames?: Record<string, Partial<AvatarFrame>>;
      burnCaptions?: boolean;
      avatarFrame?: Partial<AvatarFrame>;
      avatarLook?: Partial<AvatarLook>;
      cover?: SlideCardInput;
      outro?: SlideCardInput;
      brandId?: string;
    },
  ): Promise<SlideLessonView> {
    await this.validateCards(tenantId, courseId, importId, input.cover, input.outro, input.brandId);
    const clipsView = await this.clips.status(tenantId, courseId, importId);
    if (!clipsView || clipsView.status !== 'completed') {
      throw new ConflictException('Le clip avatar non sono tutte pronte.');
    }
    const existing = await this.load(tenantId, courseId, importId);
    if (existing?.status === 'running' && (existing.leaseUntil ?? 0) > Date.now()) {
      throw new ConflictException('Montaggio già in corso.');
    }
    if (existing?.status === 'completed') {
      throw new ConflictException('La lezione è già stata creata da questo import.');
    }

    const now = new Date().toISOString();
    let doc: SlideLessonDoc;
    if (existing) {
      // Dopo un fallimento si riprende dal passo interrotto, mantenendo scelte e risultati.
      doc = { ...existing, status: 'running', error: undefined, updatedAt: now };
    } else {
      const moduleTitle = (input.moduleTitle ?? '').trim() || 'Video-lezione';
      const sections = input.sections && input.sections.length > 0 ? input.sections : null;
      const parts = sections
        ? this.partsFromSections(sections, clipsView.clips.map((c) => c.index))
        : [{ id: randomUUID().slice(0, 8), title: moduleTitle, from: 1, to: OPEN_END }];
      doc = {
        importId,
        courseId,
        status: 'running',
        step: 'render',
        layout: input.layout ?? 'split',
        pipPosition: input.pipPosition ?? 'bottom-right',
        slidePositions: input.slidePositions ?? {},
        slideShots: input.slideShots ?? {},
        slideLooks: input.slideLooks ?? {},
        slideFrames: input.slideFrames ?? {},
        avatarFrame: input.avatarFrame ?? {},
        avatarLook: input.avatarLook ?? {},
        burnCaptions: input.burnCaptions ?? false,
        cover: input.cover,
        outro: input.outro,
        brandId: input.brandId,
        moduleTitle,
        mode: sections ? 'sections' : 'single',
        parts,
        currentPart: 0,
        createdAt: now,
        updatedAt: now,
      };
    }
    doc.billing = await this.reserveLesson(tenantId, doc, clipsView.clips, 'build');
    await this.save(tenantId, doc);
    this.launch(tenantId, courseId, importId);
    return this.view(doc);
  }

  /** Valida le sezioni e ne calcola gli intervalli; ogni sezione deve avere almeno una clip. */
  private partsFromSections(sections: SectionInput[], clipIndexes: number[]): LessonPart[] {
    const sorted = [...sections].sort((a, b) => a.from - b.from);
    if (sorted[0]!.from !== 1) throw new BadRequestException('La prima sezione deve iniziare dalla slide 1');
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i]!.from <= sorted[i - 1]!.from) throw new BadRequestException('Le sezioni devono avere slide di inizio diverse');
    }
    return sorted.map((s, i) => {
      const to = i < sorted.length - 1 ? sorted[i + 1]!.from - 1 : OPEN_END;
      if (!clipIndexes.some((n) => n >= s.from && n <= to)) {
        throw new BadRequestException(`La sezione «${s.title}» non contiene slide incluse nel video`);
      }
      return { id: randomUUID().slice(0, 8), title: s.title.trim() || `Sezione ${i + 1}`, from: s.from, to };
    });
  }

  /**
   * Rifà i video delle lezioni già create con le immagini delle slide ATTUALI (dopo
   * `replacePdf`), riusando le clip avatar: nessun costo HeyGen, solo il montaggio. Sostituisce
   * il video nel blocco esistente di ogni lezione senza toccare trascrizione, riepilogo e quiz.
   */
  async remaster(
    tenantId: string,
    courseId: string,
    importId: string,
    input: {
      layout?: SlideVideoLayout;
      pipPosition?: PipPosition;
      slidePositions?: Record<string, PipPosition>;
      slideShots?: Record<string, SlideShot>;
      slideLooks?: Record<string, Partial<AvatarLook>>;
      slideFrames?: Record<string, Partial<AvatarFrame>>;
      burnCaptions?: boolean;
      avatarFrame?: Partial<AvatarFrame>;
      avatarLook?: Partial<AvatarLook>;
      /** `null` toglie la scheda; `undefined` lascia quella attuale. */
      cover?: SlideCardInput | null;
      outro?: SlideCardInput | null;
      brandId?: string | null;
    } = {},
  ): Promise<SlideLessonView> {
    await this.validateCards(tenantId, courseId, importId, input.cover ?? undefined, input.outro ?? undefined, input.brandId ?? undefined);
    const existing = await this.load(tenantId, courseId, importId);
    if (!existing || existing.status !== 'completed') {
      throw new ConflictException('Non c\'è una lezione completata da aggiornare.');
    }
    const clipsNow = await this.clips.status(tenantId, courseId, importId);
    if (!clipsNow || clipsNow.status !== 'completed') {
      throw new ConflictException('Le clip avatar non sono tutte pronte: attendi la fine della generazione.');
    }
    const doc: SlideLessonDoc = {
      ...existing,
      status: 'running',
      step: 'render',
      error: undefined,
      remaster: true,
      layout: input.layout ?? existing.layout,
      pipPosition: input.pipPosition ?? existing.pipPosition ?? 'bottom-right',
      slidePositions: input.slidePositions ?? existing.slidePositions ?? {},
      slideShots: input.slideShots ?? existing.slideShots ?? {},
      slideLooks: input.slideLooks ?? existing.slideLooks ?? {},
      slideFrames: input.slideFrames ?? existing.slideFrames ?? {},
      avatarFrame: input.avatarFrame ?? existing.avatarFrame ?? {},
      avatarLook: input.avatarLook ?? existing.avatarLook ?? {},
      burnCaptions: input.burnCaptions ?? existing.burnCaptions ?? true,
      cover: input.cover === undefined ? existing.cover : (input.cover ?? undefined),
      outro: input.outro === undefined ? existing.outro : (input.outro ?? undefined),
      brandId: input.brandId === undefined ? existing.brandId : (input.brandId ?? undefined),
      currentPart: 0,
      parts: existing.parts.map((p) => ({ ...p, remasterDone: false })),
      updatedAt: new Date().toISOString(),
    };
    doc.billing = await this.reserveLesson(tenantId, doc, clipsNow.clips, 'remaster');
    await this.save(tenantId, doc);
    this.launch(tenantId, courseId, importId);
    return this.view(doc);
  }

  async status(tenantId: string, courseId: string, importId: string): Promise<SlideLessonView | null> {
    await this.slides.loadManifest(tenantId, courseId, importId);
    const doc = await this.load(tenantId, courseId, importId);
    if (!doc) return null;
    if (
      doc.status === 'running' &&
      !this.active.has(this.runKey(tenantId, importId)) &&
      (doc.leaseUntil ?? 0) <= Date.now()
    ) {
      this.logger.log(`Ripresa montaggio orfano (import ${importId})`);
      this.launch(tenantId, courseId, importId);
    }
    return this.view(doc);
  }

  private launch(tenantId: string, courseId: string, importId: string): void {
    const key = this.runKey(tenantId, importId);
    if (this.active.has(key)) return;
    this.active.add(key);
    void this.run(tenantId, courseId, importId)
      .catch((err) => this.logger.error(`Montaggio fallito (import ${importId}): ${errMsg(err)}`))
      .finally(() => this.active.delete(key));
  }

  private async run(tenantId: string, courseId: string, importId: string): Promise<void> {
    const doc = await this.load(tenantId, courseId, importId);
    if (!doc || doc.status !== 'running') return;
    const heartbeat = setInterval(() => void this.save(tenantId, doc).catch(() => undefined), HEARTBEAT_MS);
    try {
      if (doc.remaster) {
        for (let i = 0; i < doc.parts.length; i++) {
          const part = doc.parts[i]!;
          if (part.remasterDone) continue;
          doc.currentPart = i;
          part.videoKey = undefined;
          await this.stepRender(tenantId, doc, part);
          if (isLibrary(doc.courseId)) await this.updateLibraryVideo(tenantId, part);
          else await this.swapVideo(tenantId, doc, part);
          part.remasterDone = true;
          await this.save(tenantId, doc);
        }
        doc.remaster = false;
        doc.step = 'done';
        doc.status = 'completed';
        doc.owner = undefined;
        doc.leaseUntil = undefined;
        await this.save(tenantId, doc, false);
        this.logger.log(`Video rimontati con le slide aggiornate (import ${importId}, ${doc.parts.length} parti)`);
        return;
      }
      if (isLibrary(courseId)) {
        // Libreria: nessun corso, quindi niente riepilogo, lezioni e quiz. Ogni parte diventa un
        // video riutilizzabile con la sua trascrizione; riepilogo e quiz si creano nel corso.
        for (let i = 0; i < doc.parts.length; i++) {
          doc.currentPart = i;
          const part = doc.parts[i]!;
          if (!part.videoKey) await this.stepRender(tenantId, doc, part);
          if (!part.videoAssetId) await this.createLibraryVideo(tenantId, doc, part);
        }
        doc.step = 'done';
        doc.status = 'completed';
        doc.owner = undefined;
        doc.leaseUntil = undefined;
        await this.save(tenantId, doc, false);
        this.logger.log(`Video da slide salvati in libreria (import ${importId}, ${doc.parts.length} video)`);
        return;
      }
      for (let i = 0; i < doc.parts.length; i++) {
        doc.currentPart = i;
        const part = doc.parts[i]!;
        const isLast = i === doc.parts.length - 1;
        if (!part.videoKey) await this.stepRender(tenantId, doc, part);
        if (!part.summaryHtml) await this.stepSummary(tenantId, doc, part);
        if (!part.lessonReady) await this.stepLesson(tenantId, doc, part, isLast);
        if (!part.quizReady) await this.stepQuiz(tenantId, doc, part);
      }
      if (doc.mode === 'sections' && doc.parts.length > 1 && !doc.finalQuizReady) {
        await this.stepFinalQuiz(tenantId, doc);
      }
      doc.step = 'done';
      doc.status = 'completed';
      doc.owner = undefined;
      doc.leaseUntil = undefined;
      await this.save(tenantId, doc, false);
      this.logger.log(`Video-lezione da slide creata (import ${importId}, ${doc.parts.length} parti)`);
    } catch (err) {
      doc.status = 'failed';
      doc.error = friendlyRenderError(errMsg(err));
      this.logger.error(`Montaggio fallito (import ${importId}): ${errMsg(err).slice(0, 2000)}`);
      doc.owner = undefined;
      doc.leaseUntil = undefined;
      await this.save(tenantId, doc, false).catch(() => undefined);
      throw err;
    } finally {
      clearInterval(heartbeat);
      await this.settleLesson(tenantId, doc);
    }
  }

  // --- Passo 1: render ------------------------------------------------------

  private async stepRender(tenantId: string, doc: SlideLessonDoc, part: LessonPart): Promise<void> {
    doc.step = 'render';
    await this.save(tenantId, doc);
    const { courseId, importId } = doc;
    const manifest = await this.slides.loadManifest(tenantId, courseId, importId);
    const clipsView = await this.clips.status(tenantId, courseId, importId);
    if (!clipsView) throw new Error('Clip non trovate');
    const imageByIndex = new Map(manifest.slides.map((s) => [s.index, s.imageKey]));
    const videoByIndex = new Map(manifest.slides.filter((s) => s.video).map((s) => [s.index, s.video!]));
    const scripts = await this.scripts.get(tenantId, courseId, importId);
    const scriptByIndex = new Map((scripts?.slides ?? []).map((s) => [s.index, s.script]));
    const scriptEntry = new Map((scripts?.slides ?? []).map((s) => [s.index, s]));

    const partClips = clipsView.clips
      .filter((c) => c.index >= part.from && c.index <= part.to)
      .sort((a, b) => a.index - b.index);
    if (partClips.length === 0) throw new Error(`Nessuna clip per «${part.title}»`);

    const assembly: AssemblySlide[] = [];
    for (const c of partClips) {
      const imageKey = imageByIndex.get(c.index);
      const extra = scriptEntry.get(c.index)?.extra;
      if ((!imageKey && !extra) || !c.clipKey || !c.durationSec) throw new Error(`Slide ${c.index}: asset mancanti`);
      let srt: string | undefined;
      if (c.srtKey) srt = (await this.storage.getObject(c.srtKey)).toString('utf8');
      assembly.push({
        id: `slide-${c.index}`,
        // Le slide "extra" (argomenti della knowledge narrati) non hanno immagine: le disegna il renderer.
        imageUrl: imageKey ? await this.storage.getSignedUrl(imageKey, { expiresInSec: MEDIA_URL_TTL_SEC }) : undefined,
        textSlide: !imageKey && extra ? { title: extra.title, bullets: extra.bullets } : undefined,
        clipUrl: await this.storage.getSignedUrl(c.clipKey, { expiresInSec: MEDIA_URL_TTL_SEC }),
        durationSec: c.durationSec,
        narration: scriptByIndex.get(c.index),
        srt,
        pipPosition: doc.slidePositions?.[String(c.index)],
        avatarLook: doc.slideLooks?.[String(c.index)],
        avatarFrame: doc.slideFrames?.[String(c.index)],
        ...(videoByIndex.get(c.index)
          ? {
              video: {
                url: await this.storage.getSignedUrl(videoByIndex.get(c.index)!.key, { expiresInSec: MEDIA_URL_TTL_SEC }),
                startSec: videoByIndex.get(c.index)!.trim?.start ?? 0,
                durationSec: videoDurationSec(videoByIndex.get(c.index)!),
                // Audio originale in sottofondo, abbassato sotto la voce dell'avatar (default: muto).
                volume: videoByIndex.get(c.index)!.originalAudio === 'background' ? VIDEO_SCRIPT.backgroundVolume : 0,
              },
            }
          : {}),
      });
    }
    // Layout dinamico: regia automatica (inquadratura + angolo libero) con le scelte dell'utente.
    if (doc.layout === 'dynamic') {
      const direction = await this.direction(tenantId, courseId, importId);
      const auto = new Map(direction.map((d) => [d.index, d]));
      for (const a of assembly) {
        const idx = Number(a.id.replace('slide-', ''));
        const d = auto.get(idx);
        // Un video va a tutto schermo con l'avatar in sovrimpressione (la regia per testo non ha senso).
        a.shot = doc.slideShots?.[String(idx)] ?? (a.video ? 'focus' : (d?.shot ?? 'focus'));
        a.pipPosition = doc.slidePositions?.[String(idx)] ?? d?.corner ?? 'bottom-right';
      }
    }
    const style = await this.brandStyle(tenantId, doc);
    const spec = buildSlideVideoSpec({
      slides: assembly,
      layout: doc.layout,
      pipPosition: doc.pipPosition,
      burnCaptions: doc.burnCaptions ?? true,
      avatarFrame: doc.avatarFrame,
      avatarLook: doc.avatarLook ?? {},
      sectionTitle: part.title,
      theme: style.theme,
      cover: await this.resolveCard(tenantId, doc, doc.cover, 'cover', part.title, style.logoUrl, manifest.slides, clipsView.clips),
      outro: await this.resolveCard(tenantId, doc, doc.outro, 'outro', part.title, style.logoUrl, manifest.slides, clipsView.clips),
    });

    const cfg = this.config.get('cartoonVideo', { infer: true });
    const video = await import('@scorm/video');
    let result: { bytes: Uint8Array; durationSec: number };
    if (cfg.renderMode === 'lambda') {
      if (!cfg.lambdaFunctionName || !cfg.lambdaServeUrl) {
        throw new BadRequestException('Render Lambda non configurato (CARTOON_LAMBDA_*)');
      }
      result = await video.renderSlideVideoOnLambda(spec, {
        region: cfg.lambdaRegion,
        functionName: cfg.lambdaFunctionName,
        serveUrl: cfg.lambdaServeUrl,
      });
    } else {
      result = await video.renderSlideVideo(spec);
    }

    const key = `media/${tenantId}/${courseId}/video/${randomUUID()}.mp4`;
    await this.storage.putObject(key, Buffer.from(result.bytes), { contentType: 'video/mp4' });
    await this.meter.record({
      tenantId,
      courseId: meterCourseId(courseId),
      slideImportId: importId,
      provider: 'BEDROCK_VIDEO',
      model: 'remotion-slide-video',
      unit: 'SECONDS',
      quantity: Math.max(1, Math.ceil(result.durationSec)),
      source: 'slide_video',
      region: 'global',
    });
    // Trascrizione globale pronta per la lezione (stessa timeline del render).
    const timeline = computeSlideTimeline(spec.slides, spec.canvas.fps);
    // Con una copertina le slide iniziano dopo di lei: la trascrizione segue lo stesso ritardo.
    const offsetSec = slideVideoSegments(spec, spec.canvas.fps).offsetSec;
    const cues = globalCues(spec.slides, timeline).map((c) => ({ ...c, start: c.start + offsetSec, end: c.end + offsetSec }));
    part.transcriptKey = `${this.prefix(tenantId, doc)}/transcript-${part.id}.json`;
    await this.storage.putObject(
      part.transcriptKey,
      Buffer.from(JSON.stringify(cues)),
      { contentType: 'application/json' },
    );
    part.videoKey = key;
    part.videoDurationSec = result.durationSec;
    if (doc.billing) doc.billing.renderedSec += result.durationSec;
    await this.save(tenantId, doc);
  }

  /**
   * Prenota i crediti del lavoro che sta per partire: montaggio (minuti di video, copertina e
   * finale compresi) e, per un corso, riepilogo e quiz delle parti ancora da fare. Null se
   * l'azienda non è addebitata o non c'è nulla da fare.
   */
  private async reserveLesson(
    tenantId: string,
    doc: SlideLessonDoc,
    clips: Array<{ index: number; durationSec?: number }>,
    mode: 'build' | 'remaster',
  ): Promise<SlideLessonDoc['billing']> {
    const course = !isLibrary(doc.courseId);
    let renderSec = 0;
    let summaries = 0;
    let quizzes = 0;
    for (const p of doc.parts) {
      if (mode === 'remaster' || !p.videoKey) {
        const sec = clips
          .filter((c) => c.index >= p.from && c.index <= p.to)
          .reduce((n, c) => n + (c.durationSec ?? 0), 0);
        renderSec += sec + (doc.cover ? CARD_COVER_SEC : 0) + (doc.outro ? CARD_OUTRO_SEC : 0);
      }
      if (mode === 'build' && course) {
        if (!p.summaryHtml) summaries += 1;
        if (!p.quizReady) quizzes += 1;
      }
    }
    if (mode === 'build' && course && doc.mode === 'sections' && doc.parts.length > 1 && !doc.finalQuizReady) quizzes += 1;
    const reservation = await this.billing.reserve(tenantId, `kscorm:slide-lesson:${doc.importId}:${randomUUID()}`, [
      { feature: 'video_render', units: renderSec / 60 },
      { feature: 'text_light', units: summaries },
      { feature: 'text_standard', units: quizzes },
    ], { courseId: meterCourseId(doc.courseId) ?? undefined });
    return reservation ? { reservation, renderedSec: 0, summaries: 0, quizzes: 0 } : undefined;
  }

  /** Addebita il consumo reale del lavoro (montaggi, riepiloghi, quiz fatti) e libera il resto. */
  private async settleLesson(tenantId: string, doc: SlideLessonDoc): Promise<void> {
    const b = doc.billing;
    if (!b) return;
    doc.billing = undefined;
    await this.billing.settle(tenantId, b.reservation, {
      video_render: b.renderedSec / 60,
      text_light: b.summaries,
      text_standard: b.quizzes,
    });
    await this.save(tenantId, doc, false).catch(() => undefined);
  }

  /**
   * Regia automatica delle slide incluse (inquadratura + angolo libero), con cache su
   * storage invalidata quando cambiano le slide (es. dopo «Sostituisci con PDF aggiornato»).
   */
  async direction(tenantId: string, courseId: string, importId: string): Promise<SlideDirection[]> {
    const manifest = await this.slides.loadManifest(tenantId, courseId, importId);
    const clipsView = await this.clips.status(tenantId, courseId, importId);
    const scripts = await this.scripts.get(tenantId, courseId, importId);
    const included = (clipsView?.clips ?? []).map((c) => c.index).sort((a, b) => a - b);
    const sig = createHash('sha1')
      .update(JSON.stringify([manifest.filename, manifest.slides.map((x) => x.text), included, 'v1']))
      .digest('hex');
    const cacheKey = `${this.prefix(tenantId, { courseId, importId })}/direction.json`;
    if (await this.storage.exists(cacheKey)) {
      const cached = JSON.parse((await this.storage.getObject(cacheKey)).toString('utf8')) as { sig: string; items: SlideDirection[] };
      if (cached.sig === sig) return cached.items;
    }
    const byIndex = new Map(manifest.slides.map((x) => [x.index, x]));
    const extra = new Map((scripts?.slides ?? []).filter((x) => x.extra).map((x) => [x.index, x.extra!]));
    // Le parti (sezioni) iniziano e finiscono con il presentatore: la regia si calcola per parte.
    const doc = await this.load(tenantId, courseId, importId);
    const parts = doc?.parts?.length ? doc.parts : [{ from: 1, to: OPEN_END }];
    const items: SlideDirection[] = [];
    for (const part of parts) {
      const inputs = [];
      for (const idx of included.filter((n) => n >= part.from && n <= part.to)) {
        const m = byIndex.get(idx);
        const e = extra.get(idx);
        inputs.push({
          index: idx,
          text: m?.text ?? (e ? [e.title, ...e.bullets].join('\n') : ''),
          png: m && m.imageKey.endsWith('.png') ? await this.storage.getObject(m.imageKey) : undefined,
          extra: !m && Boolean(e),
        });
      }
      items.push(...autoDirection(inputs));
    }
    await this.storage.putObject(cacheKey, Buffer.from(JSON.stringify({ sig, items })), { contentType: 'application/json' });
    return items;
  }

  /**
   * Colori e logo del video: brand scelto dall'utente oppure, per un corso, il suo brand
   * principale (sfondo scuro, accento del brand). Senza brand restano i colori di default.
   */
  private async brandStyle(tenantId: string, doc: SlideLessonDoc): Promise<{ theme: Partial<SlideVideoTheme>; logoUrl?: string }> {
    let brandId = doc.brandId;
    if (!brandId && !isLibrary(doc.courseId)) {
      const course = await this.prisma.course.findFirst({ where: { id: doc.courseId, tenantId }, select: { primaryBrandId: true } });
      brandId = course?.primaryBrandId ?? (await ensureDefaultBrandId(this.prisma, tenantId).catch(() => undefined));
    }
    if (!brandId) return { theme: {} };
    const brand = await this.prisma.brand.findFirst({ where: { id: brandId, tenantId }, select: { definition: true } });
    const def = brand?.definition as {
      colors?: { primary?: string; secondary?: string };
      assets?: { logoPrimaryUrl?: string; logoInverseUrl?: string };
    } | null;
    const accent = [def?.colors?.primary, def?.colors?.secondary].find((c) => c && luminance(c) > 0.18);
    // Sfondo scuro: meglio il logo per fondi scuri, se il brand lo prevede.
    const logo = def?.assets?.logoInverseUrl || def?.assets?.logoPrimaryUrl || '';
    let logoUrl: string | undefined;
    if (logo.startsWith(BRAND_STORAGE_PREFIX)) {
      logoUrl = await this.storage
        .getSignedUrl(logo.slice(BRAND_STORAGE_PREFIX.length), { expiresInSec: MEDIA_URL_TTL_SEC })
        .catch(() => undefined);
    } else if (/^https:\/\//.test(logo)) {
      logoUrl = logo;
    }
    return { theme: accent ? { accent } : {}, logoUrl };
  }

  /** Controlla che brand e slide indicati per copertina e finale esistano, prima di avviare il montaggio. */
  private async validateCards(
    tenantId: string,
    courseId: string,
    importId: string,
    cover: SlideCardInput | undefined,
    outro: SlideCardInput | undefined,
    brandId: string | undefined,
  ): Promise<void> {
    if (brandId) {
      const brand = await this.prisma.brand.findFirst({ where: { id: brandId, tenantId }, select: { id: true } });
      if (!brand) throw new BadRequestException('Brand non trovato');
    }
    const bgs = [cover?.background, outro?.background].filter((b): b is NonNullable<typeof b> => Boolean(b));
    if (bgs.length === 0) return;
    const manifest = await this.slides.loadManifest(tenantId, courseId, importId);
    const clipsView = await this.clips.status(tenantId, courseId, importId);
    for (const b of bgs) {
      if (b.kind === 'slide' && !manifest.slides.some((s) => s.index === b.index)) {
        throw new BadRequestException(`Slide ${b.index} inesistente per lo sfondo`);
      }
      if (b.kind === 'frame' && !clipsView?.clips.some((c) => c.index === b.index && c.clipKey)) {
        throw new BadRequestException(`La slide ${b.index} non ha una clip avatar da cui prendere il fotogramma`);
      }
    }
  }

  /** Trasforma la scelta dell'utente in scheda del video, con URL firmati per sfondo e logo. */
  private async resolveCard(
    tenantId: string,
    doc: SlideLessonDoc,
    input: SlideCardInput | undefined,
    kind: 'cover' | 'outro',
    partTitle: string,
    logoUrl: string | undefined,
    slides: Array<{ index: number; imageKey: string }>,
    clips: Array<{ index: number; clipKey?: string; durationSec?: number }>,
  ): Promise<SlideVideoCard | undefined> {
if (!input) return undefined;
    const language = isLibrary(doc.courseId)
      ? ((await this.slides.loadManifest(tenantId, doc.courseId, doc.importId)).language ?? 'it')
      : await this.courseLanguage(tenantId, doc.courseId, doc.importId);
    const thanks: Record<string, string> = {
      it: 'Grazie per l’attenzione',
      en: 'Thank you',
      fr: 'Merci de votre attention',
      de: 'Vielen Dank für Ihre Aufmerksamkeit',
      es: 'Gracias por su atención',
    };
    const lang = language.toLowerCase().slice(0, 2);
    const fallbackThanks = thanks[lang] ?? thanks.it ?? '';
    const title = input.title?.trim() || (kind === 'cover' ? partTitle : fallbackThanks);
    let background: SlideVideoCard['background'];
    const bg = input.background;
    if (bg?.kind === 'slide') {
      const slide = slides.find((s) => s.index === bg.index);
      if (slide) {
        background = { kind: 'slide', imageUrl: await this.storage.getSignedUrl(slide.imageKey, { expiresInSec: MEDIA_URL_TTL_SEC }) };
      }
    } else if (bg?.kind === 'frame') {
      const clip = clips.find((c) => c.index === bg.index);
      if (clip?.clipKey) {
        const maxAt = Math.max(0, (clip.durationSec ?? bg.atSec) - 0.2);
        background = {
          kind: 'frame',
          clipUrl: await this.storage.getSignedUrl(clip.clipKey, { expiresInSec: MEDIA_URL_TTL_SEC }),
          atSec: Math.min(bg.atSec, maxAt),
        };
      }
    }
    return { title, subtitle: input.subtitle?.trim() || undefined, durationSec: kind === 'cover' ? CARD_COVER_SEC : CARD_OUTRO_SEC, logoUrl, background };
  }

  private async readCues(part: LessonPart): Promise<Array<{ id: string; start: number; end: number; text: string }>> {
    if (!part.transcriptKey || !(await this.storage.exists(part.transcriptKey))) return [];
    const cues = JSON.parse((await this.storage.getObject(part.transcriptKey)).toString('utf8')) as Array<{
      id: string;
      start: number;
      end: number;
      text: string;
    }>;
    return cues.map((c) => ({ id: c.id, start: c.start, end: c.end, text: c.text }));
  }

  /** Libreria: salva il video montato come VideoAsset con la trascrizione della timeline. */
  private async createLibraryVideo(tenantId: string, doc: SlideLessonDoc, part: LessonPart): Promise<void> {
    const manifest = await this.slides.loadManifest(tenantId, doc.courseId, doc.importId);
    const row = await this.prisma.videoAsset.create({
      data: {
        tenantId,
        title: part.title.slice(0, 140),
        source: 'UPLOAD',
        storageKey: part.videoKey!,
        mimeType: 'video/mp4',
        durationSec: part.videoDurationSec ? Math.round(part.videoDurationSec) : null,
        channel: (doc.moduleTitle || manifest.filename.replace(/\.[^.]+$/, '')).slice(0, 140) || null,
        transcript: await this.readCues(part),
        transcriptStatus: 'READY',
        slideImportId: doc.importId,
      },
      select: { id: true },
    });
    part.videoAssetId = row.id;
    await this.save(tenantId, doc);
  }

  /** Libreria: dopo un rimontaggio aggiorna file, durata e trascrizione del VideoAsset esistente. */
  private async updateLibraryVideo(tenantId: string, part: LessonPart): Promise<void> {
    if (!part.videoAssetId) throw new Error(`Video di libreria mancante per «${part.title}»`);
    const res = await this.prisma.videoAsset.updateMany({
      where: { id: part.videoAssetId, tenantId },
      data: {
        storageKey: part.videoKey!,
        durationSec: part.videoDurationSec ? Math.round(part.videoDurationSec) : null,
        transcript: await this.readCues(part),
        transcriptStatus: 'READY',
      },
    });
    if (res.count === 0) throw new Error(`Il video «${part.title}» non è più in libreria`);
  }

  /** Sostituisce il video nel blocco video della lezione esistente, lasciando intatto il resto. */
  private async swapVideo(tenantId: string, doc: SlideLessonDoc, part: LessonPart): Promise<void> {
    if (!part.lessonId || !part.moduleId) throw new Error(`Lezione mancante per «${part.title}»`);
    const lesson = await this.prisma.lesson.findFirst({
      where: { id: part.lessonId, module: { id: part.moduleId, course: { id: doc.courseId, tenantId } } },
      select: { blocks: true },
    });
    if (!lesson || !Array.isArray(lesson.blocks)) throw new Error(`Lezione non trovata per «${part.title}»`);
    const blocks = lesson.blocks as Array<{ type?: string; payload?: { video?: { storageKey?: string } } }>;
    const vc = blocks.find((b) => b.type === 'video_checkpoint');
    if (!vc?.payload?.video) throw new Error(`Blocco video non trovato per «${part.title}»`);
    vc.payload.video.storageKey = part.videoKey;
    // Con clip rigenerate (es. cambio avatar) i tempi del parlato cambiano: si aggiorna anche
    // la trascrizione, ricavata dalla stessa timeline del nuovo montaggio.
    if (part.transcriptKey && (await this.storage.exists(part.transcriptKey))) {
      const cues = JSON.parse((await this.storage.getObject(part.transcriptKey)).toString('utf8')) as Array<{
        id: string;
        start: number;
        end: number;
        text: string;
      }>;
      const payload = vc.payload as Record<string, unknown>;
      payload.transcript = cues.map((c) => ({ id: c.id, start: c.start, end: c.end, text: c.text }));
      payload.transcriptStatus = 'ready';
    }
    await this.modules.setLessonBlocks(tenantId, doc.courseId, part.moduleId, part.lessonId, blocks as unknown as Block[]);
  }

  // --- Passo 2: riepilogo e punti chiave ------------------------------------

  private async stepSummary(tenantId: string, doc: SlideLessonDoc, part: LessonPart): Promise<void> {
    doc.step = 'summary';
    await this.save(tenantId, doc);
    const narration = await this.narrationText(tenantId, doc, part);
    const language = await this.courseLanguage(tenantId, doc.courseId, doc.importId);
    const result = await this.llm.generate({
      system: systemPrompt(),
      messages: [
        {
          role: 'user',
          content: [
            `Lingua: ${language}.`,
            'Dal testo narrato di una video-lezione scrivi (1) un riepilogo scritto di 120-180 parole e (2) da 4 a 7 punti chiave.',
            'Usa SOLO informazioni presenti nel testo: non aggiungere fatti, norme o consigli nuovi. Tono professionale ma caldo.',
            'Il riepilogo è HTML semplice (<p>, <ul>, <li>, <strong>); i punti chiave sono frasi brevi senza HTML.',
            '',
            'TESTO NARRATO:',
            narration,
          ].join('\n'),
        },
      ],
      schema: SUMMARY_SCHEMA as unknown as Record<string, unknown>,
      temperature: 0.3,
      maxTokens: 2500,
    });
    await this.recordLlm(tenantId, doc.courseId, doc.importId, result, 'slide_summary');
    const parsed = JSON.parse(result.text) as { summary?: string; keyPoints?: string[] };
    if (!parsed.summary?.trim() || !Array.isArray(parsed.keyPoints) || parsed.keyPoints.length === 0) {
      throw new Error('Riepilogo non valido');
    }
    part.summaryHtml = parsed.summary.trim();
    part.keyPointsHtml = `<ul>${parsed.keyPoints.map((p) => `<li>${escapeHtml(p.trim())}</li>`).join('')}</ul>`;
    if (doc.billing) doc.billing.summaries += 1;
    await this.save(tenantId, doc);
  }

  // --- Passo 3: modulo + lezione --------------------------------------------

  private async stepLesson(tenantId: string, doc: SlideLessonDoc, part: LessonPart, isLast: boolean): Promise<void> {
    doc.step = 'lesson';
    await this.save(tenantId, doc);
    const cues = JSON.parse((await this.storage.getObject(part.transcriptKey!)).toString('utf8')) as Array<{
      id: string;
      start: number;
      end: number;
      text: string;
    }>;

    const mod = part.moduleId
      ? { id: part.moduleId }
      : await this.modules.addModule(tenantId, doc.courseId, { title: part.title });
    part.moduleId = mod.id;
    await this.save(tenantId, doc);

    // Riusa la lezione creata in un tentativo interrotto, invece di duplicarla.
    const lesson = part.lessonId
      ? { id: part.lessonId }
      : await this.modules.addLesson(tenantId, doc.courseId, mod.id, { title: part.title });
    part.lessonId = lesson.id;
    await this.save(tenantId, doc);
    await this.modules.setLessonFormat(tenantId, doc.courseId, mod.id, lesson.id, 'video_first');

    const sections: Array<{ id: string; title: string; content: { format: 'html'; html: string } }> = [
      {
        id: `sec-${randomUUID().slice(0, 8)}`,
        title: 'Punti chiave',
        content: { format: 'html', html: part.keyPointsHtml ?? '' },
      },
    ];
    // Argomenti della knowledge non coperti dalle slide e non narrati: parte scritta dell'ultima lezione.
    if (isLast) {
      const scripts = await this.scripts.get(tenantId, doc.courseId, doc.importId);
      const writtenTopics = (scripts?.slides ?? []).filter((s) => s.extra && s.skip);
      if (writtenTopics.length > 0) {
        const html = writtenTopics
          .map((t) => {
            const e = t.extra!;
            const bullets = e.bullets.length ? `<ul>${e.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>` : '';
            return `<h4>${escapeHtml(e.title)}</h4><p>${escapeHtml(e.summary)}</p>${bullets}`;
          })
          .join('');
        sections.push({ id: `sec-${randomUUID().slice(0, 8)}`, title: 'Approfondimenti', content: { format: 'html', html } });
      }
    }

    const blocks: Block[] = [
      {
        id: `video-${randomUUID().slice(0, 8)}`,
        type: 'video_checkpoint',
        editorial: { status: 'draft', citations: [] },
        payload: {
          video: { kind: 'video', storageKey: part.videoKey, alt: part.title, source: 'upload' },
          checkpoints: [],
          transcript: cues.map((c) => ({ id: c.id, start: c.start, end: c.end, text: c.text })),
          transcriptStatus: 'ready',
          sections,
        },
      },
      {
        id: `riepilogo-${randomUUID().slice(0, 8)}`,
        type: 'rich_text',
        editorial: { status: 'draft', citations: [] },
        payload: { content: { format: 'html', html: part.summaryHtml ?? '' }, media: [] },
      },
    ];
    await this.modules.setLessonBlocks(tenantId, doc.courseId, mod.id, lesson.id, blocks);
    part.lessonReady = true;
    await this.save(tenantId, doc);
  }

  // --- Passo 4: quiz di modulo ------------------------------------------------

  private async stepQuiz(tenantId: string, doc: SlideLessonDoc, part: LessonPart): Promise<void> {
    doc.step = 'quiz';
    await this.save(tenantId, doc);
    const narration = await this.narrationText(tenantId, doc, part);
    // Un quiz salvato a metà in un tentativo interrotto si scarta e si ricrea.
    if (part.assessmentId) {
      await this.modules.deleteAssessment(tenantId, doc.courseId, part.assessmentId).catch(() => undefined);
      part.assessmentId = undefined;
    }
    const assessment = await this.generateAssessment(tenantId, doc, part.title, narration, 'intermediate');
    const created = await this.modules.addAssessment(tenantId, doc.courseId, {
      title: `Verifica: ${part.title}`,
      scope: 'INTERMEDIATE',
      moduleId: part.moduleId,
    });
    part.assessmentId = created.id;
    await this.save(tenantId, doc);
    for (const q of assessment.questions) {
      await this.modules.addQuestion(tenantId, doc.courseId, created.id, q);
    }
    part.quizReady = true;
    if (doc.billing) doc.billing.quizzes += 1;
    await this.save(tenantId, doc);
  }

  // --- Passo 5: quiz finale (solo con più sezioni) ---------------------------

  private async stepFinalQuiz(tenantId: string, doc: SlideLessonDoc): Promise<void> {
    doc.step = 'final_quiz';
    await this.save(tenantId, doc);
    const narration = await this.narrationText(tenantId, doc);
    if (doc.finalAssessmentId) {
      await this.modules.deleteAssessment(tenantId, doc.courseId, doc.finalAssessmentId).catch(() => undefined);
      doc.finalAssessmentId = undefined;
    }
    const assessment = await this.generateAssessment(tenantId, doc, doc.moduleTitle, narration, 'final');
    const created = await this.modules.addAssessment(tenantId, doc.courseId, {
      title: `Test finale: ${doc.moduleTitle}`,
      scope: 'FINAL',
    });
    doc.finalAssessmentId = created.id;
    await this.save(tenantId, doc);
    for (const q of assessment.questions) {
      await this.modules.addQuestion(tenantId, doc.courseId, created.id, q);
    }
    doc.finalQuizReady = true;
    if (doc.billing) doc.billing.quizzes += 1;
    await this.save(tenantId, doc);
  }

  private async generateAssessment(
    tenantId: string,
    doc: SlideLessonDoc,
    focus: string,
    narration: string,
    scope: 'intermediate' | 'final',
  ): Promise<ReturnType<typeof Assessment.parse>> {
    const language = await this.courseLanguage(tenantId, doc.courseId, doc.importId);
    const course = await this.prisma.course.findFirst({
      where: { id: doc.courseId, tenantId },
      select: { title: true },
    });
    const count = scope === 'final' ? 'da 8 a 12' : 'da 5 a 8';
    let lastErr: unknown;
    for (let i = 0; i < 3; i++) {
      try {
        const result = await this.llm.generate({
          system: systemPrompt(),
          messages: [
            {
              role: 'user',
              content: assessmentPrompt({
                courseTitle: course?.title ?? doc.moduleTitle,
                scope,
                focus,
                language,
                context: [
                  '',
                  `Scrivi ${count} domande basate ESCLUSIVAMENTE sul testo seguente (la narrazione della video-lezione).`,
                  'Non usare conoscenze esterne. Ogni domanda deve avere una sola risposta inequivocabilmente corretta secondo il testo.',
                  '',
                  'TESTO:',
                  narration,
                ].join('\n'),
              }),
            },
          ],
          schema: assessmentJsonSchema as Record<string, unknown>,
          temperature: i === 0 ? 0.4 : 0.2,
          maxTokens: scope === 'final' ? 12000 : 8000,
        });
        await this.recordLlm(tenantId, doc.courseId, doc.importId, result, 'slide_quiz');
        if (result.finishReason === 'max_tokens') throw new Error('Il quiz è risultato troppo lungo per essere generato. Riprova; se si ripete, riduci il numero di domande.');
        const tidy = tidyAssessment(Assessment.parse(JSON.parse(result.text)));
        if (tidy.problems.length > 0) throw new Error(`Quiz non valido: ${tidy.problems.join('; ')}`);
        return tidy.assessment;
      } catch (err) {
        lastErr = err;
        this.logger.warn(`Quiz tentativo ${i + 1}/3 fallito: ${errMsg(err)}`);
      }
    }
    throw lastErr ?? new Error('Generazione quiz non riuscita');
  }

  // --- Utilità ---------------------------------------------------------------

  /** Testo narrato (copioni delle slide incluse), in ordine; con `part` solo il suo intervallo. */
  private async narrationText(tenantId: string, doc: SlideLessonDoc, part?: LessonPart): Promise<string> {
    const scripts = await this.scripts.get(tenantId, doc.courseId, doc.importId);
    if (!scripts) throw new Error('Copioni non trovati');
    return scripts.slides
      .filter((s) => !s.skip && (!part || (s.index >= part.from && s.index <= part.to)))
      .map((s) => s.script.trim())
      .join('\n\n');
  }

  private async courseLanguage(tenantId: string, courseId: string, importId: string): Promise<string> {
    if (isLibrary(courseId)) return (await this.slides.loadManifest(tenantId, courseId, importId)).language ?? 'it';
    const c = await this.prisma.course.findFirst({ where: { id: courseId, tenantId }, select: { language: true } });
    return c?.language ?? 'it';
  }

  private async recordLlm(
    tenantId: string,
    courseId: string,
    importId: string,
    result: { model: string; usage: { inputTokens: number; outputTokens: number } },
    source: string,
  ): Promise<void> {
    for (const unit of ['INPUT_TOKENS', 'OUTPUT_TOKENS'] as const) {
      await this.meter.record({
        tenantId,
        courseId: meterCourseId(courseId),
        slideImportId: importId,
        provider: 'BEDROCK_LLM',
        model: result.model,
        unit,
        quantity: unit === 'INPUT_TOKENS' ? result.usage.inputTokens : result.usage.outputTokens,
        source,
      });
    }
  }

  /** Legge lo stato, migrando i documenti salvati prima delle "parti" (campi piatti → una parte). */
  private async load(tenantId: string, courseId: string, importId: string): Promise<SlideLessonDoc | null> {
    const key = this.docKey(tenantId, courseId, importId);
    if (!(await this.storage.exists(key))) return null;
    const raw = JSON.parse((await this.storage.getObject(key)).toString('utf8')) as SlideLessonDoc & Partial<LessonPart>;
    if (!raw.parts) {
      raw.parts = [
        {
          id: 'main',
          title: raw.moduleTitle,
          from: 1,
          to: OPEN_END,
          videoKey: raw.videoKey,
          videoDurationSec: raw.videoDurationSec,
          transcriptKey: raw.videoKey ? `${this.prefix(tenantId, raw)}/transcript.json` : undefined,
          summaryHtml: raw.summaryHtml,
          keyPointsHtml: raw.keyPointsHtml,
          moduleId: raw.moduleId,
          lessonId: raw.lessonId,
          lessonReady: raw.lessonReady,
          assessmentId: raw.assessmentId,
          quizReady: raw.quizReady,
        },
      ];
      raw.mode = 'single';
      raw.currentPart = 0;
    }
    return raw;
  }

  private save(tenantId: string, doc: SlideLessonDoc, lease = true): Promise<void> {
    if (lease) {
      doc.owner = this.instanceId;
      doc.leaseUntil = Date.now() + LEASE_MS;
    }
    doc.updatedAt = new Date().toISOString();
    return this.storage.putObject(
      this.docKey(tenantId, doc.courseId, doc.importId),
      Buffer.from(JSON.stringify(doc)),
      { contentType: 'application/json' },
    );
  }

  private view(doc: SlideLessonDoc): SlideLessonView {
    return {
      importId: doc.importId,
      courseId: doc.courseId,
      status: doc.status,
      step: doc.step,
      error: doc.error,
      layout: doc.layout,
      pipPosition: doc.pipPosition ?? 'bottom-right',
      slidePositions: doc.slidePositions ?? {},
      slideShots: doc.slideShots ?? {},
      slideLooks: doc.slideLooks ?? {},
      slideFrames: doc.slideFrames ?? {},
      avatarFrame: doc.avatarFrame ?? {},
      avatarLook: doc.avatarLook ?? {},
      burnCaptions: doc.burnCaptions ?? true,
      cover: doc.cover,
      outro: doc.outro,
      brandId: doc.brandId,
      moduleTitle: doc.moduleTitle,
      mode: doc.mode,
      remaster: doc.remaster === true,
      updatedAt: doc.updatedAt,
      currentPart: doc.currentPart,
      parts: doc.parts.map((p) => ({
        id: p.id,
        title: p.title,
        done: isLibrary(doc.courseId) ? Boolean(p.videoAssetId) : p.quizReady === true,
        moduleId: p.moduleId,
        lessonId: p.lessonId,
        videoAssetId: p.videoAssetId,
      })),
      moduleId: doc.parts[0]?.moduleId,
      lessonId: doc.parts[0]?.lessonId,
    };
  }
}

/** Luminanza relativa di un colore esadecimale (0 nero, 1 bianco); -1 se non è un colore valido. */
function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return -1;
  const h = m[1]!.length === 3 ? m[1]!.split('').map((c) => c + c).join('') : m[1]!;
  const n = parseInt(h, 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
}

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : 'errore sconosciuto';
}

/**
 * Messaggio per l'utente da un errore del montaggio: i dettagli tecnici (indirizzi firmati, stack)
 * restano nei log; qui una frase breve e, per i casi noti, cosa fare.
 */
export function friendlyRenderError(raw: string): string {
  if (/No frame found at position/i.test(raw)) {
    return 'Il montaggio si è interrotto leggendo un video: riprova. Se si ripete, contatta l\u2019assistenza Coach.';
  }
  if (/timed? ?out|Timeout/i.test(raw)) return 'Il montaggio ha impiegato troppo tempo: riprova tra poco.';
  if (/Render Lambda non configurato/i.test(raw)) return 'Il montaggio dei video non è attivo: contatta l\u2019assistenza Coach.';
  const first = raw.split(/\n|\s+0:\s/)[0]!.replace(/https?:\/\/\S+/g, '[file]').replace(/\/tmp\/\S+/g, '[file]').trim();
  return first.length > 220 ? `${first.slice(0, 219)}…` : first || 'Montaggio non riuscito: riprova.';
}
