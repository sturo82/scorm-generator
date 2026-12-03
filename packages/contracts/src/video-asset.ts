import { z } from 'zod';
import { MediaSource } from './primitives.js';
import { TranscriptCue } from './blocks.js';

/**
 * Repository video per-tenant: DTO condivisi tra API e web. Un VideoAsset è un
 * video caricato (storage) o un riferimento a video esterno (YouTube/Vimeo/
 * Twitch), riutilizzabile nei block video_checkpoint delle lezioni.
 */

export const VideoTranscriptStatus = z.enum(['none', 'processing', 'ready', 'failed']);
export type VideoTranscriptStatus = z.infer<typeof VideoTranscriptStatus>;

/** Creazione/registrazione di un video esterno nella libreria. */
export const CreateExternalVideo = z.object({
  title: z.string().trim().min(1).max(140),
  description: z.string().trim().max(2000).default(''),
  /** Sorgente esterna (upload si fa via endpoint multipart dedicato). */
  source: z.enum(['youtube', 'vimeo', 'twitch']),
  /** URL del video sulla piattaforma esterna. */
  externalUrl: z.string().url(),
  /** Canale/raccolta di appartenenza (facoltativo), per raggruppare. */
  channel: z.string().trim().max(140).optional(),
});
export type CreateExternalVideo = z.infer<typeof CreateExternalVideo>;

/** Aggiornamento dei metadati di un video in libreria. */
export const UpdateVideoAsset = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  description: z.string().trim().max(2000).optional(),
  channel: z.string().trim().max(140).nullable().optional(),
});
export type UpdateVideoAsset = z.infer<typeof UpdateVideoAsset>;

/** Payload per salvare/correggere a mano la trascrizione di un block video. */
export const SetVideoTranscript = z.object({
  transcript: z.array(TranscriptCue).default([]),
});
export type SetVideoTranscript = z.infer<typeof SetVideoTranscript>;

/** Vista di un VideoAsset per il client (URL firmati risolti a lettura). */
export const VideoAssetView = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  source: MediaSource,
  /** URL firmato del file (video caricati) o URL esterno (embed). */
  url: z.string().nullable(),
  /** URL firmato che forza il download del file (solo video caricati o creati in piattaforma). */
  downloadUrl: z.string().nullable().default(null),
  externalUrl: z.string().nullable(),
  externalId: z.string().nullable(),
  channel: z.string().nullable(),
  /** URL firmato della thumbnail, se presente. */
  thumbnailUrl: z.string().nullable(),
  durationSec: z.number().int().nullable(),
  transcript: z.array(TranscriptCue).default([]),
  transcriptStatus: VideoTranscriptStatus.default('none'),
  /** Import "video da slide" da cui è nato il video (modificabile da lì), se creato da slide. */
  slideImportId: z.string().nullable().default(null),
  /**
   * Costo di generazione dei video creati da slide. Con i crediti attivi solo in crediti addebitati
   * (`totalCredits`); altrimenti consuntivo misurato in USD (`totalUsd`, uso interno).
   */
  generationCost: z
    .object({
      totalUsd: z.number().optional(),
      totalCredits: z.number().optional(),
      breakdown: z.array(z.object({ label: z.string(), usd: z.number().optional(), credits: z.number().optional() })),
      /** Video nati dallo stesso import (con più sezioni il costo è dell'intero import). */
      sharedBy: z.number().int().positive(),
    })
    .nullable()
    .default(null),
  /** Dimensione del file in byte (video caricati). */
  sizeBytes: z.number().int().nullable().default(null),
  mimeType: z.string().nullable().default(null),
  /** Dove è usato: corsi e lezioni che lo contengono. Un video usato non si può eliminare. */
  usages: z.array(z.lazy(() => MediaUsage)).default([]),
  createdAt: z.string(),
});
export type VideoAssetView = z.infer<typeof VideoAssetView>;

/** Un punto in cui un media della libreria è usato. */
export const MediaUsage = z.object({
  courseId: z.string(),
  courseTitle: z.string(),
  /** Dove nel corso: titolo della lezione, «Copertina del corso», «Copertina del modulo …», «Foto del docente». */
  place: z.string(),
  lessonId: z.string().optional(),
});
export type MediaUsage = z.infer<typeof MediaUsage>;

/** Origine di un'immagine della libreria. */
export const ImageAssetSource = z.enum(['upload', 'ai', 'stock']);
export type ImageAssetSource = z.infer<typeof ImageAssetSource>;

/** Vista di un'immagine della libreria per il client (URL firmato risolto a lettura). */
export const ImageAssetView = z.object({
  id: z.string(),
  title: z.string(),
  /** Descrizione per chi non vede l'immagine (riusata quando la si inserisce in un blocco). */
  alt: z.string(),
  source: ImageAssetSource,
  url: z.string().nullable(),
  downloadUrl: z.string().nullable(),
  mimeType: z.string().nullable(),
  sizeBytes: z.number().int().nullable(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  /** Testo usato per generarla (immagini AI). */
  prompt: z.string().nullable(),
  /** Credito obbligatorio per le foto stock. */
  attribution: z
    .object({ provider: z.string(), authorName: z.string(), authorUrl: z.string().optional(), sourceUrl: z.string().optional() })
    .nullable(),
  /** Corso in cui è nata (se creata dentro un corso). */
  originCourseTitle: z.string().nullable(),
  usages: z.array(MediaUsage),
  createdAt: z.string(),
});
export type ImageAssetView = z.infer<typeof ImageAssetView>;

export const UpdateImageAsset = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  alt: z.string().max(400).optional(),
});
export type UpdateImageAsset = z.infer<typeof UpdateImageAsset>;

/** Dove inserire un'immagine della libreria. */
export const AttachImageAsset = z.discriminatedUnion('target', [
  z.object({ target: z.literal('block'), courseId: z.string(), lessonId: z.string(), blockId: z.string(), mediaIndex: z.number().int().nonnegative().optional() }),
  z.object({ target: z.literal('course-cover'), courseId: z.string() }),
  z.object({ target: z.literal('module-cover'), courseId: z.string(), moduleId: z.string() }),
]);
export type AttachImageAsset = z.infer<typeof AttachImageAsset>;
