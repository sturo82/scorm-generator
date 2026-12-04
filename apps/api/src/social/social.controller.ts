import { BadRequestException, Body, Controller, Delete, Get, Param, Post, Put, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { z } from 'zod';
import {
  CreateSocialPost,
  CreateSocialSeries,
  SocialChannel,
  SocialFormat,
  UpdateSocialPost,
  UpdateSocialSeries,
  UpdateSocialWebhook,
} from '@scorm/contracts';
import { CurrentContext, type AuthContext } from '../auth/auth-context.js';
import { Roles } from '../auth/roles.decorator.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { SocialMediaService } from './social-media.service.js';
import { SocialPublishService } from './social-publish.service.js';
import { SocialService } from './social.service.js';
import { SocialVoicesService } from './social-voices.service.js';

const Focus = z.object({ focus: z.string().trim().max(300).optional() });
const Channels = z.object({ channels: z.array(SocialChannel).optional() });
const Formats = z.object({ formats: z.array(SocialFormat).optional() });
const Published = z.object({ channel: SocialChannel, url: z.string().trim().max(500).nullable().default(null) });

/**
 * API dei social (Livello 1): filoni, uscite, testi, video, kit e invio all'integrazione.
 * Lettura per tutti gli utenti dell'azienda; scrittura e generazione per EDITOR; integrazione per ADMIN.
 */
@Controller('social')
export class SocialController {
  constructor(
    private readonly social: SocialService,
    private readonly media: SocialMediaService,
    private readonly publish: SocialPublishService,
    private readonly voices: SocialVoicesService,
  ) {}

  // --- Integrazione (prima delle rotte con :id) -----------------------------

  @Get('webhook')
  @Roles('ADMIN')
  getWebhook(@CurrentContext() ctx: AuthContext) {
    return this.publish.getWebhook(ctx.tenant.tenantId);
  }

  @Put('webhook')
  @Roles('ADMIN')
  updateWebhook(@CurrentContext() ctx: AuthContext, @Body(new ZodValidationPipe(UpdateSocialWebhook)) body: UpdateSocialWebhook) {
    return this.publish.updateWebhook(ctx, body);
  }

  @Post('webhook/secret')
  @Roles('ADMIN')
  regenerateSecret(@CurrentContext() ctx: AuthContext) {
    return this.publish.regenerateSecret(ctx);
  }

  @Post('webhook/test')
  @Roles('ADMIN')
  testWebhook(@CurrentContext() ctx: AuthContext) {
    return this.publish.test(ctx);
  }

  /** Cosa è disponibile su questa installazione (es. spezzoni video reali). */
  @Get('capabilities')
  capabilities() {
    return { stockVideo: this.social.stockVideoEnabled(), premiumImages: this.media.premiumAvailable() };
  }

  /** Voci per i video, con l'ascolto di prova. */
  @Get('voices')
  listVoices(@Query('language') language?: string) {
    return this.voices.list(language ?? 'it');
  }

  // --- Filoni ---------------------------------------------------------------

  @Get('series')
  listSeries(@CurrentContext() ctx: AuthContext) {
    return this.social.listSeries(ctx.tenant.tenantId);
  }

  @Post('series')
  @Roles('EDITOR')
  createSeries(@CurrentContext() ctx: AuthContext, @Body(new ZodValidationPipe(CreateSocialSeries)) body: CreateSocialSeries) {
    return this.social.createSeries(ctx.tenant.tenantId, body);
  }

  @Get('series/:id')
  getSeries(@CurrentContext() ctx: AuthContext, @Param('id') id: string) {
    return this.social.getSeries(ctx.tenant.tenantId, id);
  }

  @Put('series/:id')
  @Roles('EDITOR')
  updateSeries(@CurrentContext() ctx: AuthContext, @Param('id') id: string, @Body(new ZodValidationPipe(UpdateSocialSeries)) body: UpdateSocialSeries) {
    return this.social.updateSeries(ctx.tenant.tenantId, id, body);
  }

  @Delete('series/:id')
  @Roles('EDITOR')
  async deleteSeries(@CurrentContext() ctx: AuthContext, @Param('id') id: string) {
    await this.social.deleteSeries(ctx.tenant.tenantId, id);
    return { ok: true };
  }

  @Get('series/:id/posts')
  listPosts(@CurrentContext() ctx: AuthContext, @Param('id') id: string) {
    return this.social.listPosts(ctx.tenant.tenantId, id);
  }

  @Post('series/:id/posts')
  @Roles('EDITOR')
  createPost(@CurrentContext() ctx: AuthContext, @Param('id') id: string, @Body(new ZodValidationPipe(CreateSocialPost)) body: CreateSocialPost) {
    return this.social.createPost(ctx.tenant.tenantId, id, body);
  }

  @Get('series/:id/ideas')
  listIdeas(@CurrentContext() ctx: AuthContext, @Param('id') id: string) {
    return this.social.listIdeas(ctx.tenant.tenantId, id);
  }

  @Delete('series/:id/ideas/:ideaId')
  @Roles('EDITOR')
  deleteIdea(@CurrentContext() ctx: AuthContext, @Param('id') id: string, @Param('ideaId') ideaId: string) {
    return this.social.deleteIdea(ctx.tenant.tenantId, id, ideaId);
  }

  @Post('series/:id/ideas')
  @Roles('EDITOR')
  ideas(@CurrentContext() ctx: AuthContext, @Param('id') id: string, @Body(new ZodValidationPipe(Focus)) body: z.infer<typeof Focus>) {
    return this.social.ideas(ctx.tenant.tenantId, id, body.focus);
  }

  // --- Uscite ---------------------------------------------------------------

  @Get('posts/:id')
  getPost(@CurrentContext() ctx: AuthContext, @Param('id') id: string) {
    return this.social.getPost(ctx.tenant.tenantId, id);
  }

  @Put('posts/:id')
  @Roles('EDITOR')
  updatePost(@CurrentContext() ctx: AuthContext, @Param('id') id: string, @Body(new ZodValidationPipe(UpdateSocialPost)) body: UpdateSocialPost) {
    return this.social.updatePost(ctx, id, body);
  }

  @Delete('posts/:id')
  @Roles('EDITOR')
  async deletePost(@CurrentContext() ctx: AuthContext, @Param('id') id: string) {
    await this.social.deletePost(ctx.tenant.tenantId, id);
    return { ok: true };
  }

  @Post('posts/:id/master')
  @Roles('EDITOR')
  master(@CurrentContext() ctx: AuthContext, @Param('id') id: string) {
    return this.social.generateMaster(ctx, id);
  }

  @Post('posts/:id/copies')
  @Roles('EDITOR')
  copies(@CurrentContext() ctx: AuthContext, @Param('id') id: string, @Body(new ZodValidationPipe(Channels)) body: z.infer<typeof Channels>) {
    return this.social.generateCopies(ctx, id, body.channels);
  }

  @Post('posts/:id/approve')
  @Roles('EDITOR')
  approve(@CurrentContext() ctx: AuthContext, @Param('id') id: string) {
    return this.social.approve(ctx, id);
  }

  @Post('posts/:id/reopen')
  @Roles('EDITOR')
  reopen(@CurrentContext() ctx: AuthContext, @Param('id') id: string) {
    return this.social.reopen(ctx, id);
  }

  @Post('posts/:id/published')
  @Roles('EDITOR')
  published(@CurrentContext() ctx: AuthContext, @Param('id') id: string, @Body(new ZodValidationPipe(Published)) body: z.infer<typeof Published>) {
    return this.social.markPublished(ctx, id, body.channel, body.url);
  }

  /** Preventivo dei video: cosa si prenota se si preme «Genera i video». */
  @Get('posts/:id/estimate')
  estimate(@CurrentContext() ctx: AuthContext, @Param('id') id: string, @Query('formats') formats?: string) {
    const only = formats ? z.array(SocialFormat).catch([]).parse(formats.split(',')) : undefined;
    return this.media.estimate(ctx.tenant.tenantId, id, only);
  }

  @Post('posts/:id/produce')
  @Roles('EDITOR')
  produce(@CurrentContext() ctx: AuthContext, @Param('id') id: string, @Body(new ZodValidationPipe(Formats)) body: z.infer<typeof Formats>) {
    return this.media.produce(ctx.tenant.tenantId, id, body.formats);
  }

  /** Nuova immagine AI per una battuta (un'immagine di costo). */
  @Post('posts/:id/scenes/:sceneId/image')
  @Roles('EDITOR')
  regenerateSceneImage(@CurrentContext() ctx: AuthContext, @Param('id') id: string, @Param('sceneId') sceneId: string) {
    return this.media.setSceneImage(ctx.tenant.tenantId, id, sceneId);
  }

  /** Immagine propria per una battuta (multipart, campo «file»: JPG, PNG o WebP, max 10 MB). */
  @Post('posts/:id/scenes/:sceneId/upload')
  @Roles('EDITOR')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  uploadSceneImage(
    @CurrentContext() ctx: AuthContext,
    @Param('id') id: string,
    @Param('sceneId') sceneId: string,
    @UploadedFile() file: { mimetype: string; buffer: Buffer } | undefined,
  ) {
    if (!file) throw new BadRequestException('Nessuna immagine ricevuta (campo «file»).');
    return this.media.setSceneImage(ctx.tenant.tenantId, id, sceneId, { bytes: file.buffer, contentType: file.mimetype });
  }

  @Post('posts/:id/kit')
  @Roles('EDITOR')
  kit(@CurrentContext() ctx: AuthContext, @Param('id') id: string) {
    return this.publish.kit(ctx, id);
  }

  @Post('posts/:id/send')
  @Roles('EDITOR')
  send(@CurrentContext() ctx: AuthContext, @Param('id') id: string, @Body(new ZodValidationPipe(Channels)) body: z.infer<typeof Channels>) {
    return this.publish.send(ctx, id, body.channels);
  }
}
