import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import {
  Block,
  Question,
  Assessment,
  CourseOutline,
  CONTRACTS_VERSION,
  LessonFormat,
  lessonFlagsFromFormat,
  resolveLessonLayout,
  lessonContentInputHash,
  lessonContentStale,
  type LessonFormat as LessonFormatType,
  type Block as BlockType,
  type Question as QuestionType,
  type Assessment as AssessmentType,
} from '@scorm/contracts';
import type { ObjectStorage } from '@scorm/domain';
import { PrismaService } from '../prisma/prisma.service.js';
import { OBJECT_STORAGE } from '../providers/provider.constants.js';

/** TTL dell'URL firmato per i media in anteprima. */
const PREVIEW_URL_TTL_SEC = 6 * 3600;

/** Schema per la lista di block di una lezione (validazione JSONB). */
export const BlockArray = z.array(Block);
/** Schema per la lista di objectives. */
export const ObjectivesArray = z.array(z.string());

export interface CreateModuleInput {
  title: string;
  summary?: string;
}

export interface CreateLessonInput {
  title: string;
}

/**
 * Gestione della gerarchia di contenuti del corso (Requisito 4.2): moduli,
 * lezioni (con block tipizzati) e assessment (con question tipizzate). I payload
 * ricchi sono validati con gli schema Zod dei contratti prima di essere salvati
 * come JSONB.
 */
@Injectable()
export class ModulesService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
  ) {}

  // --- Moduli ---------------------------------------------------------------

  async addModule(tenantId: string, courseId: string, input: CreateModuleInput) {
    await this.requireCourse(tenantId, courseId);
    const position = await this.prisma.module.count({ where: { courseId } });
    return this.prisma.module.create({
      data: { courseId, title: input.title, summary: input.summary, position },
    });
  }

  async listModules(tenantId: string, courseId: string) {
    const course = await this.requireCourse(tenantId, courseId);
    // Input del brief che concorrono all'impronta di generazione dei contenuti.
    const brief = (course.brief ?? {}) as {
      courseFocus?: string | null;
      tone?: string | null;
      knowledgeDocIds?: string[];
    };
    const modules = await this.prisma.module.findMany({
      where: { courseId },
      orderBy: { position: 'asc' },
      include: { lessons: { orderBy: { position: 'asc' } } },
    });
    // Risolve gli storageKey dei media (chiavi S3) in URL firmati per
    // l'anteprima nel browser. La persistenza mantiene le chiavi; l'export le
    // usa per includere i file nel pacchetto.
    for (const m of modules) {
      // Copertina del modulo (se presente): risolve in URL firmato.
      const modAny = m as typeof m & { coverImageUrl?: string };
      if (m.coverImageKey) {
        try {
          modAny.coverImageUrl = await this.storage.getSignedUrl(m.coverImageKey, { expiresInSec: PREVIEW_URL_TTL_SEC });
        } catch { /* copertina non risolvibile */ }
      }
      for (const l of m.lessons) {
        if (Array.isArray(l.blocks)) {
          await this.signMediaUrls(l.blocks as unknown[]);
        }
        // Stato "da rigenerare": confronta l'impronta salvata (contentInputHash)
        // con quella CORRENTE (formato lezione + obiettivi + taglio/tono/fonti
        // del brief + versione prompt). Solo se la lezione HA contenuti e
        // un'impronta salvata (stato noto): i contenuti pre-impronta restano
        // "ignoti" (nessun falso allarme).
        const lessonAny = l as typeof l & {
          format?: string | null;
          videoFirst?: boolean;
          pillola?: boolean;
          objectives?: unknown;
          contentInputHash?: string | null;
          contentStale?: boolean;
        };
        const hasBlocks = Array.isArray(l.blocks) && (l.blocks as unknown[]).length > 0;
        const currentHash = lessonContentInputHash({
          format: resolveLessonLayout({
            format: lessonAny.format,
            videoFirst: lessonAny.videoFirst,
            pillola: lessonAny.pillola,
          }),
          objectives: Array.isArray(lessonAny.objectives) ? (lessonAny.objectives as string[]) : [],
          courseFocus: brief.courseFocus,
          tone: brief.tone,
          knowledgeDocIds: brief.knowledgeDocIds,
        });
        lessonAny.contentStale = hasBlocks && lessonContentStale(lessonAny.contentInputHash, currentHash);
        // Risolve la narrazione audio (chiave S3) in URL firmato per il player.
        const lessonWithAudio = l as typeof l & { narrationKey?: string | null; narrationUrl?: string };
        if (lessonWithAudio.narrationKey) {
          try {
            lessonWithAudio.narrationUrl = await this.storage.getSignedUrl(
              lessonWithAudio.narrationKey,
              { expiresInSec: PREVIEW_URL_TTL_SEC },
            );
          } catch {
            // Narrazione non risolvibile: il player semplicemente non comparirà.
          }
        }
      }
    }
    return modules;
  }

  /** Sostituisce (in-place, solo nella vista) le chiavi S3 dei media con URL firmati. */
  private async signMediaUrls(blocks: unknown[]): Promise<void> {
    const refs: Array<Record<string, unknown>> = [];
    const visit = (node: unknown): void => {
      if (Array.isArray(node)) return node.forEach(visit);
      if (node === null || typeof node !== 'object') return;
      const obj = node as Record<string, unknown>;
      if (typeof obj.storageKey === 'string' && obj.storageKey && !obj.storageKey.startsWith('http')) {
        refs.push(obj);
      }
      for (const v of Object.values(obj)) visit(v);
    };
    visit(blocks);
    await Promise.all(
      refs.map(async (ref) => {
        try {
          ref.storageKey = await this.storage.getSignedUrl(ref.storageKey as string, {
            expiresInSec: PREVIEW_URL_TTL_SEC,
          });
        } catch {
          // Se la firma fallisce, lascia la chiave: l'anteprima mostrerà il placeholder.
        }
      }),
    );
  }

  /**
   * Elimina un modulo (e, per cascade, le sue lezioni) e ricompatta le position
   * dei moduli rimanenti del corso, così da non lasciare buchi.
   */
  async deleteModule(tenantId: string, courseId: string, moduleId: string) {
    await this.requireModule(tenantId, courseId, moduleId);
    await this.prisma.$transaction(async (tx) => {
      await tx.module.delete({ where: { id: moduleId } });
      const remaining = await tx.module.findMany({
        where: { courseId },
        orderBy: { position: 'asc' },
        select: { id: true },
      });
      await Promise.all(
        remaining.map((m, index) =>
          tx.module.update({ where: { id: m.id }, data: { position: index } }),
        ),
      );
    });
    return { deleted: true };
  }

  /**
   * Elimina una lezione e ricompatta le position delle lezioni rimanenti nel
   * modulo. (La cancellazione dei block avviene con la lezione stessa.)
   */
  async deleteLesson(tenantId: string, courseId: string, moduleId: string, lessonId: string) {
    await this.requireLesson(tenantId, courseId, moduleId, lessonId);
    await this.prisma.$transaction(async (tx) => {
      await tx.lesson.delete({ where: { id: lessonId } });
      const remaining = await tx.lesson.findMany({
        where: { moduleId },
        orderBy: { position: 'asc' },
        select: { id: true },
      });
      await Promise.all(
        remaining.map((l, index) =>
          tx.lesson.update({ where: { id: l.id }, data: { position: index } }),
        ),
      );
    });
    return { deleted: true };
  }

  /**
   * Riordina moduli e lezioni (drag&drop). `order` elenca TUTTI i moduli del corso nel nuovo
   * ordine, ciascuno con TUTTE le sue lezioni nel nuovo ordine: non si spostano lezioni da un
   * modulo all'altro né si perdono elementi. Allinea anche l'outline salvato (match per titolo)
   * così una successiva riconciliazione non annulla l'ordine scelto.
   */
  async reorderStructure(
    tenantId: string,
    courseId: string,
    order: Array<{ id: string; lessonIds: string[] }>,
  ) {
    const course = await this.requireCourse(tenantId, courseId);
    const modules = await this.prisma.module.findMany({
      where: { courseId },
      include: { lessons: { select: { id: true, title: true } } },
    });
    const same = (a: string[], b: string[]) =>
      a.length === b.length && new Set(a).size === a.length && b.every((x) => a.includes(x));
    if (!same(order.map((m) => m.id), modules.map((m) => m.id))) {
      throw new BadRequestException('L\'elenco dei moduli non corrisponde a quello del corso');
    }
    for (const o of order) {
      const m = modules.find((x) => x.id === o.id)!;
      if (!same(o.lessonIds, m.lessons.map((l) => l.id))) {
        throw new BadRequestException(`Le lezioni del modulo «${m.title}» non corrispondono`);
      }
    }
    await this.prisma.$transaction(async (tx) => {
      for (const [mi, o] of order.entries()) {
        await tx.module.update({ where: { id: o.id }, data: { position: mi } });
        for (const [li, lessonId] of o.lessonIds.entries()) {
          await tx.lesson.update({ where: { id: lessonId }, data: { position: li } });
        }
      }
      // Outline salvato: stesso ordine (best effort, per titolo normalizzato).
      const parsed = course.outline ? CourseOutline.safeParse(course.outline) : null;
      if (parsed?.success) {
        const norm = (t: string) => t.trim().toLowerCase().replace(/\s+/g, ' ');
        const byTitle = new Map(parsed.data.modules.map((m) => [norm(m.title), m]));
        const next: typeof parsed.data.modules = [];
        for (const o of order) {
          const dbm = modules.find((x) => x.id === o.id)!;
          const om = byTitle.get(norm(dbm.title));
          if (!om) continue;
          const lessons = new Map(om.lessons.map((l) => [norm(l.title), l]));
          const sorted = o.lessonIds
            .map((id) => lessons.get(norm(dbm.lessons.find((l) => l.id === id)!.title)))
            .filter((l): l is NonNullable<typeof l> => Boolean(l));
          const rest = om.lessons.filter((l) => !sorted.includes(l));
          next.push({ ...om, lessons: [...sorted, ...rest] });
        }
        const rest = parsed.data.modules.filter((m) => !next.includes(m) && !next.some((n) => norm(n.title) === norm(m.title)));
        if (next.length > 0) {
          await tx.course.update({
            where: { id: courseId },
            data: { outline: { ...parsed.data, modules: [...next, ...rest] } as object },
          });
        }
      }
    });
    return this.listModules(tenantId, courseId);
  }

  /**
   * Materializza l'outline (generato dall'AI) nelle entità Module/Lesson,
   * RICONCILIANDO la struttura con l'outline corrente (Requisito 4.1 -> 4.2):
   *  - crea moduli/lezioni presenti nell'outline ma non ancora nel DB;
   *  - allinea posizioni e summary/obiettivi all'outline;
   *  - rimuove moduli/lezioni non più presenti nell'outline SOLO se "vuoti"
   *    (lezioni senza block; moduli le cui lezioni sono tutte senza block), così
   *    una rigenerazione dell'outline non lascia duplicati orfani.
   * Non elimina MAI contenuti già prodotti: le lezioni con block vengono
   * preservate anche se non più nell'outline (vanno rimosse manualmente). Il
   * match è per titolo normalizzato (case/spazi), più robusto del match esatto.
   * Restituisce la gerarchia aggiornata.
   */
  async materializeOutline(tenantId: string, courseId: string) {
    const course = await this.requireCourse(tenantId, courseId);
    const parsed = course.outline ? CourseOutline.safeParse(course.outline) : null;
    if (!parsed || !parsed.success) {
      throw new BadRequestException(
        "Il corso non ha un outline valido da materializzare: genera prima l'outline",
      );
    }
    // Formato GLOBALE forzato dal brief, se presente: vince su tutto e assegna
    // lo stesso formato a ogni lezione. Altrimenti il formato è deciso
    // PER-LEZIONE dall'outline (campo format, con fallback ai flag storici).
    const briefFormat = (course.brief as { format?: string } | null)?.format;
    const forcedLessonFormat: LessonFormatType | null =
      briefFormat === 'pillole'
        ? 'pillola'
        : briefFormat === 'pillole_interattive'
          ? 'pillola_interattiva'
          : briefFormat === 'video_first' || (course.brief as { videoFirst?: boolean } | null)?.videoFirst
            ? 'video_first'
            : null;

    /** Formato effettivo di una lezione dell'outline (globale forzato → outline → standard). */
    const resolveLessonFormat = (lo: { format?: unknown; videoFirst?: boolean }): LessonFormatType => {
      if (forcedLessonFormat) return forcedLessonFormat;
      const parsed = LessonFormat.safeParse(lo.format);
      if (parsed.success) return parsed.data;
      return lo.videoFirst === true ? 'video_first' : 'standard';
    };

    const norm = (s: string): string => s.trim().toLowerCase().replace(/\s+/g, ' ');
    const hasBlocks = (blocks: unknown): boolean =>
      Array.isArray(blocks) && blocks.length > 0;

    await this.prisma.$transaction(async (tx) => {
      const existingModules = await tx.module.findMany({
        where: { courseId },
        orderBy: { position: 'asc' },
        include: { lessons: true },
      });
      const moduleByTitle = new Map(existingModules.map((m) => [norm(m.title), m]));
      const outlineModuleKeys = new Set(parsed.data.modules.map((m) => norm(m.title)));

      // Riconcilia i moduli dell'outline, nell'ordine dell'outline.
      for (let mi = 0; mi < parsed.data.modules.length; mi++) {
        const mo = parsed.data.modules[mi]!;
        let moduleRow = moduleByTitle.get(norm(mo.title));
        if (!moduleRow) {
          moduleRow = await tx.module.create({
            data: { courseId, title: mo.title, summary: mo.summary, position: mi },
            include: { lessons: true },
          });
          moduleByTitle.set(norm(mo.title), moduleRow);
        } else if (moduleRow.position !== mi || (mo.summary ?? null) !== (moduleRow.summary ?? null)) {
          // Allinea posizione e summary all'outline.
          await tx.module.update({
            where: { id: moduleRow.id },
            data: { position: mi, summary: mo.summary },
          });
        }

        const lessonByTitle = new Map(moduleRow.lessons.map((l) => [norm(l.title), l]));
        const outlineLessonKeys = new Set(mo.lessons.map((l) => norm(l.title)));

        for (let li = 0; li < mo.lessons.length; li++) {
          const lo = mo.lessons[li]!;
          const lessonRow = lessonByTitle.get(norm(lo.title));
          const format = resolveLessonFormat(lo);
          const { videoFirst, pillola } = lessonFlagsFromFormat(format);
          if (!lessonRow) {
            await tx.lesson.create({
              data: {
                moduleId: moduleRow.id,
                title: lo.title,
                position: li,
                objectives: lo.objectives as object,
                format,
                videoFirst,
                pillola,
              },
            });
          } else if (
            lessonRow.position !== li ||
            lessonRow.videoFirst !== videoFirst ||
            (lessonRow as { pillola?: boolean }).pillola !== pillola ||
            (lessonRow as { format?: string | null }).format !== format
          ) {
            await tx.lesson.update({
              where: { id: lessonRow.id },
              data: { position: li, format, videoFirst, pillola },
            });
          }
        }

        // Rimuove le lezioni non più nell'outline SOLO se senza contenuti.
        for (const l of moduleRow.lessons) {
          if (!outlineLessonKeys.has(norm(l.title)) && !hasBlocks(l.blocks)) {
            await tx.lesson.delete({ where: { id: l.id } });
          }
        }
      }

      // Rimuove i moduli non più nell'outline, SOLO se nessuna loro lezione ha
      // contenuti (altrimenti si preserva il lavoro già prodotto).
      for (const m of existingModules) {
        if (outlineModuleKeys.has(norm(m.title))) continue;
        const anyContent = m.lessons.some((l) => hasBlocks(l.blocks));
        if (!anyContent) {
          await tx.module.delete({ where: { id: m.id } });
        }
      }
    });

    return this.listModules(tenantId, courseId);
  }

  // --- Lezioni --------------------------------------------------------------

  async addLesson(tenantId: string, courseId: string, moduleId: string, input: CreateLessonInput) {
    await this.requireModule(tenantId, courseId, moduleId);
    const position = await this.prisma.lesson.count({ where: { moduleId } });
    return this.prisma.lesson.create({
      data: { moduleId, title: input.title, position },
    });
  }

  /** Imposta i block (interazioni) di una lezione, validandoli per schema. */
  async setLessonBlocks(
    tenantId: string,
    courseId: string,
    moduleId: string,
    lessonId: string,
    blocks: BlockType[],
  ) {
    await this.requireLesson(tenantId, courseId, moduleId, lessonId);
    const parsed = BlockArray.parse(blocks);
    return this.prisma.lesson.update({
      where: { id: lessonId },
      data: { blocks: parsed as object, schemaVersion: CONTRACTS_VERSION },
    });
  }

  async setLessonObjectives(
    tenantId: string,
    courseId: string,
    moduleId: string,
    lessonId: string,
    objectives: string[],
  ) {
    await this.requireLesson(tenantId, courseId, moduleId, lessonId);
    const parsed = ObjectivesArray.parse(objectives);
    return this.prisma.lesson.update({
      where: { id: lessonId },
      data: { objectives: parsed as object },
    });
  }

  /** Marca/smarca una lezione come video-first (incentrata su un video). */
  /**
   * Imposta il FORMATO didattico di una lezione (pillola/video_first/standard),
   * fonte di verità per-lezione, e allinea i flag derivati videoFirst/pillola.
   */
  async setLessonFormat(
    tenantId: string,
    courseId: string,
    moduleId: string,
    lessonId: string,
    format: LessonFormatType,
  ) {
    await this.requireLesson(tenantId, courseId, moduleId, lessonId);
    const { videoFirst, pillola } = lessonFlagsFromFormat(format);
    return this.prisma.lesson.update({
      where: { id: lessonId },
      data: { format, videoFirst, pillola },
    });
  }

  /**
   * Marca/smarca una lezione come video-first. Mantenuto per compatibilità: ora
   * delega a setLessonFormat così formato e flag restano sempre coerenti
   * (video-first → 'video_first'; altrimenti torna a 'standard').
   */
  async setLessonVideoFirst(
    tenantId: string,
    courseId: string,
    moduleId: string,
    lessonId: string,
    videoFirst: boolean,
  ) {
    return this.setLessonFormat(tenantId, courseId, moduleId, lessonId, videoFirst ? 'video_first' : 'standard');
  }

  // --- Assessment e domande -------------------------------------------------

  /**
   * Elenco leggero degli assessment del corso per l'ANTEPRIMA: solo i campi che
   * servono all'indice/sequenza (id, titolo, scope minuscolo coerente con
   * buildCourseSteps, moduleId). Nessuna domanda (non serve all'indice).
   */
  async listAssessments(tenantId: string, courseId: string) {
    await this.requireCourse(tenantId, courseId);
    const rows = await this.prisma.assessment.findMany({
      where: { courseId },
      orderBy: { createdAt: 'asc' },
      select: { id: true, title: true, scope: true, moduleId: true },
    });
    return rows.map((a) => ({
      id: a.id,
      title: a.title,
      scope: a.scope === 'FINAL' ? ('final' as const) : ('intermediate' as const),
      moduleId: a.moduleId ?? undefined,
    }));
  }

  /**
   * Assessment COMPLETO con le domande, per l'anteprima autore (Requisito 6).
   * Le domande sono ricostruite dai payload tipizzati salvati, ordinate per
   * posizione, e validate con lo schema Assessment dei contratti.
   */
  async getAssessment(
    tenantId: string,
    courseId: string,
    assessmentId: string,
  ): Promise<AssessmentType> {
    const a = await this.requireAssessment(tenantId, courseId, assessmentId);
    const questions = await this.prisma.question.findMany({
      where: { assessmentId },
      orderBy: { position: 'asc' },
      select: { payload: true },
    });
    return Assessment.parse({
      id: a.id,
      title: a.title,
      scope: a.scope === 'FINAL' ? 'final' : 'intermediate',
      moduleId: a.moduleId ?? undefined,
      questions: questions.map((q) => q.payload),
      masteryScore: a.masteryScore,
      maxAttempts: a.maxAttempts ?? undefined,
      shuffleQuestions: a.shuffleQuestions,
      shuffleAnswers: a.shuffleAnswers,
    });
  }

  async addAssessment(
    tenantId: string,
    courseId: string,
    input: { title: string; scope: 'INTERMEDIATE' | 'FINAL'; moduleId?: string },
  ) {
    await this.requireCourse(tenantId, courseId);
    return this.prisma.assessment.create({
      data: {
        courseId,
        title: input.title,
        scope: input.scope,
        moduleId: input.moduleId,
      },
    });
  }

  /** Elimina un assessment del corso (e le sue domande via cascade). */
  async deleteAssessment(tenantId: string, courseId: string, assessmentId: string) {
    await this.requireAssessment(tenantId, courseId, assessmentId);
    await this.prisma.assessment.delete({ where: { id: assessmentId } });
  }

  /**
   * Ripara i test intermedi "orfani" (moduleId mancante), che non entrano nel
   * percorso del player e quindi non bloccano l'avanzamento. Strategia:
   *  1. Collega ogni intermedio orfano al modulo dedotto dal titolo
   *     ("Modulo N — …") → modulo in posizione N; in mancanza, al primo modulo
   *     non ancora coperto da un intermedio.
   *  2. Rimuove i duplicati: se un modulo ha più intermedi, tiene il più
   *     vecchio ed elimina gli altri.
   * Idempotente: se non ci sono orfani/duplicati non cambia nulla.
   */
  async repairOrphanAssessments(
    tenantId: string,
    courseId: string,
  ): Promise<{ linked: number; removedDuplicates: number }> {
    await this.requireCourse(tenantId, courseId);
    const modules = await this.prisma.module.findMany({
      where: { courseId },
      orderBy: { position: 'asc' },
      select: { id: true, position: true },
    });
    if (modules.length === 0) return { linked: 0, removedDuplicates: 0 };

    const intermediates = await this.prisma.assessment.findMany({
      where: { courseId, scope: 'INTERMEDIATE' },
      orderBy: { createdAt: 'asc' },
      select: { id: true, title: true, moduleId: true },
    });

    // Moduli già coperti da un intermedio collegato.
    const covered = new Set(intermediates.filter((a) => a.moduleId).map((a) => a.moduleId!));
    let linked = 0;
    let removedDuplicates = 0;

    for (const a of intermediates) {
      if (a.moduleId) continue; // già collegato
      // Deduci il numero di modulo dal titolo "Modulo N — …".
      const m = /modulo\s+(\d+)/i.exec(a.title ?? '');
      let targetId: string | undefined;
      if (m) {
        const idx = Number(m[1]) - 1;
        if (idx >= 0 && idx < modules.length) targetId = modules[idx]!.id;
      }
      // Fallback: primo modulo non ancora coperto.
      if (!targetId || covered.has(targetId)) {
        const free = modules.find((mod) => !covered.has(mod.id));
        targetId = free?.id;
      }
      if (!targetId || covered.has(targetId)) {
        // Nessun modulo libero: è un duplicato → elimina.
        await this.prisma.assessment.delete({ where: { id: a.id } });
        removedDuplicates += 1;
        continue;
      }
      await this.prisma.assessment.update({ where: { id: a.id }, data: { moduleId: targetId } });
      covered.add(targetId);
      linked += 1;
    }

    return { linked, removedDuplicates };
  }

  /** Aggiunge una domanda tipizzata a un assessment, validandola per schema. */
  async addQuestion(
    tenantId: string,
    courseId: string,
    assessmentId: string,
    question: QuestionType,
  ) {
    await this.requireAssessment(tenantId, courseId, assessmentId);
    const parsed = Question.parse(question);
    const position = await this.prisma.question.count({ where: { assessmentId } });
    return this.prisma.question.create({
      data: {
        assessmentId,
        type: parsed.type,
        position,
        points: parsed.points,
        payload: parsed as object,
        schemaVersion: CONTRACTS_VERSION,
      },
    });
  }

  // --- Guardie di appartenenza ---------------------------------------------

  private async requireCourse(tenantId: string, courseId: string) {
    const course = await this.prisma.course.findFirst({ where: { id: courseId, tenantId } });
    if (!course) throw new NotFoundException('Corso non trovato');
    return course;
  }

  private async requireModule(tenantId: string, courseId: string, moduleId: string) {
    await this.requireCourse(tenantId, courseId);
    const module = await this.prisma.module.findFirst({ where: { id: moduleId, courseId } });
    if (!module) throw new NotFoundException('Modulo non trovato');
    return module;
  }

  private async requireLesson(
    tenantId: string,
    courseId: string,
    moduleId: string,
    lessonId: string,
  ) {
    await this.requireModule(tenantId, courseId, moduleId);
    const lesson = await this.prisma.lesson.findFirst({ where: { id: lessonId, moduleId } });
    if (!lesson) throw new NotFoundException('Lezione non trovata');
    return lesson;
  }

  private async requireAssessment(tenantId: string, courseId: string, assessmentId: string) {
    await this.requireCourse(tenantId, courseId);
    const assessment = await this.prisma.assessment.findFirst({
      where: { id: assessmentId, courseId },
    });
    if (!assessment) throw new NotFoundException('Assessment non trovato');
    return assessment;
  }
}
