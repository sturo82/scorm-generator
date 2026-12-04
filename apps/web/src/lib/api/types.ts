import type { SocialVoiceOption, SocialSeriesView, SocialPostView, CreateSocialSeries, UpdateSocialSeries, CreateSocialPost, UpdateSocialPost, SavedSocialIdea, SocialChannel, SocialFormat, SocialWebhookView, UpdateSocialWebhook } from '@scorm/contracts';
import type { VoiceLibraryItem, VoiceStudioEstimate, PodcastVoiceProvider, CreatePodcast, CreatePodcastEpisode, SavedPodcastIdea, SuggestPodcastIdeas, PodcastEstimateView, PodcastListItem, PodcastScript, PodcastView, PodcastVoiceOption, PodcastFeedVisibility, UpdatePodcast, UpdatePodcastEpisodes } from '@scorm/contracts';
import type { StartSlidesAutopilot, DashboardSummary, AutopilotView, CourseCreditsView, CourseEstimateInput, CourseEstimateOptions, CourseEstimateView, LessonEstimateView, SlideImportEstimateView, CreditQuoteItem, CreditQuoteView, WalletTransactionsView, WalletView } from '@scorm/contracts';
import type {
  Brief,
  BriefDraft,
  Block,
  Assessment,
  PlanLimits,
  FeatureFlags,
  QuotaResource,
  CourseCostSummary,
  PricingQuote,
  PricingQuoteInput,
  FolderView,
  FolderKind,
  CreateFolder,
  UpdateFolder,
  VideoAssetView,
  ImageAssetView,
  MediaUsage,
  AttachImageAsset,
  UpdateImageAsset,
  CreateExternalVideo,
  UpdateVideoAsset,
  TranscriptCue,
  StockImageResult,
  StockImageSearchResponse,
  AttachStockImageInput,
  AttachStockCoverInput,
  FeedCategory,
} from '@scorm/contracts';

/**
 * Tipi di view dell'API lato client. Riusano gli schema di @scorm/contracts
 * dove possibile (fonte di verità unica con il backend) e aggiungono le forme
 * specifiche delle risposte REST.
 */

/** Motore che legge una voce HeyGen. */
export type VoiceEngineId = 'heygen-voice-1' | 'elevenlabs_v3';

/** Clonazione di una voce da una registrazione (studio voci). */
export interface CloneVoiceInput {
  file: Blob;
  name: string;
  language: string;
  similarity: 'medium' | 'high' | 'extra_high' | 'max';
  removeNoise: boolean;
  consentConfirmed: boolean;
}
export type EditorialStatus = 'DRAFT' | 'IN_REVIEW' | 'APPROVED';
export type ScormProfile = 'SCORM_2004_4TH' | 'SCORM_12';
export type KnowledgeScope = 'GLOBAL' | 'COURSE';
export type IngestStatus = 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';

export interface CourseView {
  id: string;
  title: string;
  description: string;
  language: string;
  status: EditorialStatus;
  brief: BriefDraft | null;
  /** URL firmato della copertina generata, se presente. */
  coverImageUrl?: string;
  /** Attribuzione della copertina se da libreria stock (credito autore). */
  coverAttribution?: { provider: string; authorName: string; authorUrl?: string; sourceUrl?: string };
  /** Punto focale verticale della copertina (0-100, centro=50). */
  coverPosition?: number;
  /** Id dell'import delle slide se il corso nasce dal percorso "da slide": apre lo Studio video. */
  slidesImportId?: string;
  /** Stile delle micro-interazioni del corso: 'sober' (default) | 'lively'. */
  interactionStyle?: 'sober' | 'lively';
  /** Posizione del menu di navigazione: 'side' (default) | 'top'. */
  navPosition?: 'side' | 'top';
  /** Preferenza motore TTS narrazione: 'standard' | 'neural' (assente = default). */
  speechEngine?: 'standard' | 'neural' | 'generative';
  /** Brand primario del corso (colori/logo/accenti in anteprima + export). */
  primaryBrandId?: string;
  /** Docente/relatore del corso (header sempre visibile). */
  instructor?: { name: string; role?: string; avatarUrl?: string };
  /** Cartella di organizzazione (null = radice). */
  folderId?: string | null;
  /** Tipo di corso (video con avatar, pillole, studio…). */
  kind?: import('@scorm/contracts').CourseKind;
  /** Opt-in di condivisione verso il catalogo integrazioni (B2B). */
  shareable?: boolean;
  /** Autore del corso (assente per i corsi precedenti alla tracciatura). */
  createdBy?: { id: string; name: string };
}

export interface ModuleView {
  id: string;
  title: string;
  summary?: string | null;
  /** Obiettivi didattici del modulo (overview). */
  objectives?: string[];
  /** URL firmato della copertina del modulo, se generata. */
  coverImageUrl?: string;
  position: number;
  status: EditorialStatus;
  lessons: LessonView[];
}

export interface LessonView {
  id: string;
  title: string;
  position: number;
  status: EditorialStatus;
  objectives: string[];
  blocks: Block[];
  updatedAt: string;
  /** URL firmato della narrazione audio generata, se presente. */
  narrationUrl?: string;
  /**
   * Formato didattico della lezione (fonte di verità per-lezione):
   * 'pillola' | 'video_first' | 'standard'. Assente nei corsi storici → si
   * deriva dai flag videoFirst/pillola.
   */
  format?: 'pillola' | 'pillola_interattiva' | 'video_first' | 'standard';
  /**
   * True se i contenuti della lezione sono OBSOLETI rispetto agli input correnti
   * (formato/obiettivi/taglio/tono/fonti cambiati dopo l'ultima generazione):
   * la lezione è "da rigenerare". Calcolato server-side. Assente = stato noto/ok.
   */
  contentStale?: boolean;
  /** Lezione video-first (incentrata su un video). DERIVATO da format. */
  videoFirst?: boolean;
  /** Lezione "pillola": layout a contenitore scorrevole con card per blocco. DERIVATO da format. */
  pillola?: boolean;
}

/** Formato didattico per-lezione (allineato a LessonFormat dei contracts). */
export type LessonFormatValue = 'pillola' | 'pillola_interattiva' | 'video_first' | 'standard';

/** Chunk della knowledge per il widget RAG "Chiedi al corso". */
export interface RagChunk {
  text: string;
  documentName: string;
  section?: string;
  /** Origine del chunk: per i contenuti del corso, riferimento alla lezione. */
  ref?: {
    kind: 'lesson' | 'knowledge';
    lessonId?: string;
    moduleIndex?: number;
    lessonIndex?: number;
  };
}

/** Chunk + embeddings neurali del corso (per la ricerca semantica in anteprima). */
export interface RagEmbeddingsView {
  chunks: RagChunk[];
  /** Id del modello di embedding (deve combaciare col pacchetto SCORM). */
  model: string;
  /** Dimensione dei vettori (es. 384). */
  dim: number;
  /** Numero di chunk (== embeddings se presenti). */
  count: number;
  /** Embeddings int8 quantizzati (scala 127) in base64, o null se non disponibili. */
  embeddingsB64: string | null;
}

export interface KnowledgeDocView {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  scope: KnowledgeScope;
  courseId: string | null;
  status: IngestStatus;
  /** Perché l'elaborazione è fallita e cosa fare (solo documenti in errore). */
  error?: string | null;
}

export interface BrandView {
  id: string;
  tenantId: string;
  name: string;
  assets: { logoPrimaryUrl: string; logoInverseUrl?: string; faviconUrl?: string };
  colors: Record<string, string>;
  typography: { fontFamilyHeading: string; fontFamilyBody: string; webFontUrls?: string[] };
  voice?: { tone: string; dosAndDonts?: string[] };
  /**
   * URL del logo risolto per la sola visualizzazione: quando il logo è stato
   * caricato (assets.logoPrimaryUrl inizia con "storage:") il server fornisce
   * qui un URL firmato temporaneo. Null se non c'è logo o non risolvibile.
   */
  logoDisplayUrl?: string | null;
  /** Brand predefinito del tenant: applicato ai corsi senza un brand scelto e ai corsi nuovi. */
  isDefault?: boolean;
}

export interface QuotaStatus {
  resource: QuotaResource;
  limit: number | null;
  current: number;
  remaining: number | null;
}

export interface UsageView {
  featureFlags: FeatureFlags;
  quotas: QuotaStatus[];
}

export interface AuditEventView {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  userId: string | null;
  createdAt: string;
}

export interface ExportResultView {
  packageId: string;
  version: number;
  downloadUrl: string;
  sizeBytes: number;
  warnings: string[];
}

export interface CourseOutlineView {
  title: string;
  description: string;
  language: string;
  modules: Array<{
    title: string;
    summary?: string;
    lessons: Array<{ title: string; objectives: string[]; suggestedBlockTypes: string[] }>;
    hasIntermediateAssessment: boolean;
  }>;
  hasFinalAssessment: boolean;
}

/** Avvio di un job di generazione asincrono: ritorna l'id per il polling. */
export interface JobRef {
  jobId: string;
}

/** Esito della creazione di un corso da argomento via feed RSS. */
export interface CreateCourseFromRssResult {
  courseId: string;
  /** Articoli (storie distinte) importati come knowledge. */
  importedCount: number;
  /** Candidati esaminati prima di filtro e dedup. */
  candidatesExamined: number;
  /** Feed non recuperati, con motivo. */
  failedFeeds: Array<{ url: string; reason: string }>;
  /** True se è stata generata una bozza di brief dalla knowledge. */
  briefDrafted: boolean;
}

/** Esito della creazione di un corso DAL MIO MATERIALE (knowledge selezionata). */
export interface CreateCourseFromKnowledgeResult {
  courseId: string;
  /** Documenti knowledge collegati come fonti del corso. */
  importedCount: number;
  /** True se è stata generata una bozza di brief. */
  briefDrafted: boolean;
}

/** Pre-sommario del corso mostrato prima della generazione. */
export interface RssPreviewResult {
  proposedTitle: string;
  description: string;
  keyConcepts: string[];
  suggestedLessons: string[];
  /** Pubblico destinatario (fornito dall'utente o proposto dall'anteprima). */
  proposedAudience: string;
  /** Tono di voce (fornito dall'utente o proposto dall'anteprima). */
  proposedTone: string;
  /** Taglio/scope del corso (fornito dall'utente o proposto dall'anteprima). */
  proposedScope: string;
  sources: string[];
  examined: number;
}

/** Feed RSS personalizzato salvato dal tenant. */
export interface TenantFeedView {
  id: string;
  url: string;
  name: string;
  createdAt: string;
}

/** Un avatar HeyGen selezionabile per la generazione video. */
export interface AvatarOption {
  id: string;
  name: string;
  previewUrl?: string;
  gender?: string;
  /** 'mine' = avatar dell'account; 'stock' = catalogo HeyGen. */
  source?: 'mine' | 'stock';
  /** Tipologia dell'avatar (es. "PHOTO", "PUBLIC"), per raggruppare. */
  groupType?: string;
  /** Nome del gruppo/personaggio di appartenenza. */
  group?: string;
  /** Id del personaggio (per eliminazione e consenso). */
  groupId?: string;
}

/** Avatar dell'account come personaggio, con stato di creazione e consenso. */
export interface AvatarGroupView {
  groupId: string;
  name: string;
  previewUrl?: string;
  gender?: string;
  kind: 'digital_twin' | 'photo' | 'prompt' | 'unknown';
  status: 'processing' | 'pending_consent' | 'completed' | 'failed';
  /** Consenso del digital twin (null per foto e descrizione). */
  consentStatus: 'pending' | 'accepted' | 'rejected' | null;
  /** Look utilizzabili. */
  looks: number;
  error?: string;
  /** Dichiarazione di consenso registrata alla creazione. */
  attested: boolean;
  /** A chi appartiene l'avatar. */
  access: AvatarAccessView;
}

/** A chi appartiene un avatar e chi lo può usare. */
export interface AvatarAccessView {
  tenantId: string;
  tenantName: string;
  /** Vuoto = tutti gli utenti dell'azienda. */
  userIds: string[];
  /** True se chi guarda può cambiare l'assegnazione. */
  canManage: boolean;
}

/** Aziende e utenti tra cui scegliere per assegnare un avatar. */
export interface AvatarAccessTargets {
  tenants: Array<{ id: string; name: string }>;
  users: Array<{ id: string; tenantId: string; email: string; displayName: string | null }>;
  /** True se si può scegliere anche l'azienda (solo la piattaforma). */
  canPickTenant: boolean;
}

/** Link per far registrare il consenso alla persona ritratta in un digital twin (valido 24 ore). */
export interface AvatarConsentRequest {
  consentStatus: 'pending' | 'accepted' | 'rejected' | null;
  url?: string;
}

/** Una voce HeyGen selezionabile per la generazione video. */
export interface VoiceOption {
  id: string;
  name: string;
  language?: string;
  gender?: string;
  /** URL anteprima audio della voce, se disponibile. */
  previewUrl?: string;
}

/** Una pagina di risultati con cursore per la pagina successiva. */
export interface Page<T> {
  items: T[];
  nextToken?: string;
}

/** Esito della creazione di un avatar (asincrona: look in 'processing'). */
export interface CreateAvatarResult {
  /** Id del look (= avatar da usare nella generazione video). */
  avatarId: string;
  /** Id del gruppo (per l'eliminazione). */
  groupId: string;
  name: string;
  /** 'processing' | 'completed' | 'failed'. */
  status: string;
  previewUrl?: string;
  /** Engine supportati dal look (es. ['avatar_iii','avatar_iv','avatar_v']). */
  supportedEngines?: string[];
}

/** Stato di un look avatar durante/dopo la creazione (polling). */
export interface AvatarLookStatus {
  status: 'processing' | 'completed' | 'failed';
  previewUrl?: string;
  supportedEngines?: string[];
  reason?: string;
}

/** Esito dell'avvio della generazione video avatar (asincrona, poi polling). */
export interface GenerateVideoRef {
  status: 'processing';
  blockId: string;
  jobRef: string;
  /** Video ancora disponibili nella quota mensile dopo questa richiesta. */
  remainingThisMonth: number;
}

export type JobStatus = 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED';

/** Stato di un job di generazione AI (polling). */
export interface JobView {
  id: string;
  type: string;
  status: JobStatus;
  /** Lezione associata (job per-lezione), per ricollegare lo stato UI. */
  lessonId?: string;
  error?: string;
  createdAt: string;
  finishedAt?: string;
}

/** Corso del tenant con generazione attiva (badge "in generazione"). */
export interface ActiveCourseJobs {
  courseId: string;
  jobs: number;
}

/** Interfaccia dell'API client: implementata da adapter reale e mock. */
/** Vista leggera di un assessment per l'indice dell'anteprima. */
export interface AssessmentIndexView {
  id: string;
  title: string;
  scope: 'intermediate' | 'final';
  moduleId?: string;
}

/** Ruoli utente (gerarchia OWNER ⊇ ADMIN ⊇ EDITOR ⊇ VIEWER). */
export type AppUserRole = 'OWNER' | 'ADMIN' | 'EDITOR' | 'VIEWER';

/** Vista di un utente del tenant per il pannello admin. */
export interface AdminUserView {
  id: string;
  email: string;
  displayName: string | null;
  role: AppUserRole;
  createdAt: string;
}

import type {
  SlideScriptEntry,
  SlideImportView,
  SlideScriptsDoc,
  SlideClipsEstimate,
  SlideChangesView,
  VideoTiming,
  SlideClipsView,
  StartSlideClipsInput,
  SlideLessonView,
  SlideAvatarType,
  SlideSection,
  SlideScriptsGeneration,
  SlideScriptsResponse,
  PipPosition,
  SlideShot,
  SlideLayout,
  SlideDirectionItem,
  PronunciationEntry,
  SlideCardChoice,
  ChapterArrangement,
} from './slides-types';
export type {
  ChapterArrangement,
  SlideShot,
  SlideLayout,
  SlideDirectionItem,
  PronunciationEntry,
  SlideCardChoice,
  PipPosition,
  SlideScriptsGeneration,
  SlideScriptsResponse,
  SlideSection,
  SlideScriptEntry,
  SlideImportView,
  SlideScriptsDoc,
  SlideClipsEstimate,
  SlideChangesView,
  VideoTiming,
  SlideClipsView,
  StartSlideClipsInput,
  SlideLessonView,
  SlideAvatarType,
};

/** Disposizione del video slide+avatar e posizioni del cerchio avatar (layout pip). */
export interface SlideLayoutChoice {
  layout?: SlideLayout;
  pipPosition?: PipPosition;
  slidePositions?: Record<string, PipPosition>;
  slideShots?: Record<string, SlideShot>;
  /** Inquadratura della persona nella clip (punto al centro in % e zoom). */
  avatarFrame?: { x?: number; y?: number; zoom?: number };
  /** Resa dell'avatar: dimensione, forma, bordo, ombra e correzione dell'immagine. */
  avatarLook?: Partial<import('@scorm/contracts').AvatarLook>;
  /** Resa e inquadratura dell'avatar per singole slide (chiave = numero della slide). */
  slideLooks?: Record<string, Partial<import('@scorm/contracts').AvatarLook>>;
  slideFrames?: Record<string, { x?: number; y?: number; zoom?: number }>;
  /** Sottotitoli incisi nel video (default no: c'è la trascrizione e il CC del player). */
  burnCaptions?: boolean;
  /** Copertina e finale: `null` le toglie (solo rimontaggio). */
  cover?: SlideCardChoice | null;
  outro?: SlideCardChoice | null;
  /** Brand per colori e logo (libreria). */
  brandId?: string | null;
}

export interface ApiClient {
  // Corsi
  listCourses(filter?: { folderId?: string | 'root'; q?: string }): Promise<CourseView[]>;
  getCourse(id: string): Promise<CourseView>;
  createCourse(input: { title: string; description?: string; language: string }): Promise<CourseView>;
  /**
   * Crea un corso da un ARGOMENTO: cerca notizie pertinenti sui feed (predefiniti
   * e/o del tenant), seleziona semanticamente gli articoli, ingerisce come
   * knowledge e autocompila il brief.
   */
  createCourseFromRss(input: {
    topic: string;
    title?: string;
    language: string;
    source: 'everywhere' | 'mine';
    category?: FeedCategory;
    audience?: string;
    tone?: string;
    scope?: string;
    /** Anteprima congelata approvata dall'autore (coerenza con il wizard). */
    preview?: RssPreviewResult;
    maxArticles: number;
    /** Formato per-lezione di DEFAULT scelto nell'onboarding. */
    lessonFormatDefault?: LessonFormatValue;
    /** Eccezioni di formato per-lezione per titolo (onboarding). */
    lessonFormatHints?: Record<string, LessonFormatValue>;
    requestedAssessments?: Array<'intermediate' | 'final'>;
  }): Promise<CreateCourseFromRssResult>;
  /** Anteprima (pre-sommario) del corso da un argomento, senza crearlo. */
  previewCourseFromRss(input: {
    topic: string;
    language: string;
    source: 'everywhere' | 'mine';
    category?: FeedCategory;
    audience?: string;
    tone?: string;
    scope?: string;
  }): Promise<RssPreviewResult>;
  /** Anteprima del corso DAL MIO MATERIALE (knowledge selezionata), senza crearlo. */
  previewCourseFromKnowledge(input: {
    documentIds: string[];
    language: string;
    topic?: string;
    audience?: string;
    tone?: string;
    scope?: string;
  }): Promise<RssPreviewResult>;
  /** Crea un corso DAL MIO MATERIALE (documenti knowledge scelti come fonti). */
  createCourseFromKnowledge(input: {
    documentIds: string[];
    language: string;
    topic?: string;
    title?: string;
    audience?: string;
    tone?: string;
    scope?: string;
    preview?: RssPreviewResult;
    lessonFormatDefault?: LessonFormatValue;
    lessonFormatHints?: Record<string, LessonFormatValue>;
    requestedAssessments?: Array<'intermediate' | 'final'>;
  }): Promise<CreateCourseFromKnowledgeResult>;
  deleteCourse(id: string): Promise<void>;

  // Feed RSS personalizzati del tenant (per la creazione corsi da argomento).
  listTenantFeeds(): Promise<TenantFeedView[]>;
  addTenantFeed(input: { url: string; name?: string }): Promise<TenantFeedView>;
  removeTenantFeed(id: string): Promise<void>;
  saveBrief(courseId: string, brief: Brief): Promise<CourseView>;
  saveBriefDraft(courseId: string, draft: BriefDraft): Promise<CourseView>;
  updateCourseSettings(
    courseId: string,
    settings: {
      interactionStyle?: 'sober' | 'lively';
      navPosition?: 'side' | 'top';
      speechEngine?: 'standard' | 'neural' | 'generative';
      coverPosition?: number;
      primaryBrandId?: string;
      instructor?: { name?: string; role?: string; avatarKey?: string };
    },
  ): Promise<CourseView>;
  uploadInstructorAvatar(courseId: string, file: File): Promise<{ avatarKey: string; avatarUrl: string }>;
  /** Opt-in di condivisione del corso verso il catalogo integrazioni (B2B). */
  setCourseShareable(courseId: string, shareable: boolean): Promise<CourseView>;
  listModules(courseId: string): Promise<ModuleView[]>;
  listAssessments(courseId: string): Promise<AssessmentIndexView[]>;
  /** Assessment completo con le domande (anteprima autore). */
  getAssessment(courseId: string, assessmentId: string): Promise<Assessment>;
  /** Elimina un assessment del corso. */
  deleteAssessment(courseId: string, assessmentId: string): Promise<void>;
  /** Ripara i test intermedi orfani: li collega al modulo e rimuove i duplicati. */
  repairAssessments(courseId: string): Promise<{ linked: number; removedDuplicates: number }>;
  /** Genera (asincrono) un assessment: scope e, per gli intermedi, moduleId. */
  generateAssessment(courseId: string, input: { scope: 'intermediate' | 'final'; moduleId?: string; focus?: string }): Promise<JobRef>;
  addModule(courseId: string, input: { title: string; summary?: string }): Promise<ModuleView>;
  addLesson(courseId: string, moduleId: string, input: { title: string }): Promise<LessonView>;
  /** Riordina moduli e lezioni: ogni modulo con le sue lezioni nel nuovo ordine. */
  reorderStructure(courseId: string, modules: Array<{ id: string; lessonIds: string[] }>): Promise<ModuleView[]>;
  deleteModule(courseId: string, moduleId: string): Promise<void>;
  deleteLesson(courseId: string, moduleId: string, lessonId: string): Promise<void>;
  /** Materializza l'outline generato dall'AI in moduli/lezioni (idempotente). */
  applyOutline(courseId: string): Promise<ModuleView[]>;

  // Generazione (asincrona: ritorna { jobId }, poi polling via getJob)
  generateOutline(courseId: string): Promise<JobRef>;
  generateLessonContent(courseId: string, lessonId: string, toneInstruction?: string): Promise<JobRef>;
  /** Genera i contenuti di TUTTE le lezioni vuote in un unico job server-side. */
  generateAllContent(courseId: string): Promise<JobRef>;
  /** Genera TUTTI i test mancanti (di cui esiste il contenuto) in un unico job. */
  generateAllAssessments(courseId: string): Promise<JobRef>;
  /** Corsi del tenant con generazione attiva (per il badge "in generazione"). */
  listActiveCourseIds(): Promise<ActiveCourseJobs[]>;
  /** Carica un video dell'utente e lo associa al segnaposto video di un block. */
  uploadLessonVideo(courseId: string, lessonId: string, blockId: string, file: File): Promise<{ storageKey: string; url: string }>;
  // Media: ancora sincrone (durata contenuta); ritornano il risultato diretto.
  generateLessonImages(courseId: string, lessonId: string): Promise<{ generated: number; skipped: number; failed: number; warnings: string[] }>;
  generateLessonNarration(courseId: string, lessonId: string, engine?: 'standard' | 'neural'): Promise<{ url: string; bytes: number; voice: string }>;
  generateCover(courseId: string): Promise<{ url: string }>;
  generateModuleCover(courseId: string, moduleId: string): Promise<{ url: string }>;

  // Job di generazione (polling)
  getJob(courseId: string, jobId: string): Promise<JobView>;
  listActiveJobs(courseId: string): Promise<JobView[]>;

  // Editor HITL
  editLessonBlocks(courseId: string, lessonId: string, blocks: Block[], expectedUpdatedAt: string): Promise<LessonView>;
  setStatus(courseId: string, entity: 'course' | 'module' | 'lesson' | 'assessment', entityId: string, status: EditorialStatus): Promise<void>;
  /** Applica uno stato (default APPROVED) a tutto il corso: moduli, lezioni, assessment. */
  setStatusAll(courseId: string, status: EditorialStatus): Promise<{ modules: number; lessons: number; assessments: number }>;
  setLessonVideoFirst(courseId: string, moduleId: string, lessonId: string, videoFirst: boolean): Promise<void>;
  setLessonFormat(courseId: string, moduleId: string, lessonId: string, format: LessonFormatValue): Promise<void>;
  /** Chunk della knowledge del corso per il widget RAG (anteprima). */
  getRagChunks(courseId: string): Promise<RagChunk[]>;
  /** Chunk + embeddings neurali del corso per la ricerca semantica in anteprima. */
  getRagEmbeddings(courseId: string): Promise<RagEmbeddingsView>;

  // Knowledge
  listKnowledge(scope?: KnowledgeScope, courseId?: string): Promise<KnowledgeDocView[]>;
  uploadKnowledge(file: File, scope: KnowledgeScope, courseId?: string): Promise<KnowledgeDocView>;
  structureKnowledge(input: { documentIds: string[]; title: string; scope: KnowledgeScope; courseId?: string; language?: string }): Promise<KnowledgeDocView>;
  deleteKnowledge(id: string): Promise<void>;
  /** Ri-processa un documento (es. dopo FAILED): ri-accoda l'ingestion. */
  reprocessKnowledge(id: string): Promise<KnowledgeDocView>;
  /** URL firmato per scaricare il file originale della knowledge. */
  getKnowledgeDownloadUrl(id: string): Promise<string>;

  // Brand
  listBrands(): Promise<BrandView[]>;
  /** Imposta (o toglie, con null) il brand predefinito del tenant. */
  setDefaultBrand(brandId: string | null): Promise<{ defaultBrandId: string | null }>;
  getBrand(id: string): Promise<BrandView>;
  createBrand(def: Omit<BrandView, 'id' | 'tenantId'>): Promise<BrandView>;
  updateBrand(id: string, def: Omit<BrandView, 'id' | 'tenantId'>): Promise<BrandView>;
  deleteBrand(id: string): Promise<void>;
  /** Carica un file immagine come logo del brand; ritorna il brand aggiornato. */
  uploadBrandLogo(id: string, file: File): Promise<BrandView>;

  // Export
  exportCourse(courseId: string, brandId: string, profile: ScormProfile, allowUnapproved?: boolean, includeSemanticSearch?: boolean): Promise<ExportResultView>;

  // Usage / audit
  getUsage(): Promise<UsageView>;
  /** Saldo del wallet a crediti (solo se l'azienda paga a crediti). */
  getWallet(): Promise<WalletView>;
  /** Preventivo (tetto garantito) di un corso da creare. */
  estimateCourse(input: Partial<CourseEstimateInput>): Promise<CourseEstimateView>;
  /** Quanto manca per completare un corso esistente. */
  estimateExistingCourse(courseId: string): Promise<CourseEstimateView>;
  /** Generazione automatica del corso: stato (null se mai avviata), avvio, ripresa, annullamento. */
  getAutopilot(courseId: string): Promise<AutopilotView | null>;
  startAutopilot(courseId: string, input: { reviewStructure: boolean; options?: Partial<CourseEstimateOptions>; slides?: StartSlidesAutopilot }): Promise<AutopilotView>;
  resumeAutopilot(courseId: string): Promise<AutopilotView>;
  cancelAutopilot(courseId: string): Promise<AutopilotView>;
  dismissAutopilot(courseId: string): Promise<void>;
  /** Preventivo massimo di un video da slide prima dei copioni. */
  estimateSlideImport(courseId: string, importId: string, sections: boolean, opts?: { engine?: string; avatarType?: string }): Promise<SlideImportEstimateView>;
  /** Riepilogo della dashboard: numeri, corsi recenti con copertina, consumo di crediti. */
  getDashboardSummary(): Promise<DashboardSummary>;
  /** Prezzi massimi delle operazioni di una lezione. */
  estimateLesson(courseId: string, lessonId: string): Promise<LessonEstimateView>;
  /** Conferma il preventivo del corso come budget (con le opzioni scelte). */
  confirmCourseBudget(courseId: string, options?: Partial<CourseEstimateOptions>): Promise<CourseEstimateView>;
  /** Crediti addebitati per un corso, per funzione. */
  getCourseCredits(courseId: string): Promise<CourseCreditsView>;
  /** Movimenti che cambiano il saldo del wallet aziendale o personale. */
  getWalletTransactions(wallet: 'company' | 'personal', page: number): Promise<WalletTransactionsView>;
  /** Preventivo in crediti di una generazione. */
  quoteCredits(items: CreditQuoteItem[]): Promise<CreditQuoteView>;
  /** Registrazione di un account personale: se è aperta e quale captcha usare. */
  getSignupConfig(): Promise<{ enabled: boolean; captcha: { provider: 'turnstile'; siteKey: string } | null }>;
  signup(input: { email: string; captchaToken?: string; website?: string }): Promise<{ ok: true }>;
  /** Sceglie il wallet che paga le generazioni (azienda o personale). */
  setWalletPayer(payer: 'COMPANY' | 'PERSONAL'): Promise<WalletView>;
  /** Pagina di pagamento per ricaricare il wallet personale. */
  startWalletTopup(amountEur: number): Promise<{ url: string; testMode: boolean }>;
  listAudit(): Promise<AuditEventView[]>;

  // Costi / pricing
  getCourseCost(courseId: string): Promise<CourseCostSummary>;
  getCourseQuote(courseId: string, input: PricingQuoteInput): Promise<CourseQuoteView>;

  // Cartelle
  listFolders(kind?: FolderKind): Promise<FolderView[]>;
  createFolder(input: CreateFolder): Promise<FolderView>;
  updateFolder(id: string, input: UpdateFolder): Promise<FolderView>;
  deleteFolder(id: string): Promise<void>;
  moveCourse(courseId: string, folderId: string | null): Promise<void>;
  movePodcast(podcastId: string, folderId: string | null): Promise<void>;


  // Gestione utenti del tenant (admin): elenco e invito
  listUsers(): Promise<AdminUserView[]>;
  createUser(input: { email: string; displayName?: string; role: AppUserRole }): Promise<AdminUserView>;

  // Libreria video per-tenant
  listVideos(filter?: { source?: string; channel?: string }): Promise<VideoAssetView[]>;
  listVideoChannels(): Promise<string[]>;
  createExternalVideo(input: CreateExternalVideo): Promise<VideoAssetView>;
  uploadVideoAsset(file: File, meta?: { title?: string; channel?: string }): Promise<VideoAssetView>;
  updateVideoAsset(id: string, input: UpdateVideoAsset): Promise<VideoAssetView>;
  deleteVideoAsset(id: string): Promise<void>;
  /** Libreria immagini: elenco (con i luoghi d'uso), upload, modifica, eliminazione e riuso. */
  listImages(): Promise<ImageAssetView[]>;
  uploadImageAsset(file: File): Promise<ImageAssetView>;
  updateImageAsset(id: string, patch: UpdateImageAsset): Promise<ImageAssetView>;
  deleteImageAsset(id: string): Promise<void>;
  attachImageAsset(id: string, target: AttachImageAsset): Promise<{ attached: true }>;
  setVideoThumbnail(id: string, file: Blob): Promise<VideoAssetView>;
  clearVideoThumbnail(id: string): Promise<VideoAssetView>;
  /** Collega un video della libreria a un block video_checkpoint di una lezione. */
  attachVideoFromLibrary(courseId: string, lessonId: string, blockId: string, videoAssetId: string): Promise<void>;
  /** Salva/corregge a mano la trascrizione (cue con timestamp) di un block video. */
  setVideoTranscript(
    courseId: string,
    lessonId: string,
    blockId: string,
    transcript: TranscriptCue[],
  ): Promise<void>;
  /**
   * (Ri)avvia la trascrizione AUTOMATICA del video già presente nel block, senza
   * rigenerarlo. Asincrono: ritorna { status:'processing' }; l'esito arriva nel
   * payload del block (transcriptStatus) via refetch dei moduli.
   */
  retranscribeVideo(courseId: string, lessonId: string, blockId: string): Promise<{ status: 'processing' }>;

  // Generazione video con avatar parlante (HeyGen) — paginati (prima pagina
  // veloce, poi 'Carica altri' col token; ricerca via query q).
  /** Elenca una PAGINA di avatar (no quota). source: 'mine'|'stock'; token: cursore; q: ricerca. */
  listVideoAvatars(
    courseId: string,
    opts?: { source?: 'mine' | 'stock'; token?: string; q?: string },
  ): Promise<Page<AvatarOption>>;
  /** Elenca una PAGINA di voci (no quota), filtrate per lingua. token: cursore; q: ricerca. */
  listVideoVoices(
    courseId: string,
    opts?: { language?: string; token?: string; q?: string },
  ): Promise<Page<VoiceOption>>;
  /**
   * Avvia (asincrono) la generazione di un video avatar per un concetto della
   * lezione, in alternativa al testo. Il rendering prosegue lato server: lo
   * stato è nel payload del block (videoGenStatus), da seguire via refetch.
   */
  generateConceptVideo(
    courseId: string,
    lessonId: string,
    blockId: string,
    input?: { avatarId?: string; voiceId?: string; script?: string },
  ): Promise<GenerateVideoRef>;
  /**
   * Genera i mini-cartoon delle scene di una pillola (branching_scenario) con
   * Nova Reel. Senza nodeId genera tutte le scene con video segnaposto; con
   * nodeId solo quella scena. Asincrono: polling via refetch dei moduli.
   */
  generateScenesCartoon(
    courseId: string,
    lessonId: string,
    blockId: string,
    nodeId?: string,
  ): Promise<{ started: number; remainingThisMonth: number }>;

  // Gestione avatar HeyGen del tenant (Impostazioni → Avatar). Creazione a
  // pagamento una tantum; lettura della lista senza quota.
  /** Elenca gli avatar dell'account (i "miei"). `q` cerca per nome. */
  listMyAvatars(q?: string, refresh?: boolean): Promise<Page<AvatarOption>>;
  /** Crea un avatar da FOTO (upload immagine). Asincrono: look in 'processing'. */
  createPhotoAvatar(name: string, file: File, consentConfirmed: boolean): Promise<CreateAvatarResult>;
  /** Crea un digital twin da un video (a pagamento una tantum). */
  createDigitalTwin(name: string, file: File, consentConfirmed: boolean, onProgress?: (fraction: number) => void): Promise<CreateAvatarResult>;
  /** Cosa può creare l'utente corrente (digital twin solo per gli utenti Knowkube). */
  getAvatarCapabilities(): Promise<{ canCreateTwin: boolean }>;
  /** Avatar come personaggi con stato e consenso (anche quelli non ancora utilizzabili). */
  listAvatarGroups(refresh?: boolean): Promise<AvatarGroupView[]>;
  /** Aziende e utenti a cui assegnare un avatar. */
  getAvatarAccessTargets(): Promise<AvatarAccessTargets>;
  /** Cambia a chi appartiene un avatar (utenti vuoti = tutta l'azienda). */
  setAvatarAccess(groupId: string, input: { tenantId?: string; userIds: string[] }): Promise<AvatarAccessView>;
  /** Avvia o rinnova la raccolta del consenso di un digital twin. */
  requestAvatarConsent(groupId: string): Promise<AvatarConsentRequest>;
  /** Crea un avatar da PROMPT testuale. Asincrono: look in 'processing'. */
  createPromptAvatar(name: string, prompt: string): Promise<CreateAvatarResult>;
  /** Stato di un look avatar in creazione (polling fino a 'completed'/'failed'). */
  getAvatarLook(lookId: string): Promise<AvatarLookStatus>;
  /** Elimina un avatar del tenant (per groupId). Non rimborsa il costo. */
  deleteAvatar(groupId: string): Promise<void>;

  // Immagini stock royalty-free (Pexels/Unsplash astratti)
  /** Cerca immagini stock per query testuale (provider configurato lato server). */
  searchStockImages(courseId: string, q: string): Promise<StockImageSearchResponse>;
  /** Scarica e collega un'immagine stock a un block immagine di una lezione. */
  attachStockImage(
    courseId: string,
    lessonId: string,
    input: AttachStockImageInput,
  ): Promise<{ attached: true; url: string }>;
  /** Carica un'immagine dal PC e la collega a un block immagine della lezione. */
  uploadBlockImage(
    courseId: string,
    lessonId: string,
    input: { blockId: string; file: File; mediaIndex?: number; alt?: string },
  ): Promise<{ attached: true; url: string }>;
  /** Imposta un'immagine stock come copertina del corso. */
  attachStockCover(courseId: string, input: AttachStockCoverInput): Promise<{ attached: true; url: string }>;
  /** Imposta un'immagine stock come copertina di un modulo. */
  attachStockModuleCover(
    courseId: string,
    moduleId: string,
    input: AttachStockCoverInput,
  ): Promise<{ attached: true; url: string }>;
  /** Carica un'immagine dal PC e la imposta come copertina del corso. */
  uploadCover(courseId: string, file: File): Promise<{ attached: true; url: string }>;
  /** Carica un'immagine dal PC e la imposta come copertina di un modulo. */
  uploadModuleCover(courseId: string, moduleId: string, file: File): Promise<{ attached: true; url: string }>;
  /** Scambia un ticket SSO monouso con una sessione utente (Scenario 2). */
  redeemSso(ticket: string): Promise<SsoRedeemResult>;

  // Video-lezione da slide (PDF + avatar)
  importSlides(courseId: string, file: File, language?: string): Promise<SlideImportView>;
  getSlideImport(courseId: string, importId: string): Promise<SlideImportView>;
  /** Import "da video": crea l'import vuoto, aggiunge un video alla volta, poi ordine e copioni. */
  createVideoImport(courseId: string, input: { title?: string; language?: string }): Promise<SlideImportView>;
  addImportVideo(
    courseId: string,
    importId: string,
    /** `sourceId` al posto di `file`: nuovo spezzone di un video già caricato (nessun nuovo invio del file). */
    input: { file?: File; sourceId?: string; poster: Blob; frames: Blob[]; durationSec: number },
    onProgress?: (fraction: number) => void,
  ): Promise<SlideImportView>;
  updateImportVideos(courseId: string, importId: string, input: import('@scorm/contracts').UpdateVideoImport): Promise<SlideImportView>;
  /** Nuovo assetto dei capitoli a copioni generati: `from` è l'indice attuale; `copy` crea un capitolo nuovo (divisione, duplicato). */
  arrangeImportChapters(courseId: string, importId: string, chapters: ChapterArrangement[]): Promise<SlideImportView>;
  /** Tratto di un capitolo, anche a copioni generati (`null` = video intero). */
  trimImportVideo(courseId: string, importId: string, index: number, trim: { start: number; end: number } | null): Promise<SlideImportView>;
  // --- Social ----------------------------------------------------------------
  listSocialSeries(): Promise<SocialSeriesView[]>;
  listSocialVoices(language: string): Promise<SocialVoiceOption[]>;
  getSocialCapabilities(): Promise<{ stockVideo: boolean; premiumImages?: boolean }>;
  getSocialSeries(id: string): Promise<SocialSeriesView>;
  createSocialSeries(input: CreateSocialSeries): Promise<SocialSeriesView>;
  updateSocialSeries(id: string, input: UpdateSocialSeries): Promise<SocialSeriesView>;
  deleteSocialSeries(id: string): Promise<void>;
  listSocialPosts(seriesId: string): Promise<SocialPostView[]>;
  createSocialPost(seriesId: string, input: CreateSocialPost): Promise<SocialPostView>;
  socialIdeas(seriesId: string, focus?: string): Promise<SavedSocialIdea[]>;
  listSocialIdeas(seriesId: string): Promise<SavedSocialIdea[]>;
  deleteSocialIdea(seriesId: string, ideaId: string): Promise<SavedSocialIdea[]>;
  getSocialPost(id: string): Promise<SocialPostView>;
  updateSocialPost(id: string, input: UpdateSocialPost): Promise<SocialPostView>;
  deleteSocialPost(id: string): Promise<void>;
  writeSocialMaster(id: string): Promise<SocialPostView>;
  writeSocialCopies(id: string, channels?: SocialChannel[]): Promise<SocialPostView>;
  approveSocialPost(id: string): Promise<SocialPostView>;
  reopenSocialPost(id: string): Promise<SocialPostView>;
  markSocialPublished(id: string, channel: SocialChannel, url: string | null): Promise<SocialPostView>;
  produceSocialPost(id: string, formats?: SocialFormat[]): Promise<SocialPostView>;
  socialEstimate(id: string, formats?: SocialFormat[]): Promise<{ items: CreditQuoteItem[] }>;
  regenerateSocialSceneImage(id: string, sceneId: string): Promise<SocialPostView>;
  uploadSocialSceneImage(id: string, sceneId: string, file: File): Promise<SocialPostView>;
  socialKit(id: string): Promise<{ url: string; files: number }>;
  sendSocialPost(id: string, channels?: SocialChannel[]): Promise<SocialPostView>;
  getSocialWebhook(): Promise<SocialWebhookView>;
  updateSocialWebhook(input: UpdateSocialWebhook): Promise<SocialWebhookView & { secret?: string }>;
  regenerateSocialWebhookSecret(): Promise<SocialWebhookView & { secret: string }>;
  testSocialWebhook(): Promise<SocialWebhookView>;
  // --- Podcast ---------------------------------------------------------------
  listPodcasts(): Promise<PodcastListItem[]>;
  getPodcast(id: string): Promise<PodcastView>;
  createPodcast(input: CreatePodcast): Promise<PodcastView>;
  updatePodcast(id: string, input: UpdatePodcast): Promise<PodcastView>;
  deletePodcast(id: string): Promise<void>;
  estimateNewPodcast(minutes: number, podcastId?: string): Promise<PodcastEstimateView>;
  estimatePodcast(id: string): Promise<PodcastEstimateView>;
  listPodcastVoices(language: string): Promise<PodcastVoiceOption[]>;
  previewPodcastVoice(voiceId: string, provider: PodcastVoiceProvider, language: string, engine?: VoiceEngineId): Promise<{ url: string }>;
  setPodcastVoiceEngine(voiceId: string, engine: VoiceEngineId): Promise<{ engine: VoiceEngineId }>;
  getPodcastVoiceCapabilities(): Promise<{ design: boolean; library?: boolean; manageAll?: boolean }>;
  getVoiceLibrary(): Promise<VoiceLibraryItem[]>;
  designPodcastVoice(input: { name: string; description: string; language: string }): Promise<{ voiceId: string }>;
  getPodcastVoiceDesignStatus(voiceId: string): Promise<{ status: 'PENDING' | 'ACTIVE' | 'FAILED'; previewUrl?: string; failureReason?: string }>;
  getVoiceStudioEstimate(): Promise<VoiceStudioEstimate>;
  clonePodcastVoice(input: CloneVoiceInput): Promise<{ voiceId: string }>;
  deletePodcastVoice(voiceId: string): Promise<void>;
  listPodcastFeedItems(url: string): Promise<{ feedTitle?: string; items: Array<{ title: string; link?: string; summary: string; isoDate?: string }> }>;
  addPodcastEpisode(id: string, input: CreatePodcastEpisode): Promise<PodcastView>;
  suggestPodcastIdeas(id: string, input: SuggestPodcastIdeas): Promise<SavedPodcastIdea[]>;
  listPodcastIdeas(id: string): Promise<SavedPodcastIdea[]>;
  deletePodcastIdea(id: string, ideaId: string): Promise<SavedPodcastIdea[]>;
  updatePodcastEpisodes(id: string, input: UpdatePodcastEpisodes): Promise<PodcastView>;
  writePodcastScripts(id: string, episodeIds?: string[]): Promise<PodcastView>;
  updatePodcastScript(id: string, episodeId: string, script: PodcastScript): Promise<PodcastView>;
  recordPodcastAudio(id: string, episodeIds?: string[]): Promise<PodcastView>;
  cancelPodcastWork(id: string): Promise<void>;
  getPodcastAudioUrl(id: string, episodeId: string): Promise<{ url: string; downloadUrl: string }>;
  getPodcastTranscript(id: string, episodeId: string, format: 'txt' | 'srt' | 'vtt'): Promise<{ filename: string; contentType: string; body: string }>;
  publishPodcastEpisode(id: string, episodeId: string): Promise<PodcastView>;
  unpublishPodcastEpisode(id: string, episodeId: string): Promise<PodcastView>;
  setPodcastFeed(id: string, visibility: PodcastFeedVisibility): Promise<PodcastView>;
  rotatePodcastFeedToken(id: string): Promise<PodcastView>;
  uploadPodcastCover(id: string, file: File): Promise<PodcastView>;
  fitSlideScript(courseId: string, importId: string, index: number): Promise<SlideScriptsDoc>;
  getVideoTiming(courseId: string, importId: string): Promise<VideoTiming[]>;
  getSlideScripts(courseId: string, importId: string): Promise<SlideScriptsResponse>;
  generateSlideScripts(courseId: string, importId: string, knowledgeDocIds?: string[]): Promise<SlideScriptsGeneration>;
  saveSlideScripts(
    courseId: string,
    importId: string,
    input: { slides: Array<{ index: number; script: string; skip: boolean }>; approved: boolean },
  ): Promise<SlideScriptsDoc>;
  setSlideGlossary(courseId: string, importId: string, glossary: PronunciationEntry[]): Promise<SlideScriptsDoc>;
  estimateSlideClips(courseId: string, importId: string, engine: string | undefined, avatarType: SlideAvatarType, all?: boolean): Promise<SlideClipsEstimate>;
  changeSlideAvatar(courseId: string, importId: string, input: StartSlideClipsInput): Promise<SlideClipsView>;
  getSlideClips(courseId: string, importId: string): Promise<SlideClipsView | { status: 'none' }>;
  startSlideClips(courseId: string, importId: string, input: StartSlideClipsInput): Promise<SlideClipsView>;
  getSlideLesson(courseId: string, importId: string): Promise<SlideLessonView | { status: 'none' }>;
  getSlideChanges(courseId: string, importId: string): Promise<SlideChangesView>;
  applySlideChanges(courseId: string, importId: string): Promise<SlideChangesView>;
  replaceSlides(courseId: string, importId: string, file: File): Promise<SlideImportView & { warnings: string[] }>;
  remasterSlideLesson(courseId: string, importId: string, input?: SlideLayoutChoice): Promise<SlideLessonView>;
  proposeSlideSections(courseId: string, importId: string): Promise<{ sections: SlideSection[] }>;
  buildSlideLesson(courseId: string, importId: string, input: SlideLayoutChoice & { layout: SlideLayout; moduleTitle?: string; sections?: SlideSection[] }): Promise<SlideLessonView>;
  getSlideDirection(courseId: string, importId: string): Promise<{ items: SlideDirectionItem[] }>;
}

/** Esito del redeem di un ticket SSO: token di sessione + dati utente/tenant. */
export interface SsoRedeemResult {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  user: { id: string; email: string; displayName: string | null; role: AppUserRole };
  tenant: { id: string };
}

/** Preventivo del corso: quote + riepilogo costi incluso. */
export type CourseQuoteView = PricingQuote & { summary: CourseCostSummary };

export type {
  Brief,
  BriefDraft,
  Block,
  PlanLimits,
  FeatureFlags,
  QuotaResource,
  CourseCostSummary,
  PricingQuote,
  PricingQuoteInput,
  FolderView,
  FolderKind,
  CreateFolder,
  UpdateFolder,
  VideoAssetView,
  ImageAssetView,
  MediaUsage,
  AttachImageAsset,
  UpdateImageAsset,
  CreateExternalVideo,
  UpdateVideoAsset,
  TranscriptCue,
  StockImageResult,
  StockImageSearchResponse,
  AttachStockImageInput,
  AttachStockCoverInput,
};
