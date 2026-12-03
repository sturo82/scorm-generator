import { BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import type { ObjectStorage } from '@scorm/domain';
import type { AttachImageAsset, ImageAssetView, MediaUsage, UpdateImageAsset } from '@scorm/contracts';
import { PrismaService } from '../prisma/prisma.service.js';
import { OBJECT_STORAGE } from '../providers/provider.constants.js';
import { MediaUsageService, type FoundImage } from './media-usage.service.js';
import { imageSize, sniffImageMime } from './image-meta.js';

const URL_TTL_SEC = 6 * 3600;
const MAX_BYTES = 8 * 1024 * 1024;
const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };

type Row = {
  id: string;
  title: string;
  alt: string;
  source: string;
  storageKey: string;
  mimeType: string | null;
  sizeBytes: number | null;
  width: number | null;
  height: number | null;
  prompt: string | null;
  attribution: Prisma.JsonValue | null;
  originCourseId: string | null;
  createdAt: Date;
};

/** Origine di un'immagine trovata in un corso, dalla chiave e dal MediaRef. */
function inferSource(f: FoundImage): 'upload' | 'ai' | 'stock' {
  if (f.source === 'stock' || f.attribution || /\/stock\//.test(f.key)) return 'stock';
  if (f.aiCover || /\/img\//.test(f.key)) return 'ai';
  return 'upload';
}

/**
 * Libreria immagini del tenant. Le immagini caricate qui vanno in `images/<tenant>/`; quelle nate
 * nei corsi (caricate, generate con l'AI, stock) si registrano da sole alla prima lettura, così la
 * libreria mostra tutto ciò che c'è già. Riusare un'immagine scrive la sua chiave nel blocco o
 * nella copertina: nessuna copia del file. Si elimina solo un'immagine che nessun corso usa.
 */
@Injectable()
export class ImagesService {
  private readonly logger = new Logger(ImagesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly usage: MediaUsageService,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
  ) {}

  async list(tenantId: string): Promise<ImageAssetView[]> {
    const scan = await this.usage.scan(tenantId);
    await this.registerFound(tenantId, scan.images);
    const rows = await this.prisma.imageAsset.findMany({ where: { tenantId }, orderBy: { createdAt: 'desc' } });
    void this.fillMetadata(rows.filter((r) => r.sizeBytes === null).slice(0, 30));
    const titles = await this.courseTitles(tenantId, rows.map((r) => r.originCourseId));
    return Promise.all(rows.map((r) => this.toView(r, scan.byKey.get(r.storageKey) ?? [], titles)));
  }

  async upload(tenantId: string, file: { mimeType: string; content: Buffer; filename?: string }): Promise<ImageAssetView> {
    const mime = sniffImageMime(file.content) ?? file.mimeType;
    const ext = EXT[mime];
    if (!ext) throw new BadRequestException('Formato non supportato: usa PNG, JPG, WebP o GIF.');
    if (file.content.byteLength === 0) throw new BadRequestException('File vuoto');
    if (file.content.byteLength > MAX_BYTES) throw new BadRequestException('Immagine troppo grande (max 8 MB).');
    const key = `images/${tenantId}/${randomUUID()}.${ext}`;
    await this.storage.putObject(key, file.content, { contentType: mime });
    const size = imageSize(file.content);
    const title = (file.filename ?? 'Immagine').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 140) || 'Immagine';
    const row = await this.prisma.imageAsset.create({
      data: { tenantId, title, source: 'upload', storageKey: key, mimeType: mime, sizeBytes: file.content.byteLength, width: size?.width ?? null, height: size?.height ?? null },
    });
    return this.toView(row, [], new Map());
  }

  async update(tenantId: string, id: string, input: UpdateImageAsset): Promise<ImageAssetView> {
    const row = await this.require(tenantId, id);
    const next = await this.prisma.imageAsset.update({
      where: { id: row.id },
      data: { ...(input.title !== undefined ? { title: input.title } : {}), ...(input.alt !== undefined ? { alt: input.alt } : {}) },
    });
    const scan = await this.usage.scan(tenantId);
    return this.toView(next, scan.byKey.get(next.storageKey) ?? [], await this.courseTitles(tenantId, [next.originCourseId]));
  }

  /** Elimina un'immagine non usata (record e file). Se è usata risponde 409 con i luoghi d'uso. */
  async delete(tenantId: string, id: string): Promise<void> {
    const row = await this.require(tenantId, id);
    const scan = await this.usage.scan(tenantId);
    const used = scan.byKey.get(row.storageKey) ?? [];
    if (used.length > 0) {
      throw new ConflictException(`Immagine usata in ${used.length} ${used.length === 1 ? 'punto' : 'punti'}: toglila prima dai corsi (${used.slice(0, 3).map((u) => `${u.courseTitle} · ${u.place}`).join('; ')}).`);
    }
    await this.prisma.imageAsset.delete({ where: { id: row.id } });
    try {
      await this.storage.deleteObject(row.storageKey);
    } catch {
      /* file non rimovibile: il record è comunque tolto */
    }
  }

  /** Inserisce un'immagine della libreria in un blocco o come copertina. */
  async attach(tenantId: string, id: string, input: AttachImageAsset): Promise<{ attached: true }> {
    const asset = await this.require(tenantId, id);
    const attribution = asset.source === 'stock' && asset.attribution ? (asset.attribution as object) : null;
    if (input.target === 'course-cover') {
      const course = await this.prisma.course.findFirst({ where: { id: input.courseId, tenantId } });
      if (!course) throw new NotFoundException('Corso non trovato');
      await this.prisma.course.update({ where: { id: course.id }, data: { coverImageKey: asset.storageKey, coverAttribution: attribution ?? Prisma.JsonNull } });
      return { attached: true };
    }
    if (input.target === 'module-cover') {
      const mod = await this.prisma.module.findFirst({ where: { id: input.moduleId, course: { id: input.courseId, tenantId } } });
      if (!mod) throw new NotFoundException('Modulo non trovato');
      await this.prisma.module.update({ where: { id: mod.id }, data: { coverImageKey: asset.storageKey, coverAttribution: attribution ?? Prisma.JsonNull } });
      return { attached: true };
    }
    const lesson = await this.prisma.lesson.findFirst({ where: { id: input.lessonId, module: { course: { id: input.courseId, tenantId } } } });
    if (!lesson) throw new NotFoundException('Lezione non trovata');
    const blocks = Array.isArray(lesson.blocks) ? (lesson.blocks as unknown[]) : [];
    const target = blocks.find((b) => (b as { id?: string }).id === input.blockId);
    if (!target) throw new NotFoundException('Blocco non trovato');
    const found: Array<Record<string, unknown>> = [];
    const visit = (node: unknown): void => {
      if (Array.isArray(node)) return node.forEach(visit);
      if (!node || typeof node !== 'object') return;
      const o = node as Record<string, unknown>;
      if (o.kind === 'image') found.push(o);
      for (const v of Object.values(o)) visit(v);
    };
    visit(target);
    const ref = found[input.mediaIndex ?? 0] ?? found[0];
    if (!ref) throw new NotFoundException('Nel blocco non c\u2019è un posto per un\u2019immagine');
    ref.storageKey = asset.storageKey;
    ref.source = asset.source === 'stock' ? 'stock' : 'upload';
    if (!ref.alt && asset.alt) ref.alt = asset.alt;
    if (attribution) ref.attribution = attribution;
    else delete ref.attribution;
    delete ref.placeholderPrompt;
    await this.prisma.lesson.update({ where: { id: lesson.id }, data: { blocks: blocks as object, updatedAt: new Date() } });
    return { attached: true };
  }

  private async require(tenantId: string, id: string): Promise<Row> {
    const row = await this.prisma.imageAsset.findFirst({ where: { id, tenantId } });
    if (!row) throw new NotFoundException('Immagine non trovata');
    return row;
  }

  /** Registra le immagini dei corsi non ancora in libreria (una riga per chiave). */
  private async registerFound(tenantId: string, found: FoundImage[]): Promise<void> {
    if (found.length === 0) return;
    const known = new Set(
      (await this.prisma.imageAsset.findMany({ where: { tenantId }, select: { storageKey: true } })).map((r) => r.storageKey),
    );
    const seen = new Set<string>();
    const data: Prisma.ImageAssetCreateManyInput[] = [];
    for (const f of found) {
      if (known.has(f.key) || seen.has(f.key)) continue;
      seen.add(f.key);
      const source = inferSource(f);
      const label = (f.alt || f.prompt || '').trim();
      data.push({
        tenantId,
        title: (label || (source === 'ai' ? 'Immagine generata' : 'Immagine')).slice(0, 140),
        alt: (f.alt ?? '').slice(0, 400),
        source,
        storageKey: f.key,
        prompt: source === 'ai' ? (f.prompt ?? f.alt ?? null) : null,
        attribution: f.attribution ? (f.attribution as object) : undefined,
        originCourseId: f.courseId,
      });
    }
    if (data.length > 0) await this.prisma.imageAsset.createMany({ data, skipDuplicates: true });
  }

  /** Dimensione, formato e misure delle immagini registrate senza dati (in background). */
  private async fillMetadata(rows: Row[]): Promise<void> {
    for (const r of rows) {
      try {
        const buf = await this.storage.getObject(r.storageKey);
        const size = imageSize(buf);
        await this.prisma.imageAsset.update({
          where: { id: r.id },
          data: { sizeBytes: buf.byteLength, mimeType: sniffImageMime(buf) ?? r.mimeType, width: size?.width ?? null, height: size?.height ?? null },
        });
      } catch (err) {
        // File mancante: si segna 0 per non riprovare a ogni lettura.
        this.logger.warn(`Metadati immagine ${r.id} non letti: ${err instanceof Error ? err.message : 'errore'}`);
        await this.prisma.imageAsset.update({ where: { id: r.id }, data: { sizeBytes: 0 } }).catch(() => undefined);
      }
    }
  }

  private async courseTitles(tenantId: string, ids: Array<string | null>): Promise<Map<string, string>> {
    const wanted = [...new Set(ids.filter((x): x is string => Boolean(x)))];
    if (wanted.length === 0) return new Map();
    const rows = await this.prisma.course.findMany({ where: { tenantId, id: { in: wanted } }, select: { id: true, title: true } });
    return new Map(rows.map((r) => [r.id, r.title]));
  }

  private async toView(r: Row, usages: MediaUsage[], titles: Map<string, string>): Promise<ImageAssetView> {
    const sign = async (download?: string): Promise<string | null> => {
      try {
        return await this.storage.getSignedUrl(r.storageKey, { expiresInSec: URL_TTL_SEC, downloadFilename: download });
      } catch {
        return null;
      }
    };
    const ext = (r.mimeType && EXT[r.mimeType]) || r.storageKey.split('.').pop() || 'png';
    const safe = r.title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'immagine';
    const attr = r.attribution as ImageAssetView['attribution'];
    return {
      id: r.id,
      title: r.title,
      alt: r.alt,
      source: (r.source === 'ai' || r.source === 'stock' ? r.source : 'upload') as ImageAssetView['source'],
      url: await sign(),
      downloadUrl: await sign(`${safe}.${ext}`),
      mimeType: r.mimeType,
      sizeBytes: r.sizeBytes && r.sizeBytes > 0 ? r.sizeBytes : null,
      width: r.width,
      height: r.height,
      prompt: r.prompt,
      attribution: attr && typeof attr === 'object' && 'authorName' in attr ? attr : null,
      originCourseTitle: r.originCourseId ? (titles.get(r.originCourseId) ?? null) : null,
      usages,
      createdAt: r.createdAt.toISOString(),
    };
  }
}
