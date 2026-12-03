import { BadRequestException, ConflictException, Inject, Injectable, Logger } from '@nestjs/common';
import type { DocumentExtractor, LLMProvider, ObjectStorage, TranscriptionProvider, TranscriptSegment } from '@scorm/domain';
import { VIDEO_SCRIPT, videoScriptFit, videoWordBudget, type GenerateSlideScripts, type PronunciationEntry, type UpdateSlideScripts, type VideoScriptSource } from '@scorm/contracts';
import { DocumentExtractorRegistry } from '@scorm/adapters/extractors';
import { PrismaService } from '../prisma/prisma.service.js';
import { UsageMeterService } from '../metering/usage-meter.service.js';
import {
  DOCUMENT_EXTRACTORS,
  LLM_PROVIDER,
  OBJECT_STORAGE,
  TRANSCRIPTION_PROVIDER,
} from '../providers/provider.constants.js';
import { asrLocale } from '../generation/media.service.js';
import { SlidesService, sourceIdOf, videoDurationSec, type SlideImportManifest } from './slides.service.js';
import { meterCourseId } from './slide-owner.js';
import { BillingService } from '../billing/billing.service.js';
import { randomUUID } from 'node:crypto';

/** Velocità di parlato stimata (parole/secondo) per prevedere la durata del video. */
const WORDS_PER_SEC = 2.4;
/** Tetto di parole di knowledge passate al confronto con le slide (circa 35k token). */
const MAX_KNOWLEDGE_WORDS = 25000;

const JOB_LEASE_MS = 5 * 60_000;

/** Stato della generazione in background dei copioni (file `scripts-job.json`). */
export interface ScriptsGenerationState {
  status: 'running' | 'failed' | 'completed';
  error?: string;
  startedAt: string;
  updatedAt: string;
  /** Scadenza del lease: oltre, un lavoro 'running' non attivo in questo processo è considerato interrotto. */
  leaseUntil?: number;
}

/** Argomento della knowledge non coperto dalle slide (slide "extra" opzionale). */
export interface ExtraTopic {
  title: string;
  summary: string;
  bullets: string[];
}

export interface SlideScriptEntry {
  index: number;
  script: string;
  skip: boolean;
  /** Parole del copione e durata stimata (s): solo indicativa, la durata reale è quella della clip. */
  words: number;
  estSec: number;
  /** True se il copione integra contenuti della knowledge assenti dalla slide. */
  usedKnowledge?: boolean;
  /** Contraddizioni slide/knowledge rilevate (la slide prevale nel copione). */
  conflicts?: string[];
  /**
   * Presente solo per le slide "extra": argomenti della knowledge che nessuna slide copre.
   * Con `skip: true` (default) finiscono nella parte scritta della lezione; con `skip: false`
   * diventano una slide narrata aggiuntiva.
   */
  extra?: ExtraTopic;
  /** Import da video: durata del video da coprire (s) e da dove nasce il copione. */
  targetSec?: number;
  source?: VideoScriptSource;
}

export interface SlideScriptsDoc {
  importId: string;
  courseId: string;
  language: string;
  /** 'draft' = da rivedere; 'approved' = via libera alla generazione clip. */
  status: 'draft' | 'approved';
  model: string;
  updatedAt: string;
  /** Documenti di knowledge usati nel confronto (vuoto = solo slide). */
  knowledgeDocIds: string[];
  knowledgeNames: string[];
  slides: SlideScriptEntry[];
  totalWords: number;
  estTotalSec: number;
  /** Pronuncia di nomi e sigle: vale solo per l'audio delle clip. */
  glossary?: PronunciationEntry[];
  /** Import da video: ritmo di parlato usato per la taratura (parole/s), misurato sulle clip se ci sono. */
  wordsPerSec?: number;
}

const VIDEO_RULES = (language: string, knowledge: boolean, speech = false): string[] => [
  'Sei l\u2019autore della voce di un docente-avatar che accompagna un VIDEO in una lezione aziendale.',
  'Ricevi i fotogrammi del video in ordine e/o un\u2019indicazione dell\u2019autore: scrivi il copione PARLATO che l\u2019avatar pronuncerà mentre il video scorre.',
  '',
  'Regole:',
  '- Rispetta il numero di parole richiesto: il video ha una durata fissa e voce e video devono finire insieme. È la regola più importante.',
  '- Racconta e spiega ciò che il video mostra, nell\u2019ordine in cui accade. Non descrivere ogni dettaglio: dai il senso, il perché, cosa osservare.',
  '- Non inventare fatti, numeri, nomi o norme che non si vedono nei fotogrammi o non sono nell\u2019indicazione.',
  knowledge ? '- Puoi usare la KNOWLEDGE fornita solo per ciò che è pertinente a questo video.' : '- Non usare conoscenze esterne specifiche (nomi, dati): resta su quanto si vede e su quanto indicato.',
  '- Se c\u2019è l\u2019indicazione dell\u2019autore, seguila: ha la precedenza sui fotogrammi.',
  ...(speech
    ? [
        '- Ricevi anche il PARLATO ORIGINALE del tratto (trascrizione automatica, può avere piccoli errori): è la fonte principale dei contenuti. Riformulalo per la voce dell\u2019avatar, fedele a ciò che dice, senza aggiungere fatti, numeri o nomi che non ci sono.',
        '- Non citare chi parla né dire che è una trascrizione. Riporta i punti che contano nella lunghezza richiesta; i fotogrammi servono solo da contesto.',
      ]
    : []),
  `- Lingua: ${language}. Tono professionale ma caldo; dai del "voi" o usa forme impersonali.`,
  '- Parlato fluido: niente markdown, elenchi, simboli, numeri di video, né "in questo video vediamo".',
  '- Dai continuità con i copioni dei video precedenti, senza ripeterli e senza salutare di nuovo (saluta solo nel primo video, chiudi solo nell\u2019ultimo).',
];

/** Testo parlato nel tratto [start, end] di un video (tutto il file se manca il tratto), limitato in lunghezza. */
export function speechOf(segments: TranscriptSegment[] | undefined, trim?: { start: number; end: number }): string | undefined {
  if (!segments || segments.length === 0) return undefined;
  const start = trim?.start ?? 0;
  const end = trim?.end ?? Number.POSITIVE_INFINITY;
  const text = segments
    .filter((x) => x.end > start && x.start < end)
    .map((x) => x.text.trim())
    .filter(Boolean)
    .join(' ');
  return text ? text.slice(0, 12_000) : undefined;
}
const SCHEMA_ONE = {
  type: 'object',
  properties: { script: { type: 'string' } },
  required: ['script'],
} as const;

const BASE_RULES = (language: string): string[] => [
  'Sei un autore di video-lezioni aziendali. Ricevi il testo estratto da una presentazione (slide numerate) e scrivi,',
  'per OGNI slide, il copione PARLATO che un docente-avatar pronuncerà mentre la slide è a schermo.',
  '',
  'Regole di contenuto (il tema può essere sensibile, ad esempio tutela dei minori):',
  '- Sii FEDELE alle slide: non aggiungere fatti, numeri, norme, esempi o consigli che non siano nel testo. Puoi riformulare e collegare, non inventare.',
  "- Mantieni il significato e il livello di cautela dell'originale. Non attenuare né rafforzare le prescrizioni.",
  '- Niente frasi di cornice che affermino cose nuove (es. "riguarda tutti senza eccezioni", "tre pilastri", "più dannosi"): le slide di raccordo introducono solo il tema successivo, con le parole delle slide.',
  '- Se il testo di una slide è troppo scarno per dire altro, scrivi una frase breve: meglio corto che inventato.',
  '',
  'Regole di stile:',
  `- Lingua del copione: ${language}. Traduci in modo naturale il testo delle slide se è in un'altra lingua.`,
  '- Tono professionale ma caldo e amichevole, rivolto a un pubblico di allenatori e staff: dai del "voi" o usa forme impersonali, mai del "tu".',
  '- Parlato, non elenco: frasi complete da leggere ad alta voce, senza markdown, senza simboli, senza numeri di slide, senza "come potete vedere in questa slide".',
  '- Le liste diventano un discorso fluido ("innanzitutto", "poi", "infine"), senza ripetere letteralmente ogni voce se non serve.',
  '- Il testo estratto può avere parole spezzate da spazi ("CHI LD SAFEGUARDI NG"): ricostruiscile. Ignora diciture legali o di copyright ricorrenti.',
  "- Dai continuità al discorso tra una slide e l'altra, senza riassumere ogni volta e senza salutare di nuovo.",
  '- Slide di apertura: breve benvenuto e presentazione del tema. Slide di sezione (solo titolo): una frase di raccordo. Slide finale: breve chiusura.',
];

const LENGTH_SLIDES_ONLY = '- Lunghezza: 25-45 parole per slide di sezione o titolo, 60-110 per le slide con contenuto, mai oltre 130.';

const KNOWLEDGE_RULES = [
  '',
  'Hai anche la KNOWLEDGE: documenti di approfondimento (anche trascrizioni parlate). Confronta slide e knowledge:',
  '- Le SLIDE sono la fonte prevalente; la knowledge serve a spiegarle meglio e a completarle.',
  '- Per ogni slide usa dalla knowledge SOLO ciò che è pertinente a quella slide (stesso argomento): chiarimenti, motivazioni, esempi, indicazioni operative. Non importare contenuti di altri argomenti.',
  '- Assegna ogni contenuto della knowledge alla slide più pertinente, senza ripeterlo in più slide.',
  '- Se la knowledge CONTRADDICE una slide, nel copione segui la slide e descrivi il contrasto in "conflicts" (una frase: cosa dice la slide, cosa dice la knowledge).',
  '- "usedKnowledge" è true se il copione integra contenuti che NON sono nella slide.',
  '- Lunghezza LIBERA: quanto serve per spiegare compiutamente la slide con i contenuti pertinenti della knowledge (di norma 80-250 parole); le slide di sezione o titolo restano brevi.',
  '- La knowledge può essere parlata (esitazioni, errori di riconoscimento vocale, ripetizioni): usa il contenuto, non il modo di parlare, e correggi i termini evidentemente sbagliati.',
  '- In "uncovered" elenca gli argomenti IMPORTANTI della knowledge che NESSUNA slide tratta (massimo 8). Per ciascuno: titolo breve, riassunto di 2-3 frasi, 3-5 punti, e un breve copione parlato (60-120 parole) da usare se diventasse una slide aggiuntiva. Non inserire ciò che hai già usato nelle slide né saluti, battute o contenuti non informativi.',
];

const SCHEMA_PLAIN = {
  type: 'object',
  properties: {
    slides: {
      type: 'array',
      items: {
        type: 'object',
        properties: { index: { type: 'integer' }, script: { type: 'string' } },
        required: ['index', 'script'],
      },
    },
  },
  required: ['slides'],
} as const;

const SCHEMA_KNOWLEDGE = {
  type: 'object',
  properties: {
    slides: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          index: { type: 'integer' },
          script: { type: 'string' },
          usedKnowledge: { type: 'boolean' },
          conflicts: { type: 'array', items: { type: 'string' } },
        },
        required: ['index', 'script', 'usedKnowledge', 'conflicts'],
      },
    },
    uncovered: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          summary: { type: 'string' },
          bullets: { type: 'array', items: { type: 'string' } },
          script: { type: 'string' },
        },
        required: ['title', 'summary', 'bullets', 'script'],
      },
    },
  },
  required: ['slides', 'uncovered'],
} as const;

interface LlmSlide {
  index: number;
  script: string;
  usedKnowledge?: boolean;
  conflicts?: string[];
}
interface LlmUncovered {
  title: string;
  summary: string;
  bullets: string[];
  script: string;
}

/**
 * Fase 1 della pipeline "slide + avatar": genera i copioni per slide con una sola
 * chiamata LLM sull'intero deck (per dare continuità al discorso), li salva accanto
 * all'import e li espone per revisione/modifica. Con la knowledge selezionata la
 * stessa chiamata confronta slide e knowledge: arricchisce i copioni con i contenuti
 * pertinenti, segnala le contraddizioni (la slide prevale) e raccoglie gli argomenti
 * non coperti dalle slide come slide "extra" opzionali. Le clip avatar (a pagamento)
 * si generano solo a copioni APPROVATI.
 */
@Injectable()
export class SlideScriptsService {
  private readonly logger = new Logger(SlideScriptsService.name);
  private readonly registry: DocumentExtractorRegistry;
  private readonly active = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly slides: SlidesService,
    private readonly meter: UsageMeterService,
    private readonly billing: BillingService,
    @Inject(DOCUMENT_EXTRACTORS) extractors: DocumentExtractor[],
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    @Inject(LLM_PROVIDER) private readonly llm: LLMProvider,
    @Inject(TRANSCRIPTION_PROVIDER) private readonly transcription: TranscriptionProvider,
  ) {
    this.registry = new DocumentExtractorRegistry(extractors);
  }

  private key(tenantId: string, courseId: string, importId: string): string {
    return `media/${tenantId}/${courseId}/slides/${importId}/scripts.json`;
  }

  private jobKey(tenantId: string, courseId: string, importId: string): string {
    return `media/${tenantId}/${courseId}/slides/${importId}/scripts-job.json`;
  }

  /** Stato della generazione in background (null se non è mai partita). Un lavoro orfano diventa 'failed'. */
  async generationState(tenantId: string, courseId: string, importId: string): Promise<ScriptsGenerationState | null> {
    const key = this.jobKey(tenantId, courseId, importId);
    if (!(await this.storage.exists(key))) return null;
    const st = JSON.parse((await this.storage.getObject(key)).toString('utf8')) as ScriptsGenerationState;
    if (st.status === 'running' && !this.active.has(`${tenantId}:${importId}`) && (st.leaseUntil ?? 0) < Date.now()) {
      const failed: ScriptsGenerationState = {
        ...st,
        status: 'failed',
        error: 'Generazione interrotta (riavvio del server): riprova.',
        updatedAt: new Date().toISOString(),
      };
      await this.storage.putObject(key, Buffer.from(JSON.stringify(failed)), { contentType: 'application/json' });
      return failed;
    }
    return st;
  }

  private async saveGenerationState(tenantId: string, courseId: string, importId: string, st: ScriptsGenerationState): Promise<void> {
    await this.storage.putObject(this.jobKey(tenantId, courseId, importId), Buffer.from(JSON.stringify(st)), {
      contentType: 'application/json',
    });
  }

  async get(tenantId: string, courseId: string, importId: string): Promise<SlideScriptsDoc | null> {
    await this.slides.loadManifest(tenantId, courseId, importId);
    const key = this.key(tenantId, courseId, importId);
    if (!(await this.storage.exists(key))) return null;
    const doc = JSON.parse((await this.storage.getObject(key)).toString('utf8')) as SlideScriptsDoc;
    // Documenti salvati prima dell'introduzione della knowledge.
    doc.knowledgeDocIds ??= [];
    doc.knowledgeNames ??= [];
    return doc;
  }

  /**
   * Avvia in background la generazione (o rigenerazione) dei copioni e ritorna subito.
   * Con la knowledge la chiamata LLM dura oltre i 120 s concessi a una richiesta HTTP,
   * quindi il client interroga lo stato (`generationState`) finché non termina. Le
   * validazioni (copioni già approvati, knowledge non pronta o troppo lunga) restano
   * sincrone, così gli errori d'input tornano subito.
   */
  async startGenerate(
    tenantId: string,
    courseId: string,
    importId: string,
    input: GenerateSlideScripts = { knowledgeDocIds: [] },
  ): Promise<ScriptsGenerationState> {
    const manifest = await this.slides.loadManifest(tenantId, courseId, importId);
    const existing = await this.get(tenantId, courseId, importId);
    if (existing?.status === 'approved') {
      throw new ConflictException('I copioni sono già approvati: modificali per riaprire la revisione.');
    }
    const current = await this.generationState(tenantId, courseId, importId);
    if (current?.status === 'running') throw new ConflictException('Generazione dei copioni già in corso.');
    const knowledge = await this.loadKnowledge(tenantId, input.knowledgeDocIds);
    const course = await this.prisma.course.findFirst({
      where: { id: courseId, tenantId },
      select: { language: true },
    });
    const language = languageName(course?.language ?? manifest.language ?? 'it');
    if (manifest.kind === 'videos') return this.startGenerateVideos(tenantId, courseId, importId, manifest, language, knowledge);

    // Crediti: una generazione di copioni è un'operazione `text_standard`; si prenota prima di partire
    // (402 immediato se il saldo non basta) e si addebita solo se la generazione riesce.
    const reservation = await this.billing.reserve(tenantId, `kscorm:slide-scripts:${importId}:${randomUUID()}`, [
      { feature: 'text_standard', units: 1 },
    ], { courseId: meterCourseId(courseId) ?? undefined });
    const now = new Date().toISOString();
    const state: ScriptsGenerationState = { status: 'running', startedAt: now, updatedAt: now, leaseUntil: Date.now() + JOB_LEASE_MS };
    await this.saveGenerationState(tenantId, courseId, importId, state);
    const runKey = `${tenantId}:${importId}`;
    this.active.add(runKey);
    void (async () => {
      const heartbeat = setInterval(() => {
        state.leaseUntil = Date.now() + JOB_LEASE_MS;
        state.updatedAt = new Date().toISOString();
        void this.saveGenerationState(tenantId, courseId, importId, state).catch(() => undefined);
      }, 60_000);
      try {
        await this.runGenerate(tenantId, courseId, importId, manifest, language, knowledge);
        state.status = 'completed';
        await this.billing.settle(tenantId, reservation);
      } catch (err) {
        await this.billing.release(tenantId, reservation);
        state.status = 'failed';
        state.error = err instanceof Error ? err.message.slice(0, 300) : 'errore sconosciuto';
        this.logger.error(`Generazione copioni fallita (import ${importId}): ${state.error}`);
      } finally {
        clearInterval(heartbeat);
        this.active.delete(runKey);
        state.updatedAt = new Date().toISOString();
        state.leaseUntil = undefined;
        await this.saveGenerationState(tenantId, courseId, importId, state).catch(() => undefined);
      }
    })();
    return state;
  }

  private async runGenerate(
    tenantId: string,
    courseId: string,
    importId: string,
    manifest: SlideImportManifest,
    language: string,
    knowledge: { text: string; ids: string[]; names: string[] } | null,
  ): Promise<SlideScriptsDoc> {
    const out = await this.callLlm(tenantId, courseId, manifest, language, knowledge?.text ?? null);
    const entries: SlideScriptEntry[] = manifest.slides.map((s) => {
      const r = out.slides.get(s.index)!;
      return buildEntry(s.index, r.script, false, {
        usedKnowledge: knowledge ? r.usedKnowledge === true : undefined,
        conflicts: knowledge ? (r.conflicts ?? []).filter((c) => c.trim()) : undefined,
      });
    });
    // Argomenti non coperti: slide "extra" escluse di default (finiscono nella parte scritta).
    let next = manifest.slides.length;
    for (const u of out.uncovered) {
      next += 1;
      entries.push(
        buildEntry(next, u.script.trim(), true, {
          extra: { title: u.title.trim(), summary: u.summary.trim(), bullets: u.bullets.map((b) => b.trim()).filter(Boolean) },
        }),
      );
    }
    const previous = await this.get(tenantId, courseId, importId);
    const doc = this.toDoc(importId, courseId, language, 'draft', out.model, entries, knowledge, previous?.glossary);
    await this.save(tenantId, doc);
    return doc;
  }

  /** Salva le modifiche del revisore; `approved` apre/chiude il via libera. */
  async update(
    tenantId: string,
    courseId: string,
    importId: string,
    input: UpdateSlideScripts,
  ): Promise<SlideScriptsDoc> {
    await this.slides.loadManifest(tenantId, courseId, importId);
    const existing = await this.get(tenantId, courseId, importId);
    if (!existing) throw new BadRequestException('Genera prima i copioni');

    const valid = new Set(existing.slides.map((s) => s.index));
    const byIndex = new Map(input.slides.map((s) => [s.index, s]));
    for (const idx of byIndex.keys()) {
      if (!valid.has(idx)) throw new BadRequestException(`Slide ${idx} inesistente`);
    }
    const entries = existing.slides.map((e) => {
      const u = byIndex.get(e.index);
      if (!u) return e;
      const next = buildEntry(e.index, u.script.trim(), u.skip, e);
      return e.targetSec ? { ...next, targetSec: e.targetSec, source: e.source } : next;
    });
    if (input.approved) {
      const empty = entries.filter((e) => !e.skip && e.script.trim().length === 0).map((e) => e.index);
      if (empty.length > 0) {
        throw new BadRequestException(`Copione vuoto per le slide: ${empty.join(', ')}. Compilale o escludile.`);
      }
      if (entries.every((e) => e.skip)) throw new BadRequestException('Tutte le slide sono escluse');
      // Video: un copione più lungo del video non si approva (la voce finirebbe dopo il video).
      const wps = existing.wordsPerSec ?? VIDEO_SCRIPT.wordsPerSec;
      const long = entries.filter((e) => !e.skip && e.targetSec && videoScriptFit(e.words, e.targetSec, wps).status === 'long');
      if (long.length > 0) {
        throw new BadRequestException(
          `Copione troppo lungo per la durata del video: ${long.map((e) => `video ${e.index} (${e.words} parole, max ${videoWordBudget(e.targetSec!, wps).max})`).join(', ')}. Accorcialo o usa «Adatta alla durata».`,
        );
      }
    }
    const doc = this.toDoc(
      importId,
      courseId,
      existing.language,
      input.approved ? 'approved' : 'draft',
      existing.model,
      entries,
      { ids: existing.knowledgeDocIds, names: existing.knowledgeNames },
      existing.glossary,
    );
    if (existing.wordsPerSec) doc.wordsPerSec = existing.wordsPerSec;
    await this.save(tenantId, doc);
    return doc;
  }

  /**
   * Aggiorna il glossario di pronuncia. Si può modificare anche a copioni approvati e a clip già
   * generate: cambia solo l'audio, e le clip interessate si rigenerano dal passo successivo.
   */
  async setGlossary(
    tenantId: string,
    courseId: string,
    importId: string,
    glossary: PronunciationEntry[],
  ): Promise<SlideScriptsDoc> {
    const existing = await this.get(tenantId, courseId, importId);
    if (!existing) throw new BadRequestException('Genera prima i copioni');
    const seen = new Set<string>();
    const clean = glossary.filter((e) => {
      const k = e.term.trim().toLowerCase();
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    const doc: SlideScriptsDoc = { ...existing, glossary: clean, updatedAt: new Date().toISOString() };
    if (clean.length === 0) delete doc.glossary;
    await this.save(tenantId, doc);
    return doc;
  }

  // --- Copioni per i video ----------------------------------------------------

  /** Ritmo di parlato (parole/s): misurato sulle clip già generate, altrimenti quello di partenza. */
  async wordsPerSec(tenantId: string, courseId: string, importId: string, scripts?: SlideScriptsDoc | null): Promise<number> {
    const doc = scripts === undefined ? await this.get(tenantId, courseId, importId) : scripts;
    const key = `media/${tenantId}/${courseId}/slides/${importId}/clips.json`;
    if (!doc || !(await this.storage.exists(key))) return VIDEO_SCRIPT.wordsPerSec;
    const clips = JSON.parse((await this.storage.getObject(key)).toString('utf8')) as {
      clips?: Array<{ index: number; state: string; durationSec?: number }>;
    };
    let words = 0;
    let sec = 0;
    for (const c of clips.clips ?? []) {
      const e = doc.slides.find((x) => x.index === c.index);
      if (c.state !== 'completed' || !c.durationSec || !e) continue;
      words += e.words;
      sec += c.durationSec;
    }
    // Servono almeno 20 secondi di parlato per una misura affidabile; si resta in un intervallo plausibile.
    if (sec < 20 || words < 30) return VIDEO_SCRIPT.wordsPerSec;
    return Math.min(3.4, Math.max(1.6, Math.round((words / sec) * 100) / 100));
  }

  /**
   * Generazione dei copioni di un import da video: i copioni scritti dall'utente restano come
   * sono; gli altri li scrive l'AI uno per video (dall'indicazione o guardando i fotogrammi),
   * con il numero di parole tarato sulla durata. Un'operazione "leggera" per ogni video scritto
   * dall'AI; nessun costo se sono tutti scritti dall'utente.
   */
  private async startGenerateVideos(
    tenantId: string,
    courseId: string,
    importId: string,
    manifest: SlideImportManifest,
    language: string,
    knowledge: { text: string; ids: string[]; names: string[] } | null,
  ): Promise<ScriptsGenerationState> {
    if (manifest.slides.length === 0) throw new BadRequestException('Aggiungi almeno un video');
    const ai = manifest.slides.filter((x) => x.video && x.video.mode !== 'manual').length;
    // Knowledge propria dei capitoli che la indicano (si valida subito: documenti pronti, lunghezza).
    const chapterKnowledge = new Map<number, { text: string; ids: string[]; names: string[] }>();
    const byIds = new Map<string, { text: string; ids: string[]; names: string[] }>();
    for (const item of manifest.slides) {
      const ids = item.video?.mode !== 'manual' ? item.video?.knowledgeDocIds : undefined;
      if (!ids?.length) continue;
      const sig = [...ids].sort().join(',');
      let k = byIds.get(sig);
      if (!k) {
        k = (await this.loadKnowledge(tenantId, ids))!;
        byIds.set(sig, k);
      }
      chapterKnowledge.set(item.index, k);
    }
    // Trascrizione: una volta per file (non per spezzone) e solo se non è già stata fatta.
    const toTranscribe = await this.sourcesToTranscribe(tenantId, courseId, importId, manifest);
    const transcribeMinutes = toTranscribe.reduce((t, x) => t + Math.max(1, Math.ceil(x.durationSec / 60)), 0);
    const reservation =
      ai > 0
        ? await this.billing.reserve(
            tenantId,
            `kscorm:slide-scripts:${importId}:${randomUUID()}`,
            [
              { feature: 'text_light', units: ai },
              ...(transcribeMinutes > 0 ? [{ feature: 'video_transcription', units: transcribeMinutes }] : []),
            ],
            { courseId: meterCourseId(courseId) ?? undefined },
          )
        : null;
    const now = new Date().toISOString();
    const state: ScriptsGenerationState = { status: 'running', startedAt: now, updatedAt: now, leaseUntil: Date.now() + JOB_LEASE_MS };
    await this.saveGenerationState(tenantId, courseId, importId, state);
    const runKey = `${tenantId}:${importId}`;
    this.active.add(runKey);
    void (async () => {
      const heartbeat = setInterval(() => {
        state.leaseUntil = Date.now() + JOB_LEASE_MS;
        state.updatedAt = new Date().toISOString();
        void this.saveGenerationState(tenantId, courseId, importId, state).catch(() => undefined);
      }, 60_000);
      let written = 0;
      let transcribedMinutes = 0;
      try {
        const done = await this.runGenerateVideos(tenantId, courseId, importId, manifest, language, knowledge, chapterKnowledge);
        written = done.written;
        transcribedMinutes = done.transcribedMinutes;
        state.status = 'completed';
        await this.billing.settle(tenantId, reservation, {
          text_light: written,
          ...(transcribeMinutes > 0 ? { video_transcription: transcribedMinutes } : {}),
        });
      } catch (err) {
        await this.billing.release(tenantId, reservation);
        state.status = 'failed';
        state.error = err instanceof Error ? err.message.slice(0, 300) : 'errore sconosciuto';
        this.logger.error(`Generazione copioni dei video fallita (import ${importId}): ${state.error}`);
      } finally {
        clearInterval(heartbeat);
        this.active.delete(runKey);
        state.updatedAt = new Date().toISOString();
        state.leaseUntil = undefined;
        await this.saveGenerationState(tenantId, courseId, importId, state).catch(() => undefined);
      }
    })();
    return state;
  }

  /** Scrive i copioni dei video in ordine (per la continuità); ritorna quanti ne ha scritti l'AI. */
  private async runGenerateVideos(
    tenantId: string,
    courseId: string,
    importId: string,
    manifest: SlideImportManifest,
    language: string,
    knowledge: { text: string; ids: string[]; names: string[] } | null,
    /** Knowledge propria di singoli capitoli: sostituisce quella generale per quel capitolo. */
    chapterKnowledge: Map<number, { text: string; ids: string[]; names: string[] }> = new Map(),
  ): Promise<{ written: number; transcribedMinutes: number }> {
    const wps = VIDEO_SCRIPT.wordsPerSec;
    const transcripts = await this.transcribeSources(tenantId, courseId, importId, manifest, language);
    const entries: SlideScriptEntry[] = [];
    let model = 'manuale';
    let written = 0;
    const total = manifest.slides.length;
    for (const [i, item] of manifest.slides.entries()) {
      const v = item.video!;
      const targetSec = videoDurationSec(v);
      let script = v.mode === 'manual' ? (v.script ?? '').trim() : '';
      if (v.mode !== 'manual') {
        const res = await this.writeVideoScript(tenantId, courseId, importId, {
          index: item.index,
          position: i + 1,
          total,
          targetSec,
          wps,
          mode: v.mode,
          hint: v.hint,
          previous: entries.slice(-2).map((e) => e.script),
          language,
          knowledge: chapterKnowledge.get(item.index)?.text ?? knowledge?.text ?? null,
          speech: v.transcribe ? speechOf(transcripts.segments.get(v.key), v.trim) : undefined,
        });
        script = res.script;
        model = res.model;
        written += 1;
      }
      entries.push({ ...buildEntry(item.index, script, false), targetSec, source: v.mode });
    }
    const previous = await this.get(tenantId, courseId, importId);
    // Documenti usati: quelli generali più quelli dei singoli capitoli.
    const used = [knowledge, ...chapterKnowledge.values()].filter(Boolean) as Array<{ ids: string[]; names: string[] }>;
    const usedIds = [...new Set(used.flatMap((k) => k.ids))];
    const nameOf = new Map(used.flatMap((k) => k.ids.map((id, i) => [id, k.names[i] ?? id] as const)));
    const allKnowledge = usedIds.length ? { ids: usedIds, names: usedIds.map((id) => nameOf.get(id) ?? id) } : null;
    const doc = this.toDoc(importId, courseId, language, 'draft', model, entries, allKnowledge, previous?.glossary);
    doc.wordsPerSec = wps;
    await this.save(tenantId, doc);
    return { written, transcribedMinutes: transcripts.minutes };
  }

  private transcriptKey(tenantId: string, courseId: string, importId: string, videoKey: string): string {
    return `media/${tenantId}/${courseId}/slides/${importId}/transcript-${sourceIdOf(videoKey).replace(/\.[^.]+$/, '')}.json`;
  }

  /** File da trascrivere: quelli con la trascrizione richiesta (da un capitolo non scritto a mano) e non ancora trascritti. */
  async sourcesToTranscribe(
    tenantId: string,
    courseId: string,
    importId: string,
    manifest: SlideImportManifest,
  ): Promise<Array<{ key: string; contentType: string; durationSec: number }>> {
    const out = new Map<string, { key: string; contentType: string; durationSec: number }>();
    for (const item of manifest.slides) {
      const v = item.video;
      if (!v?.transcribe || v.mode === 'manual' || out.has(v.key)) continue;
      if (await this.storage.exists(this.transcriptKey(tenantId, courseId, importId, v.key))) continue;
      out.set(v.key, { key: v.key, contentType: v.contentType, durationSec: v.fileDurationSec });
    }
    return [...out.values()];
  }

  /**
   * Parlato dei file che lo richiedono: si trascrive una volta per file e si conserva accanto
   * all'import, così rigenerare i copioni non lo rifà (né lo riaddebita). Se il file non ha parlato
   * il copione si scrive come senza trascrizione.
   */
  private async transcribeSources(
    tenantId: string,
    courseId: string,
    importId: string,
    manifest: SlideImportManifest,
    language: string,
  ): Promise<{ segments: Map<string, TranscriptSegment[]>; minutes: number }> {
    const segments = new Map<string, TranscriptSegment[]>();
    let minutes = 0;
    const wanted = new Map<string, { contentType: string; durationSec: number }>();
    for (const item of manifest.slides) {
      const v = item.video;
      if (v?.transcribe && v.mode !== 'manual') wanted.set(v.key, { contentType: v.contentType, durationSec: v.fileDurationSec });
    }
    for (const [key, info] of wanted) {
      const cacheKey = this.transcriptKey(tenantId, courseId, importId, key);
      if (await this.storage.exists(cacheKey)) {
        const cached = JSON.parse((await this.storage.getObject(cacheKey)).toString('utf8')) as { segments?: TranscriptSegment[] };
        segments.set(key, cached.segments ?? []);
        continue;
      }
      let result: { segments: TranscriptSegment[] };
      try {
        result = await this.transcription.transcribe({ storageKey: key, contentType: info.contentType, language: asrLocale(language) });
      } catch (err) {
        // Un video senza parlato (o senza traccia audio) non blocca i copioni: si scrivono dalle
        // immagini e dall'indicazione, e la trascrizione non si addebita.
        const reason = err instanceof Error ? err.message.slice(0, 200) : 'errore sconosciuto';
        this.logger.warn(`Trascrizione di ${sourceIdOf(key)} non riuscita (${reason}): copioni senza parlato`);
        segments.set(key, []);
        continue;
      }
      segments.set(key, result.segments);
      await this.storage.putObject(cacheKey, Buffer.from(JSON.stringify({ segments: result.segments })), { contentType: 'application/json' });
      minutes += Math.max(1, Math.ceil(info.durationSec / 60));
      await this.meter.record({
        tenantId,
        courseId: meterCourseId(courseId),
        slideImportId: importId,
        provider: 'TRANSCRIBE',
        model: 'transcribe-batch',
        unit: 'SECONDS',
        quantity: Math.max(1, Math.ceil(info.durationSec)),
        source: 'video_transcript',
        region: 'global',
      });
    }
    return { segments, minutes };
  }

  /**
   * Una chiamata per video: copione dall'indicazione e/o dai fotogrammi, con un budget di parole.
   * Se esce dal budget si chiede una seconda volta di rispettarlo (la taratura conta più dello stile).
   */
  private async writeVideoScript(
    tenantId: string,
    courseId: string,
    importId: string,
    o: {
      index: number;
      position: number;
      total: number;
      targetSec: number;
      wps: number;
      mode: VideoScriptSource;
      hint?: string;
      previous: string[];
      language: string;
      knowledge: string | null;
      current?: string;
      /** Parlato originale del tratto (trascrizione), se richiesto. */
      speech?: string;
    },
  ): Promise<{ script: string; model: string }> {
    const b = videoWordBudget(o.targetSec, o.wps);
    const frames = o.mode === 'frames' || o.current ? await this.slides.videoFrames(tenantId, courseId, importId, o.index) : [];
    const lines = [
      `Video ${o.position} di ${o.total}, durata ${Math.round(o.targetSec * 10) / 10} secondi.`,
      `LUNGHEZZA OBBLIGATORIA: tra ${b.min} e ${b.max} parole, idealmente ${b.target}.`,
      o.hint ? `Indicazione dell'autore: ${o.hint}` : '',
      o.speech ? `=== PARLATO ORIGINALE DEL TRATTO ===\n${o.speech}` : '',
      frames.length ? `Ti mostro ${frames.length} fotogrammi del video, in ordine dall'inizio alla fine.` : '',
      o.previous.length ? `Copioni dei video precedenti (per continuità, non ripeterli):\n${o.previous.join('\n---\n')}` : '',
      o.current ? `Copione attuale da adattare alla durata, mantenendo senso e informazioni:\n${o.current}` : '',
      o.knowledge ? `=== KNOWLEDGE ===\n${o.knowledge.slice(0, 60_000)}` : '',
    ].filter(Boolean);
    const system = [...VIDEO_RULES(o.language, Boolean(o.knowledge), Boolean(o.speech)), '', 'Rispondi SOLO con JSON conforme allo schema.'].join('\n');
    let user = lines.join('\n\n');
    let best = '';
    let model = '';
    for (let attempt = 0; attempt < 2; attempt++) {
      const result = await this.llm.generate({
        system,
        messages: [{ role: 'user', content: user, images: frames.map((f) => ({ format: f.format, data: f.data })) }],
        schema: SCHEMA_ONE as unknown as Record<string, unknown>,
        temperature: 0.4,
        // Circa 2 token per parola in italiano, più il JSON: il copione non deve essere troncato.
        maxTokens: Math.max(1500, Math.ceil(b.max * 2.4) + 400),
      });
      model = result.model;
      await this.recordUsage(tenantId, courseId, importId, result);
      const script = (() => {
        try {
          return String((JSON.parse(result.text) as { script?: unknown }).script ?? '').trim();
        } catch {
          return '';
        }
      })();
      if (script) best = script;
      const words = script.split(/\s+/).filter(Boolean).length;
      if (script && words >= b.min && words <= b.max) return { script, model };
      user = `${lines.join('\n\n')}\n\nLa versione precedente aveva ${words} parole: riscrivila in ${b.target} parole (tra ${b.min} e ${b.max}).\n${script}`;
    }
    if (!best) {
      throw new Error(
        o.targetSec > VIDEO_SCRIPT.maxChapterSec
          ? `Il video ${o.position} è troppo lungo per un solo capitolo (${Math.round(o.targetSec / 6) / 10} min): dividilo in spezzoni da massimo ${VIDEO_SCRIPT.maxChapterSec / 60} minuti.`
          : `Copione del video ${o.position} non generato: riprova.`,
      );
    }
    return { script: best, model };
  }

  private async recordUsage(tenantId: string, courseId: string, importId: string, result: { model: string; usage: { inputTokens: number; outputTokens: number } }) {
    for (const unit of ['INPUT_TOKENS', 'OUTPUT_TOKENS'] as const) {
      await this.meter.record({
        tenantId,
        courseId: meterCourseId(courseId),
        slideImportId: importId,
        provider: 'BEDROCK_LLM',
        model: result.model,
        unit,
        quantity: unit === 'INPUT_TOKENS' ? result.usage.inputTokens : result.usage.outputTokens,
        source: 'slide_script',
      });
    }
  }

  /**
   * Adatta il copione di un video alla sua durata (l'AI lo accorcia o lo allunga mantenendone il
   * senso), con il ritmo misurato sulle clip se disponibile. Operazione leggera, addebitata.
   */
  async fitToDuration(tenantId: string, courseId: string, importId: string, index: number): Promise<SlideScriptsDoc> {
    const manifest = await this.slides.loadManifest(tenantId, courseId, importId);
    const doc = await this.get(tenantId, courseId, importId);
    if (!doc) throw new BadRequestException('Genera prima i copioni');
    const pos = manifest.slides.findIndex((x) => x.index === index);
    const item = manifest.slides[pos];
    const entry = doc.slides.find((x) => x.index === index);
    if (!item?.video || !entry) throw new BadRequestException('Video non trovato');
    const wps = await this.wordsPerSec(tenantId, courseId, importId, doc);
    const targetSec = videoDurationSec(item.video);
    const { script } = await this.billing.run(
      tenantId,
      `kscorm:slide-fit:${importId}:${randomUUID()}`,
      [{ feature: 'text_light', units: 1 }],
      async () => ({
        result: await this.writeVideoScript(tenantId, courseId, importId, {
          index,
          position: pos + 1,
          total: manifest.slides.length,
          targetSec,
          wps,
          mode: item.video!.mode === 'manual' ? 'hint' : item.video!.mode,
          hint: item.video!.hint,
          previous: doc.slides.filter((x) => x.index < index && !x.skip).slice(-2).map((x) => x.script),
          language: doc.language,
          knowledge: null,
          current: entry.script,
        }),
      }),
      { courseId: meterCourseId(courseId) ?? undefined },
    );
    const entries = doc.slides.map((e) => (e.index === index ? { ...buildEntry(index, script, e.skip, e), targetSec, source: e.source } : e));
    const next = this.toDoc(importId, courseId, doc.language, doc.status, doc.model, entries, { ids: doc.knowledgeDocIds, names: doc.knowledgeNames }, doc.glossary);
    next.wordsPerSec = wps;
    await this.save(tenantId, next);
    return next;
  }

  /**
   * Rinumera i copioni per il nuovo assetto dei capitoli. I capitoli nuovi (divisioni, duplicati)
   * partono senza copione e i copioni vanno riapprovati; quelli tolti spariscono.
   */
  async remap(
    tenantId: string,
    courseId: string,
    importId: string,
    plan: Array<{ index: number; origin: number; copy: boolean; durationSec: number }>,
  ): Promise<SlideScriptsDoc> {
    const doc = await this.get(tenantId, courseId, importId);
    if (!doc) throw new BadRequestException('Genera prima i copioni');
    const old = new Map(doc.slides.map((e) => [e.index, e]));
    const entries: SlideScriptEntry[] = plan.map((p) => {
      const src = old.get(p.origin);
      const targetSec = Math.round(p.durationSec * 10) / 10;
      if (p.copy || !src) return { ...buildEntry(p.index, '', false), targetSec, ...(src?.source ? { source: src.source } : {}) };
      return { ...src, index: p.index, targetSec };
    });
    const status = plan.some((p) => p.copy) ? 'draft' : doc.status;
    const next = this.toDoc(importId, courseId, doc.language, status, doc.model, entries, { ids: doc.knowledgeDocIds, names: doc.knowledgeNames }, doc.glossary);
    if (doc.wordsPerSec) next.wordsPerSec = doc.wordsPerSec;
    await this.save(tenantId, next);
    return next;
  }
  /** Aggiorna la durata da coprire di un capitolo (dopo un cambio di tratto): il copione resta, si ritara con «Adatta». */
  async retarget(tenantId: string, courseId: string, importId: string, index: number, targetSec: number): Promise<void> {
    const doc = await this.get(tenantId, courseId, importId);
    if (!doc?.slides.some((x) => x.index === index)) return;
    doc.slides = doc.slides.map((e) => (e.index === index ? { ...e, targetSec: Math.round(targetSec * 10) / 10 } : e));
    await this.save(tenantId, doc);
  }
  /** Copioni dei video fuori misura rispetto alla durata (per bloccare l'approvazione e fermare l'autopilot). */
  async videoFitProblems(doc: SlideScriptsDoc, wps: number): Promise<Array<{ index: number; words: number; max: number; min: number; status: 'long' | 'short' | 'empty' }>> {
    const out: Array<{ index: number; words: number; max: number; min: number; status: 'long' | 'short' | 'empty' }> = [];
    for (const e of doc.slides) {
      if (e.skip || !e.targetSec) continue;
      const f = videoScriptFit(e.words, e.targetSec, wps);
      if (f.status !== 'ok') out.push({ index: e.index, words: e.words, max: f.budget.max, min: f.budget.min, status: f.status });
    }
    return out;
  }

  private toDoc(
    importId: string,
    courseId: string,
    language: string,
    status: 'draft' | 'approved',
    model: string,
    slides: SlideScriptEntry[],
    knowledge: { ids: string[]; names: string[] } | null,
    glossary?: PronunciationEntry[],
  ): SlideScriptsDoc {
    const active = slides.filter((s) => !s.skip);
    return {
      importId,
      courseId,
      language,
      status,
      model,
      updatedAt: new Date().toISOString(),
      knowledgeDocIds: knowledge?.ids ?? [],
      knowledgeNames: knowledge?.names ?? [],
      slides,
      totalWords: active.reduce((n, s) => n + s.words, 0),
      estTotalSec: active.reduce((n, s) => n + s.estSec, 0),
      ...(glossary && glossary.length > 0 ? { glossary } : {}),
    };
  }

  private async save(tenantId: string, doc: SlideScriptsDoc): Promise<void> {
    await this.storage.putObject(this.key(tenantId, doc.courseId, doc.importId), Buffer.from(JSON.stringify(doc)), {
      contentType: 'application/json',
    });
  }

  /** Testo dei documenti di knowledge scelti (devono essere pronti e del tenant). */
  private async loadKnowledge(
    tenantId: string,
    documentIds: string[],
  ): Promise<{ text: string; ids: string[]; names: string[] } | null> {
    const ids = [...new Set(documentIds)];
    if (ids.length === 0) return null;
    const docs = await this.prisma.knowledgeDoc.findMany({ where: { id: { in: ids }, tenantId } });
    if (docs.length !== ids.length) throw new BadRequestException('Uno o più documenti di knowledge non sono stati trovati');
    const notReady = docs.filter((d) => d.status !== 'READY').map((d) => d.filename);
    if (notReady.length > 0) throw new BadRequestException(`Documenti non ancora pronti: ${notReady.join(', ')}`);

    const parts: string[] = [];
    let words = 0;
    for (const d of docs) {
      const content = await this.storage.getObject(d.storageKey);
      const extracted = await this.registry.extract({ filename: d.filename, mimeType: d.mimeType, content });
      const text = extracted.text.trim();
      if (!text) continue;
      words += text.split(/\s+/).filter(Boolean).length;
      parts.push(`### FONTE: ${d.filename}\n${text}`);
    }
    if (parts.length === 0) throw new BadRequestException('I documenti di knowledge non contengono testo utilizzabile');
    if (words > MAX_KNOWLEDGE_WORDS) {
      throw new BadRequestException(
        `Knowledge troppo lunga per il confronto (${words} parole, massimo ${MAX_KNOWLEDGE_WORDS}). ` +
          'Crea prima una «knowledge strutturata» dai documenti e usa quella.',
      );
    }
    return { text: parts.join('\n\n'), ids: docs.map((d) => d.id), names: docs.map((d) => d.filename) };
  }

  /** Una chiamata sull'intero deck; le slide mancanti nella risposta vengono rigenerate una per una. */
  private async callLlm(
    tenantId: string,
    courseId: string,
    manifest: SlideImportManifest,
    language: string,
    knowledge: string | null,
  ): Promise<{ slides: Map<number, LlmSlide>; uncovered: LlmUncovered[]; model: string }> {
    const system = [
      ...BASE_RULES(language),
      ...(knowledge ? KNOWLEDGE_RULES : [LENGTH_SLIDES_ONLY]),
      '',
      'Rispondi SOLO con JSON conforme allo schema, con un elemento per ogni slide ricevuta, nello stesso ordine.',
    ].join('\n');
    const deckText = manifest.slides
      .map((s) => `### Slide ${s.index}\n${s.text.trim() || '(nessun testo: slide solo grafica)'}`)
      .join('\n\n');
    // Il materiale di riferimento ha un tetto: oltre non entrerebbe nel prompt e la richiesta verrebbe rifiutata.
    const knowledgeBlock = knowledge ? `\n\n=== KNOWLEDGE ===\n${knowledge.slice(0, 60_000)}` : '';

    const slides = new Map<number, LlmSlide>();
    let uncovered: LlmUncovered[] = [];
    let model = '';
    const run = async (user: string, maxTokens: number, first: boolean): Promise<void> => {
      const result = await this.llm.generate({
        system,
        messages: [{ role: 'user', content: user }],
        schema: (knowledge ? SCHEMA_KNOWLEDGE : SCHEMA_PLAIN) as unknown as Record<string, unknown>,
        temperature: 0.4,
        maxTokens,
      });
      if (result.finishReason === 'max_tokens') throw new Error('I copioni sono risultati troppo lunghi per essere generati in un colpo. Riprova; se si ripete, dividi la presentazione in parti più piccole.');
      model = result.model;
      for (const unit of ['INPUT_TOKENS', 'OUTPUT_TOKENS'] as const) {
        await this.meter.record({
          tenantId,
          courseId: meterCourseId(courseId),
          slideImportId: manifest.importId,
          provider: 'BEDROCK_LLM',
          model: result.model,
          unit,
          quantity: unit === 'INPUT_TOKENS' ? result.usage.inputTokens : result.usage.outputTokens,
          source: 'slide_script',
        });
      }
      const parsed = parseOutput(result.text);
      for (const item of parsed.slides) slides.set(item.index, item);
      if (first) uncovered = parsed.uncovered;
    };

    await run(`Presentazione (${manifest.slides.length} slide):\n\n${deckText}${knowledgeBlock}`, knowledge ? 16000 : 8000, true);

    // Recupero delle slide non restituite: una chiamata ciascuna, con il deck come contesto.
    for (const s of manifest.slides) {
      if (slides.get(s.index)?.script.trim()) continue;
      this.logger.warn(`Copione mancante per la slide ${s.index}: rigenero singolarmente`);
      await run(
        `Contesto (intera presentazione):\n\n${deckText}${knowledgeBlock}\n\nScrivi SOLO il copione della slide ${s.index} (lascia "uncovered" vuoto).`,
        3000,
        false,
      );
    }
    for (const s of manifest.slides) {
      if (!slides.get(s.index)?.script.trim()) {
        throw new Error(`Generazione copioni incompleta: manca la slide ${s.index}`);
      }
    }
    return { slides, uncovered: uncovered.filter((u) => u.title?.trim() && u.script?.trim()), model };
  }
}

function buildEntry(
  index: number,
  script: string,
  skip: boolean,
  extras: Partial<Pick<SlideScriptEntry, 'usedKnowledge' | 'conflicts' | 'extra'>> = {},
): SlideScriptEntry {
  const words = script.split(/\s+/).filter(Boolean).length;
  const entry: SlideScriptEntry = { index, script, skip, words, estSec: Math.round((words / WORDS_PER_SEC) * 10) / 10 };
  if (extras.usedKnowledge !== undefined) entry.usedKnowledge = extras.usedKnowledge;
  if (extras.conflicts !== undefined) entry.conflicts = extras.conflicts;
  if (extras.extra !== undefined) entry.extra = extras.extra;
  return entry;
}

function parseOutput(text: string): { slides: LlmSlide[]; uncovered: LlmUncovered[] } {
  try {
    const parsed = JSON.parse(text) as { slides?: Array<Record<string, unknown>>; uncovered?: Array<Record<string, unknown>> };
    const slides = (parsed.slides ?? [])
      .filter((s) => Number.isInteger(s.index) && typeof s.script === 'string')
      .map((s) => ({
        index: s.index as number,
        script: (s.script as string).trim(),
        usedKnowledge: s.usedKnowledge === true,
        conflicts: Array.isArray(s.conflicts) ? (s.conflicts as unknown[]).filter((c): c is string => typeof c === 'string') : [],
      }));
    const uncovered = (parsed.uncovered ?? [])
      .filter((u) => typeof u.title === 'string' && typeof u.script === 'string')
      .map((u) => ({
        title: u.title as string,
        summary: typeof u.summary === 'string' ? u.summary : '',
        bullets: Array.isArray(u.bullets) ? (u.bullets as unknown[]).filter((b): b is string => typeof b === 'string') : [],
        script: u.script as string,
      }));
    return { slides, uncovered };
  } catch {
    return { slides: [], uncovered: [] };
  }
}

function languageName(code: string): string {
  const c = code.toLowerCase().slice(0, 2);
  const names: Record<string, string> = {
    it: 'italiano',
    en: 'inglese',
    fr: 'francese',
    de: 'tedesco',
    es: 'spagnolo',
    pt: 'portoghese',
  };
  return names[c] ?? code;
}
