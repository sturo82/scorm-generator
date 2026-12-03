import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  DocumentExtractor,
  EmbeddingsProvider,
  ObjectStorage,
  VectorItem,
  VectorStore,
  KnowledgeScope as DomainKnowledgeScope,
} from '@scorm/domain';
import { UnsupportedFormatError } from '@scorm/domain';
import { DocumentExtractorRegistry } from '@scorm/adapters/extractors';
import { PrismaService } from '../prisma/prisma.service.js';
import { UsageMeterService } from '../metering/usage-meter.service.js';
import type { AppConfig } from '../config/configuration.js';
import { estimateTokensFromText } from '../metering/token-estimate.js';
import {
  DOCUMENT_EXTRACTORS,
  EMBEDDINGS_PROVIDER,
  OBJECT_STORAGE,
  VECTOR_STORE,
} from '../providers/provider.constants.js';
import { chunkSections } from './chunking.js';
/** Documento che non si può elaborare e non servirà riprovare così com'è: l'utente deve cambiare il file. */
class PermanentIngestionError extends Error {}
/** Messaggio per l'utente da un errore di lettura del file; `permanent` = riprovare lo stesso file non serve. */
export function describeIngestError(err: unknown): { message: string; permanent: boolean } {
  if (err instanceof PermanentIngestionError) return { message: err.message, permanent: true };
  if (err instanceof UnsupportedFormatError) {
    return { message: 'Formato non supportato. Carica un PDF, Word, PowerPoint, Excel, testo o Markdown.', permanent: true };
  }
  const raw = err instanceof Error ? `${err.name} ${err.message}` : String(err);
  if (/password|encrypt|cifrat/i.test(raw)) {
    return { message: 'Il file è protetto da password. Salvane una copia senza protezione e caricala di nuovo.', permanent: true };
  }
  if (/Invalid PDF|bad XRef|corrupt|end of central directory|not a valid zip|zip file|Can't find end|unexpected end|malformed|invalid (file|document)/i.test(raw)) {
    return { message: 'Il file è danneggiato o non si riesce a leggere. Riesportalo dal programma originale e caricalo di nuovo.', permanent: true };
  }
  // Errori dei servizi (embedding, rete): il messaggio è già comprensibile e si può riprovare.
  const message = err instanceof Error ? err.message : 'Errore sconosciuto';
  return { message: `${message.slice(0, 300)} Puoi riprovare con «Riprocessa».`, permanent: false };
}

/**
 * Orchestratore dell'ingestion di un documento (Requisito 3.3 / 3.4):
 * scarica il file dallo storage → estrae testo e sezioni → chunking → embeddings
 * → upsert nel vector store con metadati di tenant/scope/documento. Aggiorna lo
 * stato del KnowledgeDoc (PROCESSING → READY | FAILED) in modo osservabile.
 */
@Injectable()
export class IngestionService {
  private readonly logger = new Logger(IngestionService.name);
  private readonly registry: DocumentExtractorRegistry;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(DOCUMENT_EXTRACTORS) extractors: DocumentExtractor[],
    @Inject(EMBEDDINGS_PROVIDER) private readonly embeddings: EmbeddingsProvider,
    @Inject(VECTOR_STORE) private readonly vectors: VectorStore,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    private readonly meter: UsageMeterService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {
    this.registry = new DocumentExtractorRegistry(extractors);
  }

  /** Esegue l'ingestion di un documento già caricato (record KnowledgeDoc). */
  async ingest(tenantId: string, documentId: string): Promise<void> {
    const doc = await this.prisma.knowledgeDoc.findFirst({
      where: { id: documentId, tenantId },
    });
    if (!doc) throw new Error(`KnowledgeDoc non trovato: ${documentId}`);

    await this.prisma.knowledgeDoc.update({
      where: { id: doc.id },
      data: { status: 'PROCESSING', error: null },
    });

    try {
      if (!this.registry.supports(doc.mimeType)) {
        throw new UnsupportedFormatError(doc.mimeType);
      }

      // 1. Scarica il file sorgente.
      this.logger.log(`[ingest ${doc.id}] step=storage.getObject key=${doc.storageKey}`);
      const content = await this.storage.getObject(doc.storageKey);

      // 2. Estrai testo e sezioni.
      this.logger.log(`[ingest ${doc.id}] step=extract bytes=${content.byteLength}`);
      const extracted = await this.registry.extract({
        filename: doc.filename,
        mimeType: doc.mimeType,
        content,
      });

      // 3. Chunking semantico con overlap.
      const chunks = chunkSections(extracted.sections);
      this.logger.log(`[ingest ${doc.id}] step=chunk count=${chunks.length}`);
      if (chunks.length === 0) {
        // Un PDF di sole immagini (scansione) non ha testo: sarebbe «pronto» ma inutilizzabile.
        throw new PermanentIngestionError(
          'Nel documento non c’è testo leggibile. Se è una scansione (immagini), caricane una versione con testo selezionabile.',
        );
      }

      // 4. Embeddings (batch).
      this.logger.log(`[ingest ${doc.id}] step=embeddings n=${chunks.length}`);
      const chunkTexts = chunks.map((c) => c.text);
      const vectors = await this.embeddings.embed(chunkTexts);
      this.logger.log(`[ingest ${doc.id}] step=embeddings OK`);

      // Metering del consumo embeddings (Titan). Attribuzione: al CORSO se il
      // documento è course-scoped, altrimenti solo al tenant (knowledge globale
      // condivisa da più corsi: non attribuibile a uno singolo). Best-effort.
      void this.meter.record({
        tenantId,
        courseId: doc.courseId ?? null,
        provider: 'BEDROCK_EMBEDDINGS',
        model: this.config.get('bedrock', { infer: true }).embeddingsModelId,
        unit: 'INPUT_TOKENS',
        quantity: estimateTokensFromText(chunkTexts),
        source: 'knowledge_ingest',
      });

      // 5. Rimpiazza eventuali embeddings pregressi e inserisce i nuovi.
      await this.vectors.deleteByDocument({ tenantId }, doc.id);
      const scope = doc.scope.toLowerCase() as DomainKnowledgeScope;
      const items: VectorItem[] = chunks.map((chunk, i) => ({
        id: randomUUID(),
        vector: vectors[i] ?? [],
        text: chunk.text,
        documentId: doc.id,
        documentName: doc.filename,
        scope,
        courseId: doc.courseId ?? undefined,
        section: chunk.section,
      }));
      await this.vectors.upsert({ tenantId }, items);

      await this.markReady(doc.id, items.length);
      this.logger.log(`Ingestion completata per ${doc.id}: ${items.length} chunk`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Errore sconosciuto';
      const name = err instanceof Error ? err.name : 'Unknown';
      const cause =
        err && typeof err === 'object' && 'cause' in err
          ? String((err as { cause?: unknown }).cause)
          : '';
      const described = describeIngestError(err);
      await this.prisma.knowledgeDoc.update({
        where: { id: doc.id },
        data: { status: 'FAILED', error: described.message },
      });
      this.logger.error(
        `Ingestion fallita per ${doc.id}: name=${name} message=${message} cause=${cause}`,
      );
      // Errore permanente: la coda non deve riprovare lo stesso file all'infinito.
      if (described.permanent) return;
      throw err;
    }
  }

  private async markReady(docId: string, _chunkCount: number): Promise<void> {
    await this.prisma.knowledgeDoc.update({
      where: { id: docId },
      data: { status: 'READY', error: null },
    });
  }
}
