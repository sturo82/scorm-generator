import { Injectable } from '@nestjs/common';
import type { MediaUsage } from '@scorm/contracts';
import { PrismaService } from '../prisma/prisma.service.js';

/** Un'immagine trovata nei corsi, con i dati utili a registrarla in libreria. */
export interface FoundImage {
  key: string;
  courseId: string;
  alt?: string;
  prompt?: string;
  source?: string;
  attribution?: unknown;
  /** Copertina generata dall'AI (chiave fissa `cover.ext`). */
  aiCover?: boolean;
  place: string;
}

export interface MediaScan {
  /** chiave storage → dove è usata */
  byKey: Map<string, MediaUsage[]>;
  /** «youtube:ID» / «vimeo:ID» / «twitch:ID» → dove è usato */
  byExternal: Map<string, MediaUsage[]>;
  images: FoundImage[];
}

const isKey = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && !/^https?:\/\//.test(v);

/**
 * Dove sono usati i media del tenant: visita i blocchi di tutte le lezioni, le copertine di corsi
 * e moduli e la foto del docente. Serve a mostrare «Usata in…» e a impedire di cancellare un
 * media ancora in uso. Le chiavi sono quelle dello storage (i blocchi salvano la chiave).
 */
@Injectable()
export class MediaUsageService {
  constructor(private readonly prisma: PrismaService) {}

  async scan(tenantId: string): Promise<MediaScan> {
    const courses = await this.prisma.course.findMany({
      where: { tenantId },
      select: {
        id: true,
        title: true,
        coverImageKey: true,
        coverAttribution: true,
        instructorAvatarKey: true,
        modules: {
          select: {
            id: true,
            title: true,
            coverImageKey: true,
            coverAttribution: true,
            lessons: { select: { id: true, title: true, blocks: true } },
          },
        },
      },
    });
    const byKey = new Map<string, MediaUsage[]>();
    const byExternal = new Map<string, MediaUsage[]>();
    const images: FoundImage[] = [];
    const add = (map: Map<string, MediaUsage[]>, k: string, u: MediaUsage) => {
      const list = map.get(k) ?? [];
      // Una sola riga per luogo, anche se il media compare più volte nella stessa lezione.
      if (!list.some((x) => x.courseId === u.courseId && x.place === u.place)) list.push(u);
      map.set(k, list);
    };
    for (const c of courses) {
      if (isKey(c.coverImageKey)) {
        const u = { courseId: c.id, courseTitle: c.title, place: 'Copertina del corso' };
        add(byKey, c.coverImageKey, u);
        const attr = c.coverAttribution as unknown;
        images.push({ key: c.coverImageKey, courseId: c.id, place: u.place, aiCover: /\/cover\.[a-z0-9]+$/i.test(c.coverImageKey), attribution: attr ?? undefined, source: attr ? 'stock' : undefined, alt: `Copertina · ${c.title}` });
      }
      if (isKey(c.instructorAvatarKey)) {
        const u = { courseId: c.id, courseTitle: c.title, place: 'Foto del docente' };
        add(byKey, c.instructorAvatarKey, u);
        images.push({ key: c.instructorAvatarKey, courseId: c.id, place: u.place, source: 'upload', alt: `Docente · ${c.title}` });
      }
      for (const m of c.modules) {
        if (isKey(m.coverImageKey)) {
          const u = { courseId: c.id, courseTitle: c.title, place: `Copertina del modulo «${m.title}»` };
          add(byKey, m.coverImageKey, u);
          const attr = m.coverAttribution as unknown;
          images.push({ key: m.coverImageKey, courseId: c.id, place: u.place, aiCover: /\/cover\.[a-z0-9]+$/i.test(m.coverImageKey), attribution: attr ?? undefined, source: attr ? 'stock' : undefined, alt: `Modulo · ${m.title}` });
        }
        for (const l of m.lessons) {
          const u = { courseId: c.id, courseTitle: c.title, place: l.title, lessonId: l.id };
          const visit = (node: unknown): void => {
            if (Array.isArray(node)) return node.forEach(visit);
            if (!node || typeof node !== 'object') return;
            const o = node as Record<string, unknown>;
            if (o.kind === 'image' || o.kind === 'video' || o.kind === 'audio') {
              if (isKey(o.storageKey)) {
                add(byKey, o.storageKey, u);
                if (o.kind === 'image') {
                  images.push({
                    key: o.storageKey,
                    courseId: c.id,
                    place: l.title,
                    alt: typeof o.alt === 'string' ? o.alt : undefined,
                    prompt: typeof o.placeholderPrompt === 'string' ? o.placeholderPrompt : undefined,
                    source: typeof o.source === 'string' ? o.source : undefined,
                    attribution: o.attribution,
                  });
                }
              }
              const src = typeof o.source === 'string' ? o.source : '';
              if (o.kind === 'video' && src && src !== 'upload') {
                if (typeof o.externalId === 'string' && o.externalId) add(byExternal, `${src}:${o.externalId}`, u);
                if (typeof o.externalUrl === 'string' && o.externalUrl) add(byExternal, `url:${o.externalUrl.trim()}`, u);
              }
            }
            for (const v of Object.values(o)) visit(v);
          };
          visit(l.blocks);
        }
      }
    }
    return { byKey, byExternal, images };
  }
}
