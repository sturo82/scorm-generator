import { BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import type { LLMProvider, ObjectStorage } from '@scorm/domain';
import {
  SOCIAL_CHANNELS,
  SocialChannel,
  SocialCopy,
  SocialMaster,
  SocialStyle,
  SocialVoice,
  SavedSocialIdea,
  SOCIAL_CLASSIC_MAX_SCENES,
  formatsForChannels,
  jsonSchemaOf,
  type CreateSocialPost,
  type CreateSocialSeries,
  type SocialDelivery,
  type SocialFormat,
  type SocialPostView,
  type SocialSeriesView,
  type SocialVideoState,
  type UpdateSocialPost,
  type UpdateSocialSeries,
} from '@scorm/contracts';
import type { AuthContext } from '../auth/auth-context.js';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../config/configuration.js';
import { BillingService } from '../billing/billing.service.js';
import { generateJson } from '../common/llm-json.js';
import { formatContext } from '../generation/prompts.js';
import { RetrievalService } from '../knowledge/retrieval.service.js';
import { UsageMeterService } from '../metering/usage-meter.service.js';
import { AuditService } from '../observability/audit.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { LLM_PROVIDER, OBJECT_STORAGE } from '../providers/provider.constants.js';
import { copiesPrompt, ideasPrompt, jinglePrompt, masterPrompt, type SeriesBrief } from './social-prompts.js';
import { JingleOut, buildJingleMaster } from './social-jingle.js';

const URL_TTL_SEC = 6 * 3600;
const MAX_CONTEXT_CHARS = 14_000;

type SeriesRow = Prisma.SocialSeriesGetPayload<Record<string, never>>;
export type PostRow = Prisma.SocialPostGetPayload<Record<string, never>>;

const IdeasOut = z.object({ ideas: z.array(z.object({ title: z.string().trim().min(1), angle: z.string().trim() })) });
const MasterOut = z.object({
  hook: z.string(),
  scenes: z.array(
    z.object({
      text: z.string(),
      visual: z.string().default(''),
      onScreen: z.string().default(''),
      emphasis: z.array(z.string()).default([]),
      media: z.enum(['stock', 'illustration']).catch('illustration').default('illustration'),
      stockQuery: z.string().default(''),
    }),
  ),
  cta: z.string().default(''),
});
const CopiesOut = z.object({ copies: z.record(z.string(), z.object({ title: z.string().default(''), text: z.string().default(''), hashtags: z.array(z.string()).default([]), firstComment: z.string().default('') })) });
const IDEAS_SCHEMA = jsonSchemaOf(IdeasOut, 'Ideas');
const JINGLE_SCHEMA = jsonSchemaOf(JingleOut, 'Jingle');
const MASTER_SCHEMA = jsonSchemaOf(MasterOut, 'Master');
const COPIES_SCHEMA = jsonSchemaOf(CopiesOut, 'Copies');

const userMessage = (err: unknown): string => (err instanceof Error ? err.message : String(err)).replace(/\s+/g, ' ').slice(0, 280) || 'Errore sconosciuto';

/** Impronta del master: video e voce nati da un master diverso vanno rifatti. */
export function masterHash(master: unknown): string {
  return createHash('sha1').update(JSON.stringify(master ?? null)).digest('hex').slice(0, 16);
}

/**
 * Impronta dei video: copione e brand scelto (brand, logo, scheda iniziale). Senza brand coincide con quella del
 * copione, così i video già fatti non risultano da rifare.
 */
export function videoHash(
  master: unknown,
  series: { brandId: string | null; brandLogo: boolean; brandIntro: boolean; madeWith?: boolean },
  post?: { style?: string; premium?: boolean },
): string {
  const base = masterHash(master);
  // Tormentone: contano anche immagini Premium e firma K.Coach (i classici restano come prima: nessun video da rifare).
  if (post?.style === 'jingle') {
    const sig = createHash('sha1').update(`j|${series.brandId ?? ''}|${series.brandLogo ? 1 : 0}|${post.premium ? 1 : 0}|${series.madeWith === false ? 0 : 1}`).digest('hex').slice(0, 6);
    return `${base}-${sig}`;
  }
  if (!series.brandId) return base;
  const sig = createHash('sha1').update(`${series.brandId}|${series.brandLogo ? 1 : 0}|${series.brandIntro ? 1 : 0}`).digest('hex').slice(0, 6);
  return `${base}-${sig}`;
}

/** Riga di firma in fondo ai testi dei post dei tormentoni. */
export const MADE_WITH_LINE = 'Creato con K.Coach';
/** Chiave dell'immagine di una battuta: cambia se cambia ciò che deve mostrare. */
export function mediaKey(s: { media?: string; stockQuery?: string; visual?: string; text: string }): string {
  return createHash('sha1').update(s.media === 'stock' && s.stockQuery ? `stock:${s.stockQuery}` : s.visual || s.text).digest('hex').slice(0, 12);
}

export const channelsOf = (s: Pick<SeriesRow, 'channels'>): SocialChannel[] => z.array(SocialChannel).catch([]).parse(s.channels);

/**
 * Filoni e uscite social: dati, idee, master a scene e testi per canale. Voce, video, copertine e
 * kit sono in SocialMediaService; l'invio all'integrazione in SocialWebhookService.
 * Approvare è sempre un'azione di una persona; modificare un'uscita approvata la riporta in bozza.
 */
@Injectable()
export class SocialService {
  private readonly logger = new Logger(SocialService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(LLM_PROVIDER) private readonly llm: LLMProvider,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    private readonly retrieval: RetrievalService,
    private readonly billing: BillingService,
    private readonly meter: UsageMeterService,
    private readonly audit: AuditService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  // --- Filoni ---------------------------------------------------------------

  async listSeries(tenantId: string): Promise<SocialSeriesView[]> {
    const rows = await this.prisma.socialSeries.findMany({ where: { tenantId }, orderBy: { updatedAt: 'desc' } });
    return Promise.all(rows.map((r) => this.seriesView(r)));
  }

  async getSeries(tenantId: string, id: string): Promise<SocialSeriesView> {
    return this.seriesView(await this.requireSeries(tenantId, id));
  }

  async createSeries(tenantId: string, input: CreateSocialSeries): Promise<SocialSeriesView> {
    await this.assertSources(tenantId, input.sourceCourseId ?? null, input.knowledgeDocIds);
    await this.assertBrand(tenantId, input.brandId);
    const row = await this.prisma.socialSeries.create({
      data: {
        tenantId,
        title: input.title,
        objective: input.objective,
        audience: input.audience,
        tone: input.tone,
        language: input.language,
        channels: [...new Set(input.channels)],
        sourceCourseId: input.sourceCourseId ?? null,
        knowledgeDocIds: input.knowledgeDocIds,
        brandId: input.brandId ?? null,
        brandLogo: input.brandLogo,
        brandIntro: input.brandIntro,
        madeWith: input.madeWith,
        voice: input.voice ? (input.voice as object) : Prisma.DbNull,
      },
    });
    return this.seriesView(row);
  }

  async updateSeries(tenantId: string, id: string, input: UpdateSocialSeries): Promise<SocialSeriesView> {
    const cur = await this.requireSeries(tenantId, id);
    if (input.brandId !== undefined && input.brandId !== cur.brandId) await this.assertBrand(tenantId, input.brandId);
    if (input.sourceCourseId !== undefined || input.knowledgeDocIds !== undefined) {
      await this.assertSources(tenantId, input.sourceCourseId ?? cur.sourceCourseId, input.knowledgeDocIds ?? z.array(z.string()).catch([]).parse(cur.knowledgeDocIds));
    }
    const row = await this.prisma.socialSeries.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.objective !== undefined ? { objective: input.objective } : {}),
        ...(input.audience !== undefined ? { audience: input.audience } : {}),
        ...(input.tone !== undefined ? { tone: input.tone } : {}),
        ...(input.language !== undefined ? { language: input.language } : {}),
        ...(input.channels !== undefined ? { channels: [...new Set(input.channels)] } : {}),
        ...(input.sourceCourseId !== undefined ? { sourceCourseId: input.sourceCourseId } : {}),
        ...(input.knowledgeDocIds !== undefined ? { knowledgeDocIds: input.knowledgeDocIds } : {}),
        ...(input.brandId !== undefined ? { brandId: input.brandId } : {}),
        ...(input.brandLogo !== undefined ? { brandLogo: input.brandLogo } : {}),
        ...(input.brandIntro !== undefined ? { brandIntro: input.brandIntro } : {}),
        ...(input.madeWith !== undefined ? { madeWith: input.madeWith } : {}),
        ...(input.voice !== undefined ? { voice: input.voice ? (input.voice as object) : Prisma.DbNull } : {}),
      },
    });
    return this.seriesView(row);
  }

  async deleteSeries(tenantId: string, id: string): Promise<void> {
    await this.requireSeries(tenantId, id);
    const posts = await this.prisma.socialPost.findMany({ where: { tenantId, seriesId: id } });
    if (posts.some((p) => p.work !== 'idle')) throw new ConflictException('Un’uscita del filone ha un lavoro in corso: aspetta che finisca.');
    await this.prisma.socialSeries.delete({ where: { id } });
    for (const p of posts) await this.removeFiles(p);
  }

  // --- Uscite ---------------------------------------------------------------

  async listPosts(tenantId: string, seriesId: string): Promise<SocialPostView[]> {
    const series = await this.requireSeries(tenantId, seriesId);
    const rows = await this.prisma.socialPost.findMany({ where: { tenantId, seriesId }, orderBy: { createdAt: 'desc' } });
    return Promise.all(rows.map((r) => this.postView(r, series)));
  }

  async getPost(tenantId: string, id: string): Promise<SocialPostView> {
    const post = await this.requirePost(tenantId, id);
    return this.postView(post, await this.requireSeries(tenantId, post.seriesId));
  }

  async createPost(tenantId: string, seriesId: string, input: CreateSocialPost): Promise<SocialPostView> {
    const series = await this.requireSeries(tenantId, seriesId);
    const row = await this.prisma.socialPost.create({ data: { tenantId, seriesId, title: input.title, angle: input.angle, style: input.style } });
    if (input.ideaId) {
      const ideas = savedIdeas(series.ideas).map((i) => (i.id === input.ideaId ? { ...i, usedPostId: row.id } : i));
      await this.prisma.socialSeries.update({ where: { id: seriesId }, data: { ideas: ideas as object } }).catch(() => undefined);
    }
    await this.touchSeries(series.id);
    return this.postView(row, series);
  }

  /** Modifica titolo, taglio, master o testi. Un'uscita approvata torna in bozza: va riapprovata. */
  async updatePost(ctx: AuthContext, id: string, input: UpdateSocialPost): Promise<SocialPostView> {
    const tenantId = ctx.tenant.tenantId;
    const post = await this.requirePost(tenantId, id);
    this.assertIdle(post);
    const series = await this.requireSeries(tenantId, post.seriesId);
    const contentChanged = input.master !== undefined || input.copies !== undefined || (input.style !== undefined && input.style !== post.style);
    const copies = input.copies ? { ...(post.copies as object), ...input.copies } : undefined;
    const style = input.style ?? post.style;
    if (input.master) this.assertMasterFits(input.master, style);
    const row = await this.prisma.socialPost.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.angle !== undefined ? { angle: input.angle } : {}),
        ...(input.style !== undefined ? { style: input.style } : {}),
        ...(input.premium !== undefined ? { premium: input.premium } : {}),
        ...(input.master !== undefined ? { master: input.master as object } : {}),
        ...(copies ? { copies: copies as object } : {}),
        ...(contentChanged && post.status === 'APPROVED' ? { status: 'DRAFT', approvedAt: null, approvedBy: null } : {}),
      },
    });
    if (contentChanged && post.status === 'APPROVED') {
      await this.audit.record(ctx, { action: 'SOCIAL_POST_REOPENED', resourceType: 'social_post', resourceId: id, metadata: { reason: 'modificata dopo l’approvazione' } });
    }
    return this.postView(row, series);
  }

  async deletePost(tenantId: string, id: string): Promise<void> {
    const post = await this.requirePost(tenantId, id);
    this.assertIdle(post);
    await this.prisma.socialPost.delete({ where: { id } });
    await this.removeFiles(post);
  }

  /** Approvazione umana: servono il master e i testi di tutti i canali del filone. */
  async approve(ctx: AuthContext, id: string): Promise<SocialPostView> {
    const tenantId = ctx.tenant.tenantId;
    const post = await this.requirePost(tenantId, id);
    this.assertIdle(post);
    const series = await this.requireSeries(tenantId, post.seriesId);
    if (!post.master) throw new BadRequestException('Scrivi prima il copione (master) dell’uscita.');
    const copies = this.copiesOf(post);
    const missing = channelsOf(series).filter((c) => !copies[c]?.text.trim());
    if (missing.length) throw new BadRequestException(`Mancano i testi per: ${missing.map((c) => SOCIAL_CHANNELS[c].label).join(', ')}.`);
    const row = await this.prisma.socialPost.update({ where: { id }, data: { status: 'APPROVED', approvedAt: new Date(), approvedBy: ctx.userId } });
    await this.audit.record(ctx, { action: 'SOCIAL_POST_APPROVED', resourceType: 'social_post', resourceId: id, metadata: { title: post.title, seriesId: series.id } });
    return this.postView(row, series);
  }

  async reopen(ctx: AuthContext, id: string): Promise<SocialPostView> {
    const post = await this.requirePost(ctx.tenant.tenantId, id);
    const row = await this.prisma.socialPost.update({ where: { id }, data: { status: 'DRAFT', approvedAt: null, approvedBy: null } });
    await this.audit.record(ctx, { action: 'SOCIAL_POST_REOPENED', resourceType: 'social_post', resourceId: id });
    return this.postView(row, await this.requireSeries(ctx.tenant.tenantId, post.seriesId));
  }

  /** Segna a mano che il post è uscito su un canale (con il link), per tenere traccia. */
  async markPublished(ctx: AuthContext, id: string, channel: SocialChannel, url: string | null): Promise<SocialPostView> {
    const post = await this.requirePost(ctx.tenant.tenantId, id);
    if (post.status !== 'APPROVED') throw new BadRequestException('Approva prima l’uscita.');
    if (url && !/^https:\/\//i.test(url)) throw new BadRequestException('Il link deve iniziare con https://');
    const deliveries = { ...(post.deliveries as Record<string, SocialDelivery>), [channel]: { status: 'published', at: new Date().toISOString(), url, error: null } };
    const row = await this.prisma.socialPost.update({ where: { id }, data: { deliveries: deliveries as object } });
    await this.audit.record(ctx, { action: 'SOCIAL_POST_PUBLISHED', resourceType: 'social_post', resourceId: id, metadata: { channel, url, manual: true } });
    return this.postView(row, await this.requireSeries(ctx.tenant.tenantId, post.seriesId));
  }

  // --- Generazione testi ----------------------------------------------------

  /**
   * Propone nuove idee e le SALVA nel filone (in cima alle precedenti): sono state pagate, restano finché l'utente
   * non le cancella. Ritorna l'elenco completo.
   */
  async ideas(tenantId: string, seriesId: string, focus?: string): Promise<SavedSocialIdea[]> {
    const series = await this.requireSeries(tenantId, seriesId);
    const saved = savedIdeas(series.ideas);
    const existing = [
      ...(await this.prisma.socialPost.findMany({ where: { tenantId, seriesId }, select: { title: true }, orderBy: { createdAt: 'desc' }, take: 40 })).map((p) => p.title),
      ...saved.map((i) => i.title),
    ].slice(0, 60);
    const fresh = await this.billing.run(tenantId, `kscorm:social-ideas:${seriesId}:${randomUUID()}`, [{ feature: 'text_standard', units: 1 }], async () => {
      const context = await this.contextOf(tenantId, series, [focus ?? '', series.objective, series.title].filter(Boolean).join('. '));
      const { system, user } = ideasPrompt(this.briefOf(series), { count: 6, existing, context, focus });
      const raw = await this.callLlm(tenantId, 'social_ideas', system, user, IDEAS_SCHEMA, 2000, 0.8);
      const ideas = IdeasOut.parse(JSON.parse(raw)).ideas.slice(0, 6).map((i) => ({ title: i.title.slice(0, 140), angle: i.angle.slice(0, 1000) }));
      if (ideas.length === 0) throw new BadRequestException('Nessuna idea proposta: riprova.');
      return { result: ideas };
    });
    const now = new Date().toISOString();
    const all = [...fresh.map((i) => ({ ...i, id: randomUUID(), createdAt: now, usedPostId: null })), ...saved].slice(0, 200);
    await this.prisma.socialSeries.update({ where: { id: seriesId }, data: { ideas: all as object } });
    return all;
  }

  /** Idee salvate del filone, dalle più recenti. */
  async listIdeas(tenantId: string, seriesId: string): Promise<SavedSocialIdea[]> {
    return savedIdeas((await this.requireSeries(tenantId, seriesId)).ideas);
  }

  /** Cancella un'idea salvata (solo su richiesta dell'utente). */
  async deleteIdea(tenantId: string, seriesId: string, ideaId: string): Promise<SavedSocialIdea[]> {
    const series = await this.requireSeries(tenantId, seriesId);
    const all = savedIdeas(series.ideas).filter((i) => i.id !== ideaId);
    await this.prisma.socialSeries.update({ where: { id: seriesId }, data: { ideas: all as object } });
    return all;
  }

  /** Scrive (o riscrive) il master a scene dell'uscita. */
  async generateMaster(ctx: AuthContext, id: string): Promise<SocialPostView> {
    const tenantId = ctx.tenant.tenantId;
    const post = await this.requirePost(tenantId, id);
    const series = await this.requireSeries(tenantId, post.seriesId);
    return this.withWork(post, 'writing', async () => {
      const master = await this.billing.run(tenantId, `kscorm:social-master:${id}:${randomUUID()}`, [{ feature: 'text_standard', units: 1 }], async () => {
        const context = await this.contextOf(tenantId, series, `${post.title}. ${post.angle}`);
        if (post.style === 'jingle') {
          // L'urlo resta quello già scelto (se l'utente l'ha cambiato), altrimenti il nome del brand o del filone.
          const prev = post.master ? SocialMaster.safeParse(post.master) : null;
          const shout = (prev?.success ? prev.data.shout : undefined) ?? (await this.defaultShout(tenantId, series));
          const { system, user } = jinglePrompt(this.briefOf(series), post, context, { shout: shout.text });
          const raw = await this.callLlm(tenantId, 'social_jingle', system, user, JINGLE_SCHEMA, 2000, 0.8);
          const built = buildJingleMaster(JingleOut.parse(JSON.parse(raw)), shout);
          if (prev?.success && prev.data.ctaUrl) built.ctaUrl = prev.data.ctaUrl;
          if (prev?.success && prev.data.shout?.spoken) built.shout = { ...built.shout!, spoken: prev.data.shout.spoken };
          const parsed = SocialMaster.safeParse(built);
          if (!parsed.success) throw new BadRequestException('Il tormentone proposto non è valido: riprova.');
          return { result: parsed.data };
        }
        const { system, user } = masterPrompt(this.briefOf(series), post, context, { stockVideo: this.stockVideoEnabled() });
        const raw = await this.callLlm(tenantId, 'social_master', system, user, MASTER_SCHEMA, 2500, 0.7);
        const out = MasterOut.parse(JSON.parse(raw));
        const parsed = SocialMaster.safeParse({
          hook: out.hook.trim().slice(0, 200),
          cta: out.cta.trim().slice(0, 200),
          scenes: out.scenes.slice(0, 8).map((s, i) => {
            const text = s.text.trim().slice(0, 600);
            // Solo parole che compaiono davvero nel parlato: le altre non si potrebbero colorare.
            const said = new Set(text.toLowerCase().split(/[^\p{L}\p{N}]+/u));
            return {
              id: `s${i + 1}`,
              text,
              visual: s.visual.trim().slice(0, 400),
              onScreen: s.onScreen.trim().slice(0, 60),
              emphasis: s.emphasis.map((e) => e.trim()).filter((e) => e && e.toLowerCase().split(/\s+/).every((w) => said.has(w.replace(/[^\p{L}\p{N}]+/gu, '')))).slice(0, 4),
              media: this.stockVideoEnabled() ? s.media : ('illustration' as const),
              stockQuery: this.stockVideoEnabled() && s.media === 'stock' ? s.stockQuery.trim().slice(0, 80) : '',
            };
          }),
        });
        if (!parsed.success) throw new BadRequestException('Il copione proposto non è valido: riprova.');
        return { result: parsed.data };
      });
      return this.prisma.socialPost.update({
        where: { id },
        data: { master: master as object, ...(post.status === 'APPROVED' ? { status: 'DRAFT', approvedAt: null, approvedBy: null } : {}) },
      });
    }).then((row) => this.postView(row, series));
  }

  /** Scrive i testi per i canali indicati (o tutti quelli del filone). */
  async generateCopies(ctx: AuthContext, id: string, only?: SocialChannel[]): Promise<SocialPostView> {
    const tenantId = ctx.tenant.tenantId;
    const post = await this.requirePost(tenantId, id);
    const series = await this.requireSeries(tenantId, post.seriesId);
    const master = post.master ? SocialMaster.parse(post.master) : null;
    if (!master) throw new BadRequestException('Scrivi prima il copione (master) dell’uscita.');
    const channels = (only?.length ? only : channelsOf(series)).filter((c) => channelsOf(series).includes(c));
    if (channels.length === 0) throw new BadRequestException('Nessun canale attivo nel filone.');
    return this.withWork(post, 'writing', async () => {
      const fresh = await this.billing.run(tenantId, `kscorm:social-copies:${id}:${randomUUID()}`, [{ feature: 'text_standard', units: 1 }], async () => {
        const { system, user } = copiesPrompt(this.briefOf(series), post, master, channels);
        const raw = await this.callLlm(tenantId, 'social_copies', system, user, COPIES_SCHEMA, 4000, 0.7);
        const out = CopiesOut.parse(JSON.parse(raw)).copies;
        const result: Partial<Record<SocialChannel, SocialCopy>> = {};
        for (const c of channels) {
          const x = out[c];
          if (!x) continue;
          const r = SOCIAL_CHANNELS[c];
          result[c] = SocialCopy.parse({
            title: r.titleMax ? x.title.trim().slice(0, r.titleMax) : '',
            text: x.text.trim().slice(0, 5000),
            hashtags: x.hashtags.map((h) => h.replace(/^#+/, '').replace(/\s+/g, '').trim()).filter(Boolean).slice(0, r.hashtags.max),
            firstComment: r.firstComment ? x.firstComment.trim().slice(0, 1250) : '',
          });
        }
        if (Object.keys(result).length === 0) throw new BadRequestException('Nessun testo proposto: riprova.');
        // Firma dei tormentoni: una riga in fondo al testo, solo se ci sta nel limite della piattaforma.
        if (post.style === 'jingle' && series.madeWith) {
          for (const c of Object.keys(result) as SocialChannel[]) {
            const copy = result[c]!;
            const tags = copy.hashtags.map((h) => `#${h}`).join(' ');
            const text = copy.text.includes(MADE_WITH_LINE) ? copy.text : `${copy.text}\n\n${MADE_WITH_LINE}`;
            if ([text, tags].filter(Boolean).join('\n\n').length <= SOCIAL_CHANNELS[c].textMax) result[c] = { ...copy, text };
          }
        }
        return { result };
      });
      return this.prisma.socialPost.update({
        where: { id },
        data: {
          copies: { ...(post.copies as object), ...fresh } as object,
          ...(post.status === 'APPROVED' ? { status: 'DRAFT', approvedAt: null, approvedBy: null } : {}),
        },
      });
    }).then((row) => this.postView(row, series));
  }

  /** Urlo di default di un tormentone: il nome del brand del filone, o il titolo del filone. */
  async defaultShout(tenantId: string, series: SeriesRow): Promise<{ text: string; spoken: string }> {
    const brand = series.brandId ? await this.prisma.brand.findFirst({ where: { id: series.brandId, tenantId }, select: { name: true } }) : null;
    const name = (brand?.name || series.title).trim().slice(0, 38);
    return { text: /[!?]$/.test(name) ? name : `${name}!`, spoken: '' };
  }

  /** Un copione classico ha al massimo 8 scene; un tormentone deve avere l'urlo e almeno una battuta urlo. */
  assertMasterFits(master: SocialMaster, style: string): void {
    if (style === 'jingle') {
      if (!master.shout) throw new BadRequestException('Manca il testo dell’urlo del tormentone.');
      if (!master.scenes.some((s) => s.shout)) throw new BadRequestException('Il tormentone deve avere almeno un urlo.');
      if (!master.scenes.some((s) => !s.shout)) throw new BadRequestException('Il tormentone deve avere almeno una battuta.');
    } else if (master.scenes.length > SOCIAL_CLASSIC_MAX_SCENES) {
      throw new BadRequestException(`Il copione classico ha al massimo ${SOCIAL_CLASSIC_MAX_SCENES} scene.`);
    }
  }

  /** Spezzoni video reali disponibili (serve la chiave Pexels): altrimenti tutte le battute usano illustrazioni. */
  stockVideoEnabled(): boolean {
    return Boolean(this.config.get('stock', { infer: true }).pexelsApiKey);
  }

  // --- Interni condivisi ----------------------------------------------------

  async requireSeries(tenantId: string, id: string): Promise<SeriesRow> {
    const row = await this.prisma.socialSeries.findFirst({ where: { id, tenantId } });
    if (!row) throw new NotFoundException('Filone non trovato');
    return row;
  }

  async requirePost(tenantId: string, id: string): Promise<PostRow> {
    const row = await this.prisma.socialPost.findFirst({ where: { id, tenantId } });
    if (!row) throw new NotFoundException('Uscita non trovata');
    return row;
  }

  /** Un lavoro alla volta per uscita; un lavoro rimasto appeso (processo riavviato) scade. */
  assertIdle(post: PostRow): void {
    if (post.work !== 'idle' && post.leaseUntil && post.leaseUntil.getTime() > Date.now()) {
      throw new ConflictException('C’è già un lavoro in corso su questa uscita: aspetta che finisca.');
    }
  }

  /** Esegue un lavoro breve (sincrono) segnando l'uscita come occupata. */
  async withWork(post: PostRow, work: string, fn: () => Promise<PostRow>): Promise<PostRow> {
    this.assertIdle(post);
    await this.prisma.socialPost.update({ where: { id: post.id }, data: { work, workError: null, leaseUntil: new Date(Date.now() + 5 * 60_000) } });
    try {
      const row = await fn();
      return this.prisma.socialPost.update({ where: { id: row.id }, data: { work: 'idle', leaseUntil: null } });
    } catch (err) {
      await this.prisma.socialPost.update({ where: { id: post.id }, data: { work: 'idle', leaseUntil: null, workError: userMessage(err) } }).catch(() => undefined);
      throw err;
    }
  }

  copiesOf(post: Pick<PostRow, 'copies'>): Partial<Record<SocialChannel, SocialCopy>> {
    const raw = (post.copies ?? {}) as Record<string, unknown>;
    const out: Partial<Record<SocialChannel, SocialCopy>> = {};
    for (const c of SocialChannel.options) {
      const p = SocialCopy.safeParse(raw[c]);
      if (raw[c] && p.success) out[c] = p.data;
    }
    return out;
  }

  briefOf(s: SeriesRow): SeriesBrief {
    return { title: s.title, objective: s.objective, audience: s.audience, tone: s.tone, language: s.language };
  }

  async touchSeries(id: string): Promise<void> {
    await this.prisma.socialSeries.update({ where: { id }, data: { updatedAt: new Date() } }).catch(() => undefined);
  }

  async sign(key: string | null | undefined, downloadFilename?: string): Promise<string | null> {
    if (!key) return null;
    try {
      return await this.storage.getSignedUrl(key, { expiresInSec: URL_TTL_SEC, downloadFilename });
    } catch {
      return null;
    }
  }

  async postView(r: PostRow, series: SeriesRow): Promise<SocialPostView> {
    const hash = r.master ? videoHash(r.master, series, r) : null;
    const channels = channelsOf(series);
    const rawVideos = (r.videos ?? {}) as Record<string, { status?: string; key?: string; durationSec?: number; error?: string; of?: string }>;
    const videos: Partial<Record<SocialFormat, SocialVideoState>> = {};
    for (const f of formatsForChannels(channels)) {
      const v = rawVideos[f];
      videos[f] = {
        status: (v?.status as SocialVideoState['status']) ?? 'none',
        url: v?.status === 'ready' ? await this.sign(v.key) : null,
        durationSec: v?.durationSec ?? null,
        error: v?.error ?? null,
        stale: Boolean(v?.status === 'ready' && v.of && hash && v.of !== hash),
      };
    }
    const rawCovers = (r.covers ?? {}) as Record<string, { key?: string; of?: string }>;
    const covers: SocialPostView['covers'] = {};
    for (const c of channels) covers[c] = { url: await this.sign(rawCovers[c]?.key) };
    const copies = this.copiesOf(r);
    const rawDel = (r.deliveries ?? {}) as Record<string, SocialDelivery>;
    const deliveries: SocialPostView['deliveries'] = {};
    for (const c of channels) {
      const d = rawDel[c];
      if (d && (d.status === 'sent' || d.status === 'published' || d.status === 'failed')) {
        deliveries[c] = d;
        continue;
      }
      const v = videos[SOCIAL_CHANNELS[c].format];
      const ready = r.status === 'APPROVED' && v?.status === 'ready' && !v.stale && Boolean(copies[c]?.text.trim());
      deliveries[c] = { status: ready ? 'ready' : 'not_ready', at: null, url: null, error: null };
    }
    return {
      id: r.id,
      seriesId: r.seriesId,
      title: r.title,
      angle: r.angle,
      style: SocialStyle.catch('classic').parse(r.style),
      premium: r.premium,
      status: r.status.toLowerCase() as SocialPostView['status'],
      work: (r.work as SocialPostView['work']) ?? 'idle',
      workError: r.workError,
      master: r.master ? SocialMaster.catch(null as never).parse(r.master) : null,
      copies,
      audio: r.audioKey ? { url: await this.sign(r.audioKey), durationSec: r.audioSec, stale: Boolean(hash && r.audioOf !== hash) } : null,
      srtUrl: await this.sign(r.srtKey, 'sottotitoli.srt'),
      sceneMedia: await this.sceneMediaOf(r),
      videos,
      covers,
      deliveries,
      approvedAt: r.approvedAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  }

  /** Immagine o spezzone già pronto di ogni battuta del copione (indirizzi firmati). */
  private async sceneMediaOf(r: PostRow): Promise<SocialPostView['sceneMedia']> {
    const master = r.master ? SocialMaster.safeParse(r.master) : null;
    if (!master?.success) return {};
    const media = (r.illustrations ?? {}) as Record<string, string>;
    const out: SocialPostView['sceneMedia'] = {};
    for (const sc of master.data.scenes) {
      const key = media[mediaKey(sc)];
      const url = key ? await this.sign(key) : null;
      if (url) out[sc.id] = { kind: key!.endsWith('.mp4') ? 'video' : 'image', url };
    }
    return out;
  }

  private async seriesView(r: SeriesRow): Promise<SocialSeriesView> {
    const [posts, course] = await Promise.all([
      this.prisma.socialPost.findMany({
        where: { seriesId: r.id },
        orderBy: { updatedAt: 'desc' },
        select: { status: true, deliveries: true, illustrations: true, updatedAt: true },
      }),
      r.sourceCourseId ? this.prisma.course.findFirst({ where: { id: r.sourceCourseId, tenantId: r.tenantId }, select: { title: true } }) : null,
    ]);
    // Anteprime della card: un'immagine per uscita (la prima illustrazione), dalle più recenti.
    const previewKeys: string[] = [];
    for (const p of posts) {
      const key = Object.values((p.illustrations ?? {}) as Record<string, string>).find((k) => typeof k === 'string' && !k.endsWith('.mp4'));
      if (key) previewKeys.push(key);
      if (previewKeys.length >= 3) break;
    }
    const previewUrls = (await Promise.all(previewKeys.map((k) => this.sign(k)))).filter((u): u is string => Boolean(u));
    const published = posts.filter((p) => Object.values((p.deliveries ?? {}) as Record<string, { status?: string }>).some((d) => d?.status === 'published' || d?.status === 'sent')).length;
    return {
      id: r.id,
      title: r.title,
      objective: r.objective,
      audience: r.audience,
      tone: r.tone,
      language: r.language,
      channels: channelsOf(r),
      sourceCourseId: r.sourceCourseId,
      sourceCourseTitle: course?.title ?? null,
      knowledgeDocIds: z.array(z.string()).catch([]).parse(r.knowledgeDocIds),
      brandId: r.brandId,
      brandLogo: r.brandLogo,
      brandIntro: r.brandIntro,
      madeWith: r.madeWith,
      voice: SocialVoice.nullable().catch(null).parse(r.voice ?? null),
      postCount: posts.length,
      approvedCount: posts.filter((p) => p.status === 'APPROVED').length,
      publishedCount: published,
      previewUrls,
      lastPostAt: posts[0]?.updatedAt.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  }

  private async assertBrand(tenantId: string, brandId: string | null | undefined): Promise<void> {
    if (!brandId) return;
    const b = await this.prisma.brand.findFirst({ where: { id: brandId, tenantId }, select: { id: true } });
    if (!b) throw new BadRequestException('Brand non trovato');
  }
  private async assertSources(tenantId: string, courseId: string | null, docIds: string[]): Promise<void> {
    if (courseId) {
      const c = await this.prisma.course.findFirst({ where: { id: courseId, tenantId }, select: { id: true } });
      if (!c) throw new BadRequestException('Corso di partenza non trovato');
    }
    if (docIds.length) {
      const n = await this.prisma.knowledgeDoc.count({ where: { id: { in: docIds }, tenantId } });
      if (n !== new Set(docIds).size) throw new BadRequestException('Uno dei documenti scelti non esiste');
    }
  }

  /** Materiale per i prompt: il corso di partenza (struttura e testi) e i documenti scelti. */
  private async contextOf(tenantId: string, s: SeriesRow, query: string): Promise<string> {
    const parts: string[] = [];
    if (s.sourceCourseId) {
      const course = await this.prisma.course.findFirst({
        where: { id: s.sourceCourseId, tenantId },
        select: { title: true, description: true, modules: { orderBy: { position: 'asc' }, select: { title: true, lessons: { orderBy: { position: 'asc' }, select: { title: true, blocks: true } } } } },
      });
      if (course) {
        const lines = [`Corso: ${course.title}`, course.description ?? ''];
        for (const m of course.modules) {
          lines.push(`## ${m.title}`);
          for (const l of m.lessons) lines.push(`### ${l.title}\n${lessonText(l.blocks).slice(0, 1500)}`);
        }
        parts.push(lines.filter(Boolean).join('\n'));
      }
    }
    const docIds = z.array(z.string()).catch([]).parse(s.knowledgeDocIds);
    if (docIds.length || s.sourceCourseId) {
      try {
        const found = await this.retrieval.retrieve({ tenantId, courseId: s.sourceCourseId ?? undefined, text: query || s.title, documentIds: docIds.length ? docIds : undefined, topK: 8 });
        const ctx = formatContext(found.chunks);
        if (ctx) parts.unshift(ctx);
      } catch (err) {
        this.logger.warn(`Materiale del filone ${s.id} non recuperato: ${userMessage(err)}`);
      }
    }
    return parts.join('\n\n').slice(0, MAX_CONTEXT_CHARS);
  }

  private async callLlm(tenantId: string, source: string, system: string, user: string, schema: object, maxTokens: number, temperature: number): Promise<string> {
    const record = (r: { model: string; usage: { inputTokens: number; outputTokens: number } }): void => {
      for (const unit of ['INPUT_TOKENS', 'OUTPUT_TOKENS'] as const) {
        void this.meter.record({ tenantId, courseId: null, provider: 'BEDROCK_LLM', model: r.model, unit, quantity: unit === 'INPUT_TOKENS' ? r.usage.inputTokens : r.usage.outputTokens, source });
      }
    };
    const result = await generateJson(this.llm, { system, messages: [{ role: 'user', content: user }], schema: schema as Record<string, unknown>, temperature, maxTokens }, record);
    record(result);
    return result.text;
  }

  /** Cancella i file privati di un'uscita (best effort). */
  private async removeFiles(p: PostRow): Promise<void> {
    const keys = [
      p.audioKey,
      p.srtKey,
      ...Object.values((p.videos ?? {}) as Record<string, { key?: string }>).map((v) => v?.key),
      ...Object.values((p.covers ?? {}) as Record<string, { key?: string }>).map((v) => v?.key),
      ...Object.values((p.illustrations ?? {}) as Record<string, string>),
    ].filter((k): k is string => typeof k === 'string' && k.length > 0);
    for (const k of keys) await this.storage.deleteObject(k).catch(() => undefined);
  }
}

/** Testo leggibile dei blocchi di una lezione (per il materiale dei prompt). */
function lessonText(blocks: unknown): string {
  const out: string[] = [];
  const visit = (n: unknown): void => {
    if (Array.isArray(n)) return n.forEach(visit);
    if (!n || typeof n !== 'object') return;
    const o = n as Record<string, unknown>;
    if (typeof o.html === 'string') out.push(o.html.replace(/<[^>]+>/g, ' '));
    for (const [k, v] of Object.entries(o)) if (k !== 'html' && k !== 'storageKey') visit(v);
  };
  visit(blocks);
  return out.join(' ').replace(/\s+/g, ' ').trim();
}

/** Idee salvate valide (le voci rovinate si scartano). */
function savedIdeas(raw: unknown): SavedSocialIdea[] {
  return z.array(z.unknown()).catch([]).parse(raw).flatMap((x) => {
    const p = SavedSocialIdea.safeParse(x);
    return p.success ? [p.data] : [];
  });
}
