import type { DashboardSummary, AutopilotView, Assessment, Block, Brief, BriefDraft, CourseCreditsView, CourseEstimateView, LessonEstimateView, SlideImportEstimateView, CreditQuoteView, WalletTransactionsView, WalletView } from '@scorm/contracts';
import { computeQuote } from '@scorm/contracts';
import { createMockSocial } from './mock-social';
import type {
  AdminUserView,
  ApiClient,
  AppUserRole,
  AuditEventView,
  BrandView,
  CourseCostSummary,
  CourseOutlineView,
  CourseQuoteView,
  CourseView,
  CreateCourseFromRssResult,
  CreateCourseFromKnowledgeResult,
  RssPreviewResult,
  LessonFormatValue,
  TenantFeedView,
  CreateFolder,
  EditorialStatus,
  ExportResultView,
  FolderView,
  FolderKind,
  JobRef,
  JobView,
  KnowledgeDocView,
  KnowledgeScope,
  LessonView,
  ModuleView,
  PricingQuoteInput,
  QuotaStatus,
  ScormProfile,
  UpdateFolder,
  UsageView,
  VideoAssetView,
  ImageAssetView,
  AttachImageAsset,
  UpdateImageAsset,
  MediaUsage,
  CreateExternalVideo,
  UpdateVideoAsset,
  TranscriptCue,
  StockImageSearchResponse,
  AttachStockImageInput,
  AttachStockCoverInput,
  SsoRedeemResult,
  AvatarOption,
  AvatarGroupView,
  AvatarAccessTargets,
  AvatarAccessView,
  AvatarConsentRequest,
  VoiceOption,
  GenerateVideoRef,
  CreateAvatarResult,
  AvatarLookStatus,
  Page,
} from './types';

/** Ritardo simulato per rendere realistici gli stati di loading nella UI. */
const delay = (ms = 350): Promise<void> => new Promise((r) => setTimeout(r, ms));
const id = (p: string): string => `${p}_${Math.random().toString(36).slice(2, 9)}`;

function richBlock(html: string): Block {
  return {
    id: id('blk'),
    type: 'rich_text',
    editorial: { status: 'draft', citations: [] },
    payload: { content: { format: 'html', html }, media: [] },
  };
}

/**
 * Implementazione mock in-memory dell'ApiClient. Permette di usare l'intera UI
 * senza backend (dev/demo). I dati vivono in memoria per la sessione del tab.
 */
export class MockApiClient implements ApiClient {
  /** Job di generazione simulati (async): id -> stato. */
  private jobs = new Map<string, JobView>();

  /**
   * Crea un job QUEUED e, dopo un breve ritardo, esegue l'effetto e lo porta a
   * COMPLETED (o FAILED). Ritorna subito { jobId }, emulando l'API async reale.
   */
  private startJob(courseId: string, type: string, effect: () => void): JobRef {
    const jobId = id('job');
    const now = new Date().toISOString();
    this.jobs.set(jobId, { id: jobId, type, status: 'QUEUED', createdAt: now });
    setTimeout(() => {
      this.jobs.set(jobId, { ...this.jobs.get(jobId)!, status: 'RUNNING' });
      setTimeout(() => {
        try {
          effect();
          this.jobs.set(jobId, {
            ...this.jobs.get(jobId)!,
            status: 'COMPLETED',
            finishedAt: new Date().toISOString(),
          });
        } catch (e) {
          this.jobs.set(jobId, {
            ...this.jobs.get(jobId)!,
            status: 'FAILED',
            error: e instanceof Error ? e.message : 'Errore',
            finishedAt: new Date().toISOString(),
          });
        }
      }, 700);
    }, 150);
    return { jobId };
  }

  async getJob(_courseId: string, jobId: string): Promise<JobView> {
    await delay(120);
    const job = this.jobs.get(jobId);
    if (!job) throw new Error('Job non trovato');
    return job;
  }

  async listActiveJobs(_courseId: string): Promise<JobView[]> {
    await delay(120);
    return Array.from(this.jobs.values()).filter(
      (j) => j.status === 'QUEUED' || j.status === 'RUNNING',
    );
  }

  private courses: CourseView[] = [
    {
      id: 'crs_demo',
      title: 'Sicurezza sul lavoro',
      description: 'Corso introduttivo sulla sicurezza per neoassunti.',
      language: 'it',
      status: 'DRAFT',
      brief: {
        title: 'Sicurezza sul lavoro',
        learningObjectives: ['Riconoscere i rischi', 'Usare i DPI'],
        targetAudience: 'Neoassunti',
        level: 'beginner',
        estimatedDurationMinutes: 90,
        language: 'it',
        requestedAssessments: ['final'],
        constraints: [],
        brandIds: ['brand_acme'],
      },
    },
  ];

  private modules: Record<string, ModuleView[]> = {
    crs_demo: [
      {
        id: 'mod_1',
        title: 'Introduzione alla sicurezza',
        position: 0,
        status: 'DRAFT',
        lessons: [
          {
            id: 'les_1',
            title: 'Perché la sicurezza conta',
            position: 0,
            status: 'DRAFT',
            objectives: ['Comprendere l\'importanza della sicurezza'],
            blocks: [richBlock('<p>La sicurezza sul lavoro protegge le persone e l\'azienda.</p>')],
            updatedAt: new Date().toISOString(),
          },
        ],
      },
    ],
  };

  private knowledge: KnowledgeDocView[] = [
    { id: 'doc_1', filename: 'manuale-sicurezza.pdf', mimeType: 'application/pdf', sizeBytes: 1_240_000, scope: 'GLOBAL', courseId: null, status: 'READY' },
  ];

  private brands: BrandView[] = [
    {
      id: 'brand_acme',
      tenantId: 'tenant-dev',
      name: 'Acme',
      assets: { logoPrimaryUrl: 'https://cdn.example/acme.svg' },
      colors: { primary: '#4F46E5', onPrimary: '#FFFFFF', surface: '#FFFFFF', onSurface: '#111827', success: '#16A34A', warning: '#D97706', error: '#DC2626' },
      typography: { fontFamilyHeading: 'Inter', fontFamilyBody: 'Inter' },
      voice: { tone: 'professionale e rassicurante' },
    },
    {
      id: 'brand_globex',
      tenantId: 'tenant-dev',
      name: 'Globex',
      assets: { logoPrimaryUrl: 'https://cdn.example/globex.svg' },
      colors: { primary: '#DC2626', onPrimary: '#FFFFFF', surface: '#FFFFFF', onSurface: '#111827', success: '#16A34A', warning: '#D97706', error: '#B91C1C' },
      typography: { fontFamilyHeading: 'Inter', fontFamilyBody: 'Inter' },
    },
  ];

  private audit: AuditEventView[] = [];
  private folders: FolderView[] = [];

  async listCourses(filter?: { folderId?: string | 'root'; q?: string }) {
    await delay();
    const q = filter?.q?.trim().toLowerCase();
    if (q) {
      return this.courses.filter(
        (c) => c.title.toLowerCase().includes(q) || c.description.toLowerCase().includes(q),
      );
    }
    if (filter?.folderId !== undefined) {
      const target = filter.folderId === 'root' ? null : filter.folderId;
      return this.courses.filter((c) => (c.folderId ?? null) === target);
    }
    return [...this.courses];
  }
  async getCourse(id: string) {
    await delay();
    const c = this.courses.find((x) => x.id === id);
    if (!c) throw new Error('Corso non trovato');
    return c;
  }
  async createCourse(input: { title: string; description?: string; language: string }) {
    await delay();
    const course: CourseView = {
      id: id('crs'),
      title: input.title,
      description: input.description ?? '',
      language: input.language,
      status: 'DRAFT',
      brief: null,
      interactionStyle: 'sober',
    };
    this.courses.unshift(course);
    this.modules[course.id] = [];
    this.pushAudit('course.create', 'course', course.id);
    return course;
  }
  async createCourseFromRss(input: { topic: string; title?: string; language: string; source: 'everywhere' | 'mine'; category?: string; audience?: string; tone?: string; scope?: string; preview?: RssPreviewResult; maxArticles: number; lessonFormatDefault?: LessonFormatValue; lessonFormatHints?: Record<string, LessonFormatValue>; requestedAssessments?: Array<'intermediate' | 'final'> }): Promise<CreateCourseFromRssResult> {
    await delay(900);
    const course = await this.createCourse({
      title: input.title?.trim() || (input.topic.charAt(0).toUpperCase() + input.topic.slice(1)),
      language: input.language,
      description: `Corso sull'argomento "${input.topic}" (demo).`,
    });
    const importedCount = Math.min(input.maxArticles, 12);
    this.pushAudit('course.create_from_rss', 'course', course.id);
    return { courseId: course.id, importedCount, candidatesExamined: importedCount * 3, failedFeeds: [], briefDrafted: true };
  }
  async previewCourseFromRss(input: { topic: string; language: string; source: 'everywhere' | 'mine'; category?: string; audience?: string; tone?: string; scope?: string }): Promise<RssPreviewResult> {
    await delay(700);
    const t = input.topic.trim();
    const title = t.charAt(0).toUpperCase() + t.slice(1);
    return {
      proposedTitle: title,
      description: `Corso introduttivo su "${t}" (anteprima demo).`,
      keyConcepts: [`Fondamenti di ${t}`, `Applicazioni pratiche`, `Rischi e buone pratiche`, `Tendenze recenti`],
      suggestedLessons: [`Introduzione a ${t}`, `Concetti chiave`, `Casi reali`, `Sintesi e verifica`],
      proposedAudience: input.audience?.trim() || 'Principianti interessati all\'argomento',
      proposedTone: input.tone?.trim() || 'Divulgativo e professionale',
      proposedScope: input.scope?.trim() || 'Taglio pratico-applicativo orientato all\'uso quotidiano',
      sources: ['Google News', 'Wikipedia', 'Fonti selezionate'],
      examined: 18,
    };
  }
  async previewCourseFromKnowledge(input: { documentIds: string[]; language: string; topic?: string; audience?: string; tone?: string; scope?: string }): Promise<RssPreviewResult> {
    await delay(700);
    const t = (input.topic?.trim() || 'il tuo materiale');
    const title = t.charAt(0).toUpperCase() + t.slice(1);
    return {
      proposedTitle: title,
      description: `Corso costruito dal materiale selezionato (${input.documentIds.length} documenti) — anteprima demo.`,
      keyConcepts: ['Concetti dal materiale', 'Punti chiave', 'Applicazioni', 'Verifica'],
      suggestedLessons: ['Introduzione', 'Concetti principali', 'Approfondimento', 'Sintesi e verifica'],
      proposedAudience: input.audience?.trim() || 'Chi deve studiare questo materiale',
      proposedTone: input.tone?.trim() || 'Chiaro e didattico',
      proposedScope: input.scope?.trim() || 'Fedele ai documenti forniti',
      sources: ['La tua knowledge'],
      examined: input.documentIds.length,
    };
  }
  async createCourseFromKnowledge(input: { documentIds: string[]; language: string; topic?: string; title?: string; audience?: string; tone?: string; scope?: string; preview?: RssPreviewResult; lessonFormatDefault?: LessonFormatValue; lessonFormatHints?: Record<string, LessonFormatValue>; requestedAssessments?: Array<'intermediate' | 'final'> }): Promise<CreateCourseFromKnowledgeResult> {
    await delay(900);
    const course = await this.createCourse({
      title: input.title?.trim() || input.preview?.proposedTitle?.trim() || 'Corso dal mio materiale',
      language: input.language,
      description: input.preview?.description?.trim() || 'Corso costruito dal materiale selezionato (demo).',
    });
    this.pushAudit('course.create_from_knowledge', 'course', course.id);
    return { courseId: course.id, importedCount: input.documentIds.length, briefDrafted: true };
  }
  private tenantFeeds: TenantFeedView[] = [];
  async listTenantFeeds(): Promise<TenantFeedView[]> {
    await delay(150);
    return [...this.tenantFeeds];
  }
  async addTenantFeed(input: { url: string; name?: string }): Promise<TenantFeedView> {
    await delay(250);
    if (this.tenantFeeds.some((f) => f.url === input.url)) throw new Error('Questo feed è già salvato');
    const feed: TenantFeedView = {
      id: id('feed'),
      url: input.url,
      name: input.name?.trim() || (() => { try { return new URL(input.url).hostname; } catch { return input.url; } })(),
      createdAt: new Date().toISOString(),
    };
    this.tenantFeeds = [feed, ...this.tenantFeeds];
    return feed;
  }
  async removeTenantFeed(fid: string): Promise<void> {
    await delay(150);
    this.tenantFeeds = this.tenantFeeds.filter((f) => f.id !== fid);
  }
  async deleteCourse(id: string) {
    await delay();
    this.courses = this.courses.filter((c) => c.id !== id);
    this.pushAudit('course.delete', 'course', id);
  }
  async saveBrief(courseId: string, brief: Brief) {
    await delay();
    const c = await this.getCourse(courseId);
    c.brief = brief;
    c.title = brief.title;
    c.language = brief.language;
    return c;
  }
  async saveBriefDraft(courseId: string, draft: BriefDraft) {
    await delay();
    const c = await this.getCourse(courseId);
    c.brief = { ...(c.brief ?? {}), ...draft };
    return c;
  }
  async updateCourseSettings(courseId: string, settings: { interactionStyle?: 'sober' | 'lively'; navPosition?: 'side' | 'top'; speechEngine?: 'standard' | 'neural' | 'generative'; coverPosition?: number; primaryBrandId?: string; instructor?: { name?: string; role?: string; avatarKey?: string } }) {
    await delay();
    const c = await this.getCourse(courseId);
    if (settings.interactionStyle) c.interactionStyle = settings.interactionStyle;
    if (settings.navPosition) c.navPosition = settings.navPosition;
    if (settings.speechEngine) c.speechEngine = settings.speechEngine;
    if (settings.coverPosition !== undefined) c.coverPosition = settings.coverPosition;
    if (settings.primaryBrandId !== undefined) c.primaryBrandId = settings.primaryBrandId;
    if (settings.instructor !== undefined) {
      const name = settings.instructor?.name?.trim();
      c.instructor = name
        ? { name, role: settings.instructor?.role?.trim() || undefined, avatarUrl: c.instructor?.avatarUrl }
        : undefined;
    }
    this.pushAudit('course.update_settings', 'course', courseId);
    return c;
  }
  async setCourseShareable(courseId: string, shareable: boolean) {
    await delay();
    const c = await this.getCourse(courseId);
    c.shareable = shareable;
    this.pushAudit('course.set_shareable', 'course', courseId);
    return c;
  }
  async uploadInstructorAvatar(courseId: string, _file: File) {
    await delay(400);
    const c = await this.getCourse(courseId);
    const url = 'https://placehold.co/160x160?text=Docente';
    if (c.instructor) c.instructor.avatarUrl = url;
    return { avatarKey: `mock/instructor/${courseId}.png`, avatarUrl: url };
  }
  async listModules(courseId: string) {
    await delay();
    return this.modules[courseId] ?? [];
  }
  async listAssessments(_courseId: string) {
    await delay();
    return [];
  }
  async getAssessment(_courseId: string, _assessmentId: string): Promise<Assessment> {
    await delay();
    // Mock: nessun assessment reale in memoria.
    throw new Error('Assessment non trovato (mock)');
  }
  async deleteAssessment(_courseId: string, _assessmentId: string): Promise<void> {
    await delay();
  }
  async repairAssessments(_courseId: string): Promise<{ linked: number; removedDuplicates: number }> {
    await delay();
    return { linked: 0, removedDuplicates: 0 };
  }
  async generateAssessment(
    _courseId: string,
    _input: { scope: 'intermediate' | 'final'; moduleId?: string; focus?: string },
  ): Promise<{ jobId: string }> {
    await delay();
    return { jobId: id('job') };
  }
  async addModule(courseId: string, input: { title: string; summary?: string }) {
    await delay();
    const list = (this.modules[courseId] ??= []);
    const m: ModuleView = { id: id('mod'), title: input.title, summary: input.summary, position: list.length, status: 'DRAFT', lessons: [] };
    list.push(m);
    return m;
  }
  async addLesson(courseId: string, moduleId: string, input: { title: string }) {
    await delay();
    const mod = (this.modules[courseId] ?? []).find((m) => m.id === moduleId);
    if (!mod) throw new Error('Modulo non trovato');
    const l: LessonView = { id: id('les'), title: input.title, position: mod.lessons.length, status: 'DRAFT', objectives: [], blocks: [], updatedAt: new Date().toISOString() };
    mod.lessons.push(l);
    return l;
  }
  async reorderStructure(courseId: string, order: Array<{ id: string; lessonIds: string[] }>) {
    await delay();
    const list = this.modules[courseId] ?? [];
    this.modules[courseId] = order
      .map((o, mi) => {
        const m = list.find((x) => x.id === o.id);
        if (!m) return null;
        const lessons = o.lessonIds.map((lid) => m.lessons.find((l) => l.id === lid)).filter((l): l is LessonView => Boolean(l)).map((l, li) => ({ ...l, position: li }));
        return { ...m, position: mi, lessons };
      })
      .filter((m): m is ModuleView => Boolean(m));
    return this.modules[courseId]!;
  }
  async deleteModule(courseId: string, moduleId: string) {
    await delay();
    const list = this.modules[courseId] ?? [];
    this.modules[courseId] = list.filter((m) => m.id !== moduleId).map((m, i) => ({ ...m, position: i }));
    this.pushAudit('module.delete', 'module', moduleId);
  }
  async deleteLesson(courseId: string, moduleId: string, lessonId: string) {
    await delay();
    const mod = (this.modules[courseId] ?? []).find((m) => m.id === moduleId);
    if (!mod) throw new Error('Modulo non trovato');
    mod.lessons = mod.lessons.filter((l) => l.id !== lessonId).map((l, i) => ({ ...l, position: i }));
    this.pushAudit('lesson.delete', 'lesson', lessonId);
  }
  async applyOutline(courseId: string) {
    // La materializzazione ora avviene automaticamente nel job dell'outline.
    // Questo metodo resta per compatibilità e ritorna la struttura corrente.
    await delay(300);
    this.pushAudit('course.outline.apply', 'course', courseId);
    return this.modules[courseId] ?? [];
  }
  /**
   * Async: accoda la generazione dell'outline. Al completamento costruisce
   * l'outline E materializza subito la struttura (come il backend), così lo
   * step struttura mostra moduli/lezioni senza passaggi manuali.
   */
  async generateOutline(courseId: string): Promise<JobRef> {
    await delay(150);
    const outline: CourseOutlineView = {
      title: '',
      description: '',
      language: 'it',
      modules: [
        { title: 'Introduzione', lessons: [{ title: 'Concetti base', objectives: ['Capire i fondamenti'], suggestedBlockTypes: ['rich_text', 'flashcard'] }], hasIntermediateAssessment: false },
        { title: 'Approfondimento', lessons: [{ title: 'Casi pratici', objectives: ['Applicare in scenari reali'], suggestedBlockTypes: ['branching_scenario', 'dragdrop_match'] }], hasIntermediateAssessment: true },
      ],
      hasFinalAssessment: true,
    };
    const ref = this.startJob(courseId, 'course.generate_outline', () => {
      const list = this.modules[courseId] ?? (this.modules[courseId] = []);
      const byTitle = new Map(list.map((m) => [m.title, m]));
      for (const mo of outline.modules) {
        let mod = byTitle.get(mo.title);
        if (!mod) {
          mod = { id: id('mod'), title: mo.title, summary: mo.summary, position: list.length, status: 'DRAFT', lessons: [] };
          list.push(mod);
          byTitle.set(mo.title, mod);
        }
        const lessonTitles = new Set(mod.lessons.map((l) => l.title));
        for (const lo of mo.lessons) {
          if (lessonTitles.has(lo.title)) continue;
          mod.lessons.push({ id: id('les'), title: lo.title, position: mod.lessons.length, status: 'DRAFT', objectives: lo.objectives, blocks: [], updatedAt: new Date().toISOString() });
        }
      }
    });
    this.pushAudit('course.generate_outline', 'course', courseId);
    return ref;
  }
  /** Async: accoda la generazione dei contenuti di una lezione. */
  async generateLessonContent(courseId: string, lessonId: string, toneInstruction?: string): Promise<JobRef> {
    await delay(150);
    const ref = this.startJob(courseId, 'course.generate_content', () => {
      const blocks: Block[] = [
        richBlock(`<p>Contenuto generato${toneInstruction ? ` (${toneInstruction})` : ''}.</p>`),
        {
          id: id('blk'),
          type: 'flashcard',
          editorial: { status: 'draft', citations: [] },
          payload: { cards: [{ id: id('c'), front: { format: 'html', html: '<p>Domanda?</p>' }, back: { format: 'html', html: '<p>Risposta.</p>' } }] },
        },
      ];
      const lesson = this.findLesson(courseId, lessonId);
      lesson.blocks = blocks;
      lesson.updatedAt = new Date().toISOString();
    });
    this.pushAudit('course.generate_content', 'lesson', lessonId);
    return ref;
  }
  async generateAllContent(courseId: string): Promise<JobRef> {
    await delay(150);
    const ref = this.startJob(courseId, 'course.generate_all_content', () => {
      for (const m of this.modules[courseId] ?? []) {
        for (const l of m.lessons) {
          if (l.blocks.length === 0) {
            l.blocks = [richBlock('<p>Contenuto generato (batch).</p>')];
            l.updatedAt = new Date().toISOString();
          }
        }
      }
    });
    this.pushAudit('course.generate_all_content', 'course', courseId);
    return ref;
  }
  async generateAllAssessments(courseId: string): Promise<JobRef> {
    await delay(150);
    const ref = this.startJob(courseId, 'course.generate_all_assessments', () => {
      // Mock: segna i test come generati (nessuna logica reale di contenuto).
    });
    this.pushAudit('course.generate_all_assessments', 'course', courseId);
    return ref;
  }
  async listActiveCourseIds() {
    await delay(100);
    // Mock: nessun job attivo persistente (i job mock completano subito).
    return [] as Array<{ courseId: string; jobs: number }>;
  }
  async uploadLessonVideo(courseId: string, lessonId: string, _blockId: string, _file: File) {
    await delay(400);
    this.pushAudit('course.upload_video', 'lesson', lessonId);
    return { storageKey: `media/mock/${courseId}/video/mock.mp4`, url: '#mock-video' };
  }
  async generateLessonImages(courseId: string, lessonId: string) {
    await delay(600);
    this.pushAudit('course.generate_images', 'lesson', lessonId);
    return { generated: 1, skipped: 0, failed: 0, warnings: [] };
  }
  async generateLessonNarration(courseId: string, lessonId: string, _engine?: 'standard' | 'neural') {
    await delay(600);
    const lesson = this.findLesson(courseId, lessonId);
    lesson.narrationUrl = '#mock-audio';
    this.pushAudit('course.generate_narration', 'lesson', lessonId);
    return { url: '#mock-audio', bytes: 12345, voice: 'Bianca' };
  }
  async generateCover(courseId: string) {
    await delay(600);
    const c = this.courses.find((x) => x.id === courseId);
    const url = 'https://placehold.co/1280x720?text=Cover';
    if (c) c.coverImageUrl = url;
    this.pushAudit('course.generate_cover', 'course', courseId);
    return { url };
  }
  async generateModuleCover(_courseId: string, _moduleId: string) {
    await delay(600);
    const url = 'https://placehold.co/1280x720?text=Module+Cover';
    return { url };
  }
  async editLessonBlocks(courseId: string, lessonId: string, blocks: Block[], _expectedUpdatedAt: string) {
    await delay();
    const l = this.findLesson(courseId, lessonId);
    l.blocks = blocks;
    l.updatedAt = new Date().toISOString();
    return l;
  }
  async setStatus(courseId: string, entity: 'course' | 'module' | 'lesson' | 'assessment', entityId: string, status: EditorialStatus) {
    await delay(200);
    if (entity === 'course') {
      const c = this.courses.find((x) => x.id === entityId);
      if (c) c.status = status;
    } else if (entity === 'module') {
      const m = (this.modules[courseId] ?? []).find((x) => x.id === entityId);
      if (m) m.status = status;
    } else if (entity === 'lesson') {
      for (const m of this.modules[courseId] ?? []) {
        const l = m.lessons.find((x) => x.id === entityId);
        if (l) l.status = status;
      }
    }
    this.pushAudit(`${entity}.status.${status}`, entity, entityId);
  }
  async setStatusAll(courseId: string, status: EditorialStatus) {
    await delay(250);
    let modules = 0;
    let lessons = 0;
    for (const m of this.modules[courseId] ?? []) {
      m.status = status;
      modules += 1;
      for (const l of m.lessons) {
        l.status = status;
        lessons += 1;
      }
    }
    const c = this.courses.find((x) => x.id === courseId);
    if (c) c.status = status;
    this.pushAudit(`course.status.all.${status}`, 'course', courseId);
    return { modules, lessons, assessments: 0 };
  }
  async setLessonVideoFirst(courseId: string, _moduleId: string, lessonId: string, videoFirst: boolean) {
    await delay(150);
    for (const m of this.modules[courseId] ?? []) {
      const l = m.lessons.find((x) => x.id === lessonId);
      if (l) (l as { videoFirst?: boolean }).videoFirst = videoFirst;
    }
  }
  async setLessonFormat(
    courseId: string,
    _moduleId: string,
    lessonId: string,
    format: 'pillola' | 'pillola_interattiva' | 'video_first' | 'standard',
  ) {
    await delay(150);
    for (const m of this.modules[courseId] ?? []) {
      const l = m.lessons.find((x) => x.id === lessonId);
      if (l) {
        const row = l as { format?: string; videoFirst?: boolean; pillola?: boolean };
        row.format = format;
        row.videoFirst = format === 'video_first';
        row.pillola = format === 'pillola';
      }
    }
  }
  async getRagChunks(_courseId: string) {
    await delay(120);
    return [
      { text: 'Esempio di passaggio dalla knowledge del corso (mock).', documentName: 'manuale-sicurezza.pdf', section: 'Introduzione' },
    ];
  }
  async getRagEmbeddings(courseId: string) {
    await delay(120);
    const chunks = await this.getRagChunks(courseId);
    // Mock: nessun embedding → l'anteprima userà la ricerca lessicale.
    return { chunks, model: 'Xenova/all-MiniLM-L6-v2', dim: 384, count: chunks.length, embeddingsB64: null };
  }
  async listKnowledge(scope?: KnowledgeScope, courseId?: string) {
    await delay();
    return this.knowledge.filter((d) => (!scope || d.scope === scope) && (!courseId || d.courseId === courseId));
  }
  async uploadKnowledge(file: File, scope: KnowledgeScope, courseId?: string) {
    await delay(700);
    const doc: KnowledgeDocView = { id: id('doc'), filename: file.name, mimeType: file.type || 'application/octet-stream', sizeBytes: file.size, scope, courseId: courseId ?? null, status: 'PROCESSING' };
    this.knowledge.unshift(doc);
    // Simula il completamento dell'ingestion.
    setTimeout(() => { doc.status = 'READY'; }, 1500);
    this.pushAudit('knowledge.upload', 'knowledge', doc.id);
    return doc;
  }
  async reprocessKnowledge(docId: string) {
    await delay(300);
    const doc = this.knowledge.find((d) => d.id === docId);
    if (!doc) throw new Error('Documento non trovato');
    doc.status = 'PROCESSING';
    setTimeout(() => {
      doc.status = 'READY';
    }, 1500);
    return doc;
  }
  async getKnowledgeDownloadUrl(docId: string) {
    await delay();
    return `#mock-download/knowledge/${docId}`;
  }
  async deleteKnowledge(docId: string) {
    await delay();
    this.knowledge = this.knowledge.filter((d) => d.id !== docId);
  }
  async listBrands() {
    await delay();
    return [...this.brands];
  }
  async getBrand(brandId: string) {
    await delay();
    const b = this.brands.find((x) => x.id === brandId);
    if (!b) throw new Error('Brand non trovato');
    return b;
  }
  async setDefaultBrand(brandId: string | null) {
    return { defaultBrandId: brandId };
  }
  async createBrand(def: Omit<BrandView, 'id' | 'tenantId'>) {
    await delay();
    const b: BrandView = { ...def, id: id('brand'), tenantId: 'tenant-dev' };
    this.brands.unshift(b);
    this.pushAudit('brand.create', 'brand', b.id);
    return b;
  }
  async updateBrand(brandId: string, def: Omit<BrandView, 'id' | 'tenantId'>) {
    await delay();
    const idx = this.brands.findIndex((x) => x.id === brandId);
    if (idx === -1) throw new Error('Brand non trovato');
    this.brands[idx] = { ...def, id: brandId, tenantId: 'tenant-dev' };
    return this.brands[idx]!;
  }
  async deleteBrand(brandId: string) {
    await delay();
    this.brands = this.brands.filter((b) => b.id !== brandId);
  }
  async uploadBrandLogo(brandId: string, file: File): Promise<BrandView> {
    await delay();
    const idx = this.brands.findIndex((x) => x.id === brandId);
    if (idx < 0) throw new Error('Brand non trovato');
    const url = URL.createObjectURL(file);
    const b = this.brands[idx]!;
    this.brands[idx] = {
      ...b,
      assets: { ...b.assets, logoPrimaryUrl: `storage:mock/${brandId}` },
      logoDisplayUrl: url,
    };
    return this.brands[idx]!;
  }
  async exportCourse(courseId: string, brandId: string, profile: ScormProfile, _allowUnapproved?: boolean, _includeSemanticSearch?: boolean): Promise<ExportResultView> {
    await delay(1200);
    this.pushAudit('course.export', 'course', courseId);
    return {
      packageId: id('pkg'),
      version: 1,
      downloadUrl: `#mock-download/${courseId}/${brandId}/${profile}`,
      sizeBytes: 12_340,
      warnings: [],
    };
  }
  async getWallet(): Promise<WalletView> {
    return { enabled: false, payer: 'COMPANY', currency: 'CREDITS', canTopup: false, company: null, companyAccess: 'unavailable', personal: { active: false }, personalAvailable: false, personalSpace: false };
  }
  async estimateCourse(): Promise<CourseEstimateView> {
    return {
      mode: 'operation',
      billed: false,
      lines: [],
      total: 0,
      priced: true,
      lessons: 0,
      modules: 0,
      tests: 0,
      aiChosenFormats: 0,
      options: { lessonVideos: true, narration: false, avatarVideo: false, moduleCovers: false },
      prices: { structure: null, test: null, image: null, lesson: { standard: null, pillola: null, pillola_interattiva: null, video_first: null } },
    };
  }
  async estimateExistingCourse(): Promise<CourseEstimateView> {
    return this.estimateCourse();
  }
  async getDashboardSummary(): Promise<DashboardSummary> {
    return {
      totals: { courses: this.courses.length, byStatus: { draft: this.courses.length, inReview: 0, approved: 0 }, lessons: 0, lessonsReady: 0, brands: this.brands.length, knowledgeDocs: 0 },
      media: { lessonVideos: 0, library: { total: 0, uploaded: 0, fromSlides: 0, external: 0 }, images: 0, narrations: 0 },
      credits: { spentThisMonth: 0, spentTotal: 0 },
      recentCourses: [],
      courseOwners: { mine: this.courses.length, company: 0, shared: false },
    };
  }
  async getAutopilot(): Promise<AutopilotView | null> {
    return null;
  }
  async startAutopilot(): Promise<AutopilotView> {
    throw new Error('Generazione automatica non disponibile in modalità demo');
  }
  async resumeAutopilot(): Promise<AutopilotView> {
    throw new Error('Generazione automatica non disponibile in modalità demo');
  }
  async cancelAutopilot(): Promise<AutopilotView> {
    throw new Error('Generazione automatica non disponibile in modalità demo');
  }
  async dismissAutopilot(): Promise<void> {}
  async estimateSlideImport(): Promise<SlideImportEstimateView> {
    const empty = { minutes: 0, lines: [], total: 0, priced: true };
    return { billed: false, slides: 0, slidesOnly: empty, withKnowledge: empty };
  }
  async estimateLesson(): Promise<LessonEstimateView> {
    return { billed: false, images: { missing: 0, missingCredits: 0, all: 0, allCredits: 0 }, narration: null, cartoon: null };
  }
  async confirmCourseBudget(): Promise<CourseEstimateView> {
    return this.estimateCourse();
  }
  async getCourseCredits(courseId: string): Promise<CourseCreditsView> {
    return { courseId, total: 0, lines: [] };
  }
  async getWalletTransactions(): Promise<WalletTransactionsView> {
    return { page: 1, pages: 0, total: 0, results: [] };
  }
  async getSignupConfig(): Promise<{ enabled: boolean; captcha: null }> {
    return { enabled: false, captcha: null };
  }
  async signup(): Promise<{ ok: true }> {
    throw new Error('Registrazione non disponibile in modalità demo');
  }
  async setWalletPayer(): Promise<WalletView> {
    return this.getWallet();
  }
  async startWalletTopup(): Promise<{ url: string; testMode: boolean }> {
    throw new Error('Ricarica non disponibile in modalità demo');
  }
  async quoteCredits(): Promise<CreditQuoteView> {
    return { billed: false, lines: [], total: 0, priced: true };
  }
  async getUsage(): Promise<UsageView> {
    await delay();
    const quotas: QuotaStatus[] = [
      { resource: 'courses', limit: 25, current: this.courses.length, remaining: 25 - this.courses.length },
      { resource: 'brands', limit: 3, current: this.brands.length, remaining: Math.max(0, 3 - this.brands.length) },
      { resource: 'knowledgeMb', limit: 500, current: 12, remaining: 488 },
      { resource: 'exportsPerMonth', limit: 100, current: 4, remaining: 96 },
      { resource: 'users', limit: 10, current: 3, remaining: 7 },
    ];
    return { featureFlags: { scorm12Export: true, advancedInteractions: true, dataDeletion: false, sso: false }, quotas };
  }
  async listAudit() {
    await delay();
    return [...this.audit].reverse();
  }
  async getCourseCost(courseId: string): Promise<CourseCostSummary> {
    await delay();
    // Mock plausibile: un corso con outline + 4 lezioni illustrate + narrazione.
    return {
      courseId,
      providerCostUsd: 0.2156,
      lines: [
        { source: 'lesson_content', provider: 'BEDROCK_LLM', unit: 'OUTPUT_TOKENS', quantity: 9800, calls: 4, costUsd: 0.147 },
        { source: 'image', provider: 'BEDROCK_IMAGE', unit: 'IMAGES', quantity: 8, calls: 8, costUsd: 0.32 },
        { source: 'outline', provider: 'BEDROCK_LLM', unit: 'INPUT_TOKENS', quantity: 6200, calls: 1, costUsd: 0.0186 },
        { source: 'narration', provider: 'POLLY', unit: 'CHARACTERS', quantity: 4200, calls: 4, costUsd: 0.0672 },
      ],
      totalCalls: 17,
      lastUsageAt: new Date().toISOString(),
    };
  }
  async getCourseQuote(courseId: string, input: PricingQuoteInput): Promise<CourseQuoteView> {
    await delay();
    const summary = await this.getCourseCost(courseId);
    const quote = computeQuote(summary.providerCostUsd, input);
    return { ...quote, summary };
  }
  async listFolders(kind: FolderKind = 'COURSE'): Promise<FolderView[]> {
    await delay();
    if (kind === 'PODCAST') return [];
    return this.folders.map((f) => ({
      ...f,
      courseCount: this.courses.filter((c) => (c.folderId ?? null) === f.id).length,
    }));
  }
  async createFolder(input: CreateFolder): Promise<FolderView> {
    await delay();
    const folder: FolderView = {
      id: id('fld'),
      kind: input.kind ?? 'COURSE',
      name: input.name,
      parentId: input.parentId ?? null,
      position: this.folders.filter((f) => f.parentId === (input.parentId ?? null)).length,
      courseCount: 0,
    };
    this.folders.push(folder);
    return folder;
  }
  async updateFolder(folderId: string, input: UpdateFolder): Promise<FolderView> {
    await delay();
    const f = this.folders.find((x) => x.id === folderId);
    if (!f) throw new Error('Cartella non trovata');
    if (input.name !== undefined) f.name = input.name;
    if (input.parentId !== undefined) f.parentId = input.parentId;
    return { ...f, courseCount: this.courses.filter((c) => (c.folderId ?? null) === f.id).length };
  }
  async deleteFolder(folderId: string): Promise<void> {
    await delay();
    this.folders = this.folders.filter((f) => f.id !== folderId);
    // I corsi tornano in radice; le sottocartelle risalgono.
    for (const c of this.courses) if (c.folderId === folderId) c.folderId = null;
    for (const f of this.folders) if (f.parentId === folderId) f.parentId = null;
  }
  async moveCourse(courseId: string, folderId: string | null): Promise<void> {
    await delay();
    const c = this.courses.find((x) => x.id === courseId);
    if (!c) throw new Error('Corso non trovato');
    c.folderId = folderId;
  }

  /** Utenti in-memory per il pannello admin (demo). */
  private users: AdminUserView[] = [
    { id: 'u-owner', email: 'owner@demo.test', displayName: 'Dev Owner', role: 'OWNER', createdAt: new Date().toISOString() },
  ];
  async listUsers(): Promise<AdminUserView[]> {
    await delay(120);
    return [...this.users];
  }
  async createUser(input: { email: string; displayName?: string; role: AppUserRole }): Promise<AdminUserView> {
    await delay();
    if (this.users.some((u) => u.email.toLowerCase() === input.email.toLowerCase())) {
      throw new Error('Esiste già un utente con questa email');
    }
    const u: AdminUserView = {
      id: id('user'),
      email: input.email,
      displayName: input.displayName ?? null,
      role: input.role,
      createdAt: new Date().toISOString(),
    };
    this.users.push(u);
    return u;
  }
  /** Libreria video in-memory. */
  private videos: VideoAssetView[] = [];
  private images: ImageAssetView[] = [];
  /** Dove compare una chiave/URL immagine nei corsi del mock. */
  private imageUsages(url: string): MediaUsage[] {
    const out: MediaUsage[] = [];
    for (const c of this.courses) {
      if (c.coverImageUrl === url) out.push({ courseId: c.id, courseTitle: c.title, place: 'Copertina del corso' });
      for (const m of this.modules[c.id] ?? []) {
        if (m.coverImageUrl === url) out.push({ courseId: c.id, courseTitle: c.title, place: `Copertina del modulo «${m.title}»` });
        for (const l of m.lessons) {
          if (JSON.stringify(l.blocks).includes(JSON.stringify(url))) out.push({ courseId: c.id, courseTitle: c.title, place: l.title, lessonId: l.id });
        }
      }
    }
    return out;
  }
  async listImages(): Promise<ImageAssetView[]> {
    await delay(80);
    return this.images.map((i) => ({ ...i, usages: i.url ? this.imageUsages(i.url) : [] }));
  }
  async uploadImageAsset(file: File): Promise<ImageAssetView> {
    await delay();
    const url = await new Promise<string>((res) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result));
      r.readAsDataURL(file);
    });
    const dims = await new Promise<{ w: number; h: number } | null>((res) => {
      const img = new Image();
      img.onload = () => res({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = () => res(null);
      img.src = url;
    });
    const v: ImageAssetView = {
      id: id('img'),
      title: file.name.replace(/\.[^.]+$/, ''),
      alt: '',
      source: 'upload',
      url,
      downloadUrl: url,
      mimeType: file.type || null,
      sizeBytes: file.size,
      width: dims?.w ?? null,
      height: dims?.h ?? null,
      prompt: null,
      attribution: null,
      originCourseTitle: null,
      usages: [],
      createdAt: new Date().toISOString(),
    };
    this.images.unshift(v);
    return v;
  }
  async updateImageAsset(imgId: string, patch: UpdateImageAsset): Promise<ImageAssetView> {
    await delay(60);
    const i = this.images.find((x) => x.id === imgId);
    if (!i) throw new Error('Immagine non trovata');
    Object.assign(i, patch);
    return { ...i, usages: i.url ? this.imageUsages(i.url) : [] };
  }
  async deleteImageAsset(imgId: string): Promise<void> {
    await delay(60);
    const i = this.images.find((x) => x.id === imgId);
    if (i?.url && this.imageUsages(i.url).length > 0) throw new Error('API 409: Immagine usata nei corsi: toglila prima.');
    this.images = this.images.filter((x) => x.id !== imgId);
  }
  async attachImageAsset(imgId: string, target: AttachImageAsset): Promise<{ attached: true }> {
    await delay();
    const i = this.images.find((x) => x.id === imgId);
    if (!i?.url) throw new Error('Immagine non trovata');
    if (target.target === 'course-cover') {
      const c = this.courses.find((x) => x.id === target.courseId);
      if (c) c.coverImageUrl = i.url;
      return { attached: true };
    }
    if (target.target === 'module-cover') {
      const m = (this.modules[target.courseId] ?? []).find((x) => x.id === target.moduleId);
      if (m) m.coverImageUrl = i.url;
      return { attached: true };
    }
    const l = this.findLesson(target.courseId, target.lessonId);
    const b = l.blocks.find((x) => x.id === target.blockId);
    if (!b) throw new Error('Blocco non trovato');
    const found: Array<Record<string, unknown>> = [];
    const visit = (n: unknown): void => {
      if (Array.isArray(n)) return n.forEach(visit);
      if (!n || typeof n !== 'object') return;
      const o = n as Record<string, unknown>;
      if (o.kind === 'image') found.push(o);
      Object.values(o).forEach(visit);
    };
    visit(b);
    const ref = found[target.mediaIndex ?? 0] ?? found[0];
    if (!ref) throw new Error('Nel blocco non c\u2019è un posto per un\u2019immagine');
    ref.storageKey = i.url;
    if (!ref.alt) ref.alt = i.alt;
    delete ref.placeholderPrompt;
    l.updatedAt = new Date().toISOString();
    return { attached: true };
  }
  async listVideos(filter?: { source?: string; channel?: string }): Promise<VideoAssetView[]> {
    await delay(80);
    return this.videos.filter(
      (v) => (!filter?.source || v.source === filter.source) && (!filter?.channel || v.channel === filter.channel),
    );
  }
  async listVideoChannels(): Promise<string[]> {
    await delay(40);
    return [...new Set(this.videos.map((v) => v.channel).filter((c): c is string => !!c))];
  }
  async createExternalVideo(input: CreateExternalVideo): Promise<VideoAssetView> {
    await delay();
    const v: VideoAssetView = {
      id: id('vid'),
      title: input.title,
      description: input.description ?? '',
      source: input.source,
      url: input.externalUrl,
      downloadUrl: null,
      externalUrl: input.externalUrl,
      externalId: null,
      channel: input.channel ?? null,
      thumbnailUrl: null,
      durationSec: null,
      transcript: [],
      transcriptStatus: 'none',
      slideImportId: null,
      generationCost: null,
      sizeBytes: null,
      mimeType: null,
      usages: [],
      createdAt: new Date().toISOString(),
    };
    this.videos.unshift(v);
    return v;
  }
  async uploadVideoAsset(file: File, meta?: { title?: string; channel?: string }): Promise<VideoAssetView> {
    await delay();
    const v: VideoAssetView = {
      id: id('vid'),
      title: meta?.title ?? file.name.replace(/\.[^.]+$/, ''),
      description: '',
      source: 'upload',
      url: URL.createObjectURL(file),
      downloadUrl: URL.createObjectURL(file),
      externalUrl: null,
      externalId: null,
      channel: meta?.channel ?? null,
      thumbnailUrl: null,
      durationSec: null,
      transcript: [],
      transcriptStatus: 'ready',
      slideImportId: null,
      generationCost: null,
      sizeBytes: null,
      mimeType: null,
      usages: [],
      createdAt: new Date().toISOString(),
    };
    this.videos.unshift(v);
    return v;
  }
  async updateVideoAsset(vid: string, input: UpdateVideoAsset): Promise<VideoAssetView> {
    await delay();
    const v = this.videos.find((x) => x.id === vid);
    if (!v) throw new Error('Video non trovato');
    if (input.title !== undefined) v.title = input.title;
    if (input.description !== undefined) v.description = input.description;
    if (input.channel !== undefined) v.channel = input.channel;
    return { ...v };
  }
  async setVideoThumbnail(vid: string, file: Blob): Promise<VideoAssetView> {
    await delay();
    const v = this.videos.find((x) => x.id === vid);
    if (!v) throw new Error('Video non trovato');
    v.thumbnailUrl = URL.createObjectURL(file);
    return { ...v };
  }
  async clearVideoThumbnail(vid: string): Promise<VideoAssetView> {
    await delay();
    const v = this.videos.find((x) => x.id === vid);
    if (!v) throw new Error('Video non trovato');
    v.thumbnailUrl = null;
    return { ...v };
  }
  async deleteVideoAsset(vid: string): Promise<void> {
    await delay();
    this.videos = this.videos.filter((x) => x.id !== vid);
  }
  async attachVideoFromLibrary(courseId: string, lessonId: string, blockId: string, videoAssetId: string): Promise<void> {
    await delay();
    const asset = this.videos.find((v) => v.id === videoAssetId);
    const lesson = this.findLesson(courseId, lessonId);
    const block = lesson.blocks.find((b) => b.id === blockId);
    if (!asset || !block) return;
    const payload = (block.payload ?? {}) as Record<string, unknown>;
    payload.video = {
      kind: 'video',
      source: asset.source,
      storageKey: asset.source === 'upload' ? asset.url ?? undefined : undefined,
      externalUrl: asset.externalUrl ?? undefined,
      externalId: asset.externalId ?? undefined,
      alt: asset.title,
    };
    payload.transcript = asset.transcript;
    payload.transcriptStatus = asset.transcriptStatus;
    (block as { payload: unknown }).payload = payload;
  }
  async setVideoTranscript(courseId: string, lessonId: string, blockId: string, transcript: TranscriptCue[]): Promise<void> {
    await delay();
    const lesson = this.findLesson(courseId, lessonId);
    const block = lesson.blocks.find((b) => b.id === blockId);
    if (!block) return;
    const sorted = [...transcript].sort((a, b) => a.start - b.start);
    const payload = (block.payload ?? {}) as Record<string, unknown>;
    payload.transcript = sorted;
    payload.transcriptStatus = sorted.length > 0 ? 'ready' : 'none';
    (block as { payload: unknown }).payload = payload;
  }
  async retranscribeVideo(courseId: string, lessonId: string, blockId: string): Promise<{ status: 'processing' }> {
    await delay(300);
    const lesson = this.findLesson(courseId, lessonId);
    const block = lesson.blocks.find((b) => b.id === blockId);
    if (block) {
      const payload = (block.payload ?? {}) as Record<string, unknown>;
      payload.transcriptStatus = 'processing';
      (block as { payload: unknown }).payload = payload;
      // Simula il completamento dell'ASR dopo un po'.
      setTimeout(() => {
        const p = (block.payload ?? {}) as Record<string, unknown>;
        p.transcript = [
          { id: 'cue-0', start: 0, end: 2, text: 'Trascrizione demo (mock).' },
          { id: 'cue-1', start: 2, end: 5, text: 'Le righe si evidenziano come karaoke.' },
        ];
        p.transcriptStatus = 'ready';
        (block as { payload: unknown }).payload = p;
      }, 2500);
    }
    return { status: 'processing' };
  }

  // Generazione video con avatar parlante (HeyGen) — mock in-memory, paginato.
  async listVideoAvatars(
    _courseId: string,
    opts?: { source?: 'mine' | 'stock'; token?: string; q?: string },
  ): Promise<Page<AvatarOption>> {
    await delay(200);
    const q = (opts?.q ?? '').toLowerCase();
    const all: AvatarOption[] =
      opts?.source === 'mine'
        ? [{ id: 'mock-mine-1', name: 'Il mio avatar (demo)', gender: 'male', source: 'mine', group: 'Jack', groupType: 'PHOTO' }]
        : [
            { id: 'mock-avatar-1', name: 'Avatar demo (donna)', gender: 'female', source: 'stock', groupType: 'PUBLIC' },
            { id: 'mock-avatar-2', name: 'Avatar demo (uomo)', gender: 'male', source: 'stock', groupType: 'PUBLIC' },
          ];
    const items = q ? all.filter((a) => a.name.toLowerCase().includes(q)) : all;
    return { items };
  }
  async listVideoVoices(
    _courseId: string,
    opts?: { language?: string; token?: string; q?: string },
  ): Promise<Page<VoiceOption>> {
    await delay(200);
    const q = (opts?.q ?? '').toLowerCase();
    const all: VoiceOption[] = [
      { id: 'mock-voice-it', name: 'Voce demo IT', language: 'Italian', gender: 'female' },
      { id: 'mock-voice-en', name: 'Voce demo EN', language: 'English', gender: 'male' },
    ];
    const items = q ? all.filter((v) => v.name.toLowerCase().includes(q)) : all;
    return { items };
  }
  async generateConceptVideo(
    courseId: string,
    lessonId: string,
    blockId: string,
    _input?: { avatarId?: string; voiceId?: string; script?: string },
  ): Promise<GenerateVideoRef> {
    await delay(400);
    const lesson = this.findLesson(courseId, lessonId);
    // Trasformare un concetto in video rende la lezione video-first (come il server).
    (lesson as { videoFirst?: boolean }).videoFirst = true;
    const block = lesson.blocks.find((b) => b.id === blockId);
    if (block) {
      // Se il concetto è un rich_text, simula la conversione in video_checkpoint.
      if (block.type === 'rich_text') (block as { type: string }).type = 'video_checkpoint';
      const payload = (block.payload ?? {}) as Record<string, unknown>;
      payload.videoGenStatus = 'processing';
      if (!payload.video) payload.video = { kind: 'video', alt: '', source: 'upload' };
      (block as { payload: unknown }).payload = payload;
      // Dopo un po' simula il completamento del rendering (processing -> ready).
      setTimeout(() => {
        const p = (block.payload ?? {}) as Record<string, unknown>;
        p.videoGenStatus = 'ready';
        p.video = { kind: 'video', alt: 'Video avatar (demo)', source: 'upload', storageKey: '#mock-heygen-video' };
        (block as { payload: unknown }).payload = p;
      }, 3000);
    }
    this.pushAudit('course.generate_concept_video', 'lesson', lessonId);
    return { status: 'processing', blockId, jobRef: `mock-heygen-${Date.now()}`, remainingThisMonth: 2 };
  }
  async generateScenesCartoon(
    courseId: string,
    lessonId: string,
    blockId: string,
    nodeId?: string,
  ): Promise<{ started: number; remainingThisMonth: number }> {
    await delay(400);
    const lesson = this.findLesson(courseId, lessonId);
    const block = lesson.blocks.find((b) => b.id === blockId);
    let started = 0;
    if (block && block.type === 'branching_scenario') {
      const payload = (block.payload ?? {}) as Record<string, unknown>;
      const nodes = Array.isArray(payload.nodes) ? (payload.nodes as Array<Record<string, unknown>>) : [];
      for (const node of nodes) {
        if (nodeId && node.id !== nodeId) continue;
        const media = (node.media ?? {}) as Record<string, unknown>;
        if (String(media.kind) !== 'video' || media.storageKey) continue;
        media.videoGenStatus = 'processing';
        node.media = media;
        started++;
        setTimeout(() => {
          media.videoGenStatus = 'ready';
          media.storageKey = '#mock-nova-reel';
          node.media = media;
        }, 3000);
      }
      (block as { payload: unknown }).payload = payload;
    }
    this.pushAudit('course.generate_scene_cartoon', 'lesson', lessonId);
    return { started, remainingThisMonth: Math.max(0, 20 - started) };
  }

  // Gestione avatar HeyGen del tenant (Impostazioni → Avatar) — mock in-memory.
  private myAvatars: AvatarOption[] = [
    { id: 'mock-mine-1', name: 'Il mio avatar (demo)', gender: 'male', source: 'mine', group: 'Il mio avatar (demo)', groupType: 'PHOTO' },
  ];

  async listMyAvatars(q?: string, _refresh?: boolean): Promise<Page<AvatarOption>> {
    await delay(200);
    const query = (q ?? '').toLowerCase();
    const items = query ? this.myAvatars.filter((a) => a.name.toLowerCase().includes(query)) : [...this.myAvatars];
    return { items };
  }
  async getAvatarCapabilities(): Promise<{ canCreateTwin: boolean }> {
    return { canCreateTwin: false };
  }
  async listAvatarGroups(): Promise<AvatarGroupView[]> {
    await delay(200);
    return this.myAvatars.map((a) => ({
      groupId: a.id,
      name: a.name,
      previewUrl: a.previewUrl,
      kind: 'photo' as const,
      status: 'completed' as const,
      consentStatus: null,
      looks: 1,
      attested: true,
      access: { tenantId: 'tenant-dev', tenantName: 'Acme', userIds: [], canManage: true },
    }));
  }
  async getAvatarAccessTargets(): Promise<AvatarAccessTargets> {
    return {
      tenants: [{ id: 'tenant-dev', name: 'Acme' }],
      users: [{ id: 'u-dev', tenantId: 'tenant-dev', email: 'owner@acme.test', displayName: 'Dev Owner' }],
      canPickTenant: true,
    };
  }
  async setAvatarAccess(_groupId: string, input: { tenantId?: string; userIds: string[] }): Promise<AvatarAccessView> {
    return { tenantId: input.tenantId ?? 'tenant-dev', tenantName: 'Acme', userIds: input.userIds, canManage: true };
  }
  async requestAvatarConsent(): Promise<AvatarConsentRequest> {
    throw new Error('Consenso non disponibile in modalità demo');
  }
  async createDigitalTwin(_name: string, _file: File, _consent: boolean): Promise<CreateAvatarResult> {
    throw new Error('Digital twin non disponibile in modalità demo');
  }
  async createPhotoAvatar(name: string, _file: File, _consent: boolean): Promise<CreateAvatarResult> {
    await delay(500);
    const groupId = `mock-group-${Date.now()}`;
    const avatarId = `mock-look-${Date.now()}`;
    this.myAvatars = [
      ...this.myAvatars,
      { id: groupId, name, source: 'mine', group: name, groupType: 'PHOTO' },
    ];
    this.pushAudit('tenant.create_avatar', 'avatar', avatarId);
    return { avatarId, groupId, name, status: 'completed', supportedEngines: ['avatar_iii', 'avatar_iv', 'avatar_v'] };
  }
  async createPromptAvatar(name: string, _prompt: string): Promise<CreateAvatarResult> {
    await delay(500);
    const groupId = `mock-group-${Date.now()}`;
    const avatarId = `mock-look-${Date.now()}`;
    this.myAvatars = [
      ...this.myAvatars,
      { id: groupId, name, source: 'mine', group: name, groupType: 'PHOTO' },
    ];
    this.pushAudit('tenant.create_avatar', 'avatar', avatarId);
    return { avatarId, groupId, name, status: 'completed', supportedEngines: ['avatar_iii', 'avatar_iv', 'avatar_v'] };
  }
  async getAvatarLook(_lookId: string): Promise<AvatarLookStatus> {
    await delay(200);
    return { status: 'completed', supportedEngines: ['avatar_iii', 'avatar_iv', 'avatar_v'] };
  }
  async deleteAvatar(groupId: string): Promise<void> {
    await delay(300);
    this.myAvatars = this.myAvatars.filter((a) => a.id !== groupId);
    this.pushAudit('tenant.delete_avatar', 'avatar', groupId);
  }

  async searchStockImages(_courseId: string, q: string): Promise<StockImageSearchResponse> {
    await delay();
    if (!q.trim()) return { provider: 'pexels', results: [] };
    const results = Array.from({ length: 6 }).map((_, i) => ({
      id: `mock-${i}`,
      provider: 'pexels' as const,
      thumbUrl: `https://picsum.photos/seed/${encodeURIComponent(q)}-${i}/320/240`,
      alt: `${q} (immagine di esempio ${i + 1})`,
      authorName: `Autore ${i + 1}`,
      authorUrl: 'https://www.pexels.com',
      sourceUrl: 'https://www.pexels.com',
      width: 1920,
      height: 1280,
    }));
    return { provider: 'pexels', results };
  }
  async attachStockImage(
    _courseId: string,
    _lessonId: string,
    _input: AttachStockImageInput,
  ): Promise<{ attached: true; url: string }> {
    await delay();
    return { attached: true, url: 'https://picsum.photos/seed/attached/1280/720' };
  }
  async uploadBlockImage(
    _courseId: string,
    _lessonId: string,
    _input: { blockId: string; file: File; mediaIndex?: number; alt?: string },
  ): Promise<{ attached: true; url: string }> {
    await delay();
    return { attached: true, url: 'https://picsum.photos/seed/uploaded/1280/720' };
  }
  async attachStockCover(
    _courseId: string,
    _input: AttachStockCoverInput,
  ): Promise<{ attached: true; url: string }> {
    await delay();
    return { attached: true, url: 'https://picsum.photos/seed/cover/1280/720' };
  }
  async attachStockModuleCover(
    _courseId: string,
    _moduleId: string,
    _input: AttachStockCoverInput,
  ): Promise<{ attached: true; url: string }> {
    await delay();
    return { attached: true, url: 'https://picsum.photos/seed/modcover/1280/720' };
  }
  async uploadCover(_courseId: string, _file: File): Promise<{ attached: true; url: string }> {
    await delay();
    return { attached: true, url: 'https://picsum.photos/seed/upcover/1280/720' };
  }
  async uploadModuleCover(
    _courseId: string,
    _moduleId: string,
    _file: File,
  ): Promise<{ attached: true; url: string }> {
    await delay();
    return { attached: true, url: 'https://picsum.photos/seed/upmodcover/1280/720' };
  }

  async redeemSso(_ticket: string): Promise<SsoRedeemResult> {
    await delay();
    return {
      access_token: 'mock-sso-token',
      token_type: 'Bearer',
      expires_in: 28800,
      user: { id: 'u-sso', email: 'sso@ondemand.test', displayName: 'Utente SSO', role: 'VIEWER' },
      tenant: { id: 'tenant-dev' },
    };
  }

  private findLesson(courseId: string, lessonId: string): LessonView {
    for (const m of this.modules[courseId] ?? []) {
      const l = m.lessons.find((x) => x.id === lessonId);
      if (l) return l;
    }
    throw new Error('Lezione non trovata');
  }
  async structureKnowledge(): Promise<never> {
    throw new Error('Funzione disponibile solo con API reale (NEXT_PUBLIC_API_MODE=real)');
  }

  // Video-lezione da slide: richiede l'API reale (PDF, HeyGen, Remotion).
  private slidesUnavailable(): never {
    throw new Error('Funzione disponibile solo con API reale (NEXT_PUBLIC_API_MODE=real)');
  }
  async importSlides(): Promise<never> { return this.slidesUnavailable(); }
  async getSlideImport(): Promise<never> { return this.slidesUnavailable(); }
  async createVideoImport(): Promise<never> { return this.slidesUnavailable(); }
  async addImportVideo(): Promise<never> { return this.slidesUnavailable(); }
  async updateImportVideos(): Promise<never> { return this.slidesUnavailable(); }
  async trimImportVideo(): Promise<never> { return this.slidesUnavailable(); }
  async arrangeImportChapters(): Promise<never> { return this.slidesUnavailable(); }
  // --- Social (dati d'esempio in memoria) ---
  private readonly social = createMockSocial();
  listSocialSeries: ApiClient['listSocialSeries'] = (...a: never[]) => (this.social.listSocialSeries as (...x: unknown[]) => never)(...a);
  getSocialSeries: ApiClient['getSocialSeries'] = (...a: never[]) => (this.social.getSocialSeries as (...x: unknown[]) => never)(...a);
  createSocialSeries: ApiClient['createSocialSeries'] = (...a: never[]) => (this.social.createSocialSeries as (...x: unknown[]) => never)(...a);
  updateSocialSeries: ApiClient['updateSocialSeries'] = (...a: never[]) => (this.social.updateSocialSeries as (...x: unknown[]) => never)(...a);
  deleteSocialSeries: ApiClient['deleteSocialSeries'] = (...a: never[]) => (this.social.deleteSocialSeries as (...x: unknown[]) => never)(...a);
  listSocialPosts: ApiClient['listSocialPosts'] = (...a: never[]) => (this.social.listSocialPosts as (...x: unknown[]) => never)(...a);
  createSocialPost: ApiClient['createSocialPost'] = (...a: never[]) => (this.social.createSocialPost as (...x: unknown[]) => never)(...a);
  listSocialIdeas: ApiClient['listSocialIdeas'] = (...a: never[]) => (this.social.listSocialIdeas as (...x: unknown[]) => never)(...a);
  deleteSocialIdea: ApiClient['deleteSocialIdea'] = (...a: never[]) => (this.social.deleteSocialIdea as (...x: unknown[]) => never)(...a);
  socialIdeas: ApiClient['socialIdeas'] = (...a: never[]) => (this.social.socialIdeas as (...x: unknown[]) => never)(...a);
  getSocialPost: ApiClient['getSocialPost'] = (...a: never[]) => (this.social.getSocialPost as (...x: unknown[]) => never)(...a);
  updateSocialPost: ApiClient['updateSocialPost'] = (...a: never[]) => (this.social.updateSocialPost as (...x: unknown[]) => never)(...a);
  deleteSocialPost: ApiClient['deleteSocialPost'] = (...a: never[]) => (this.social.deleteSocialPost as (...x: unknown[]) => never)(...a);
  writeSocialMaster: ApiClient['writeSocialMaster'] = (...a: never[]) => (this.social.writeSocialMaster as (...x: unknown[]) => never)(...a);
  writeSocialCopies: ApiClient['writeSocialCopies'] = (...a: never[]) => (this.social.writeSocialCopies as (...x: unknown[]) => never)(...a);
  approveSocialPost: ApiClient['approveSocialPost'] = (...a: never[]) => (this.social.approveSocialPost as (...x: unknown[]) => never)(...a);
  reopenSocialPost: ApiClient['reopenSocialPost'] = (...a: never[]) => (this.social.reopenSocialPost as (...x: unknown[]) => never)(...a);
  markSocialPublished: ApiClient['markSocialPublished'] = (...a: never[]) => (this.social.markSocialPublished as (...x: unknown[]) => never)(...a);
  produceSocialPost: ApiClient['produceSocialPost'] = (...a: never[]) => (this.social.produceSocialPost as (...x: unknown[]) => never)(...a);
  getSocialCapabilities: ApiClient['getSocialCapabilities'] = (...a: never[]) => (this.social.getSocialCapabilities as (...x: unknown[]) => never)(...a);
  listSocialVoices: ApiClient['listSocialVoices'] = (...a: never[]) => (this.social.listSocialVoices as (...x: unknown[]) => never)(...a);
  socialEstimate: ApiClient['socialEstimate'] = (...a: never[]) => (this.social.socialEstimate as (...x: unknown[]) => never)(...a);
  regenerateSocialSceneImage: ApiClient['regenerateSocialSceneImage'] = (...a: never[]) => (this.social.regenerateSocialSceneImage as (...x: unknown[]) => never)(...a);
  uploadSocialSceneImage: ApiClient['uploadSocialSceneImage'] = (...a: never[]) => (this.social.uploadSocialSceneImage as (...x: unknown[]) => never)(...a);
  socialKit: ApiClient['socialKit'] = (...a: never[]) => (this.social.socialKit as (...x: unknown[]) => never)(...a);
  sendSocialPost: ApiClient['sendSocialPost'] = (...a: never[]) => (this.social.sendSocialPost as (...x: unknown[]) => never)(...a);
  getSocialWebhook: ApiClient['getSocialWebhook'] = (...a: never[]) => (this.social.getSocialWebhook as (...x: unknown[]) => never)(...a);
  updateSocialWebhook: ApiClient['updateSocialWebhook'] = (...a: never[]) => (this.social.updateSocialWebhook as (...x: unknown[]) => never)(...a);
  regenerateSocialWebhookSecret: ApiClient['regenerateSocialWebhookSecret'] = (...a: never[]) => (this.social.regenerateSocialWebhookSecret as (...x: unknown[]) => never)(...a);
  testSocialWebhook: ApiClient['testSocialWebhook'] = (...a: never[]) => (this.social.testSocialWebhook as (...x: unknown[]) => never)(...a);
  async listPodcasts(): Promise<never> { return this.slidesUnavailable(); }
  async movePodcast(): Promise<never> { return this.slidesUnavailable(); }
  async getPodcast(): Promise<never> { return this.slidesUnavailable(); }
  async createPodcast(): Promise<never> { return this.slidesUnavailable(); }
  async updatePodcast(): Promise<never> { return this.slidesUnavailable(); }
  async deletePodcast(): Promise<never> { return this.slidesUnavailable(); }
  async estimateNewPodcast(): Promise<never> { return this.slidesUnavailable(); }
  async estimatePodcast(): Promise<never> { return this.slidesUnavailable(); }
  async listPodcastVoices(): Promise<never> { return this.slidesUnavailable(); }
  async previewPodcastVoice(): Promise<never> { return this.slidesUnavailable(); }
  async getPodcastVoiceCapabilities(): Promise<{ design: boolean }> { return { design: false }; }
  async designPodcastVoice(): Promise<never> { return this.slidesUnavailable(); }
  async getPodcastVoiceDesignStatus(): Promise<never> { return this.slidesUnavailable(); }
  async getVoiceStudioEstimate(): Promise<never> { return this.slidesUnavailable(); }
  async getVoiceLibrary(): Promise<never> { return this.slidesUnavailable(); }
  async setPodcastVoiceEngine(): Promise<never> { return this.slidesUnavailable(); }
  async clonePodcastVoice(): Promise<never> { return this.slidesUnavailable(); }
  async deletePodcastVoice(): Promise<never> { return this.slidesUnavailable(); }
  async listPodcastFeedItems(): Promise<never> { return this.slidesUnavailable(); }
  async addPodcastEpisode(): Promise<never> { return this.slidesUnavailable(); }
  async suggestPodcastIdeas(): Promise<never> { return this.slidesUnavailable(); }
  async listPodcastIdeas(): Promise<never[]> { return []; }
  async deletePodcastIdea(): Promise<never[]> { return []; }
  async updatePodcastEpisodes(): Promise<never> { return this.slidesUnavailable(); }
  async writePodcastScripts(): Promise<never> { return this.slidesUnavailable(); }
  async updatePodcastScript(): Promise<never> { return this.slidesUnavailable(); }
  async recordPodcastAudio(): Promise<never> { return this.slidesUnavailable(); }
  async cancelPodcastWork(): Promise<never> { return this.slidesUnavailable(); }
  async getPodcastAudioUrl(): Promise<never> { return this.slidesUnavailable(); }
  async getPodcastTranscript(): Promise<never> { return this.slidesUnavailable(); }
  async publishPodcastEpisode(): Promise<never> { return this.slidesUnavailable(); }
  async unpublishPodcastEpisode(): Promise<never> { return this.slidesUnavailable(); }
  async setPodcastFeed(): Promise<never> { return this.slidesUnavailable(); }
  async rotatePodcastFeedToken(): Promise<never> { return this.slidesUnavailable(); }
  async uploadPodcastCover(): Promise<never> { return this.slidesUnavailable(); }
  async fitSlideScript(): Promise<never> { return this.slidesUnavailable(); }
  async getVideoTiming(): Promise<never> { return this.slidesUnavailable(); }
  async getSlideScripts(): Promise<never> { return this.slidesUnavailable(); }
  async generateSlideScripts(): Promise<never> { return this.slidesUnavailable(); }
  async saveSlideScripts(): Promise<never> { return this.slidesUnavailable(); }
  async setSlideGlossary(): Promise<never> { return this.slidesUnavailable(); }
  async changeSlideAvatar(): Promise<never> { return this.slidesUnavailable(); }
  async estimateSlideClips(): Promise<never> { return this.slidesUnavailable(); }
  async getSlideClips(): Promise<never> { return this.slidesUnavailable(); }
  async startSlideClips(): Promise<never> { return this.slidesUnavailable(); }
  async getSlideLesson(): Promise<never> { return this.slidesUnavailable(); }
  async getSlideChanges(): Promise<never> { return this.slidesUnavailable(); }
  async applySlideChanges(): Promise<never> { return this.slidesUnavailable(); }
  async replaceSlides(): Promise<never> { return this.slidesUnavailable(); }
  async remasterSlideLesson(): Promise<never> { return this.slidesUnavailable(); }
  async proposeSlideSections(): Promise<never> { return this.slidesUnavailable(); }
  async getSlideDirection(): Promise<never> { return this.slidesUnavailable(); }
  async buildSlideLesson(): Promise<never> { return this.slidesUnavailable(); }

  private pushAudit(action: string, resourceType: string, resourceId: string) {
    this.audit.push({ id: id('aud'), action, resourceType, resourceId, userId: 'u-dev', createdAt: new Date().toISOString() });
  }
}
