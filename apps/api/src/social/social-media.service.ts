import { BadRequestException, Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomUUID } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { mp3DurationMs } from '@scorm/adapters/polly';
import type { ImageProvider, LLMProvider, ObjectStorage, SpeechProvider } from '@scorm/domain';
import {
  SOCIAL_CHANNELS,
  SOCIAL_FORMAT_SIZE,
  SocialMaster,
  formatsForChannels,
  jsonSchemaOf,
  type SocialChannel,
  type SocialFormat,
  type SocialPostView,
  type VideoSpec,
  type WordMark,
} from '@scorm/contracts';
import type { AppConfig } from '../config/configuration.js';
import { BillingService, type BillItem, type Reservation } from '../billing/billing.service.js';
import { ttsLocale } from '../generation/media.service.js';
import { languageName } from '../generation/prompts.js';
import { UsageMeterService } from '../metering/usage-meter.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { IMAGE_PROVIDER, LLM_PROVIDER, OBJECT_STORAGE, SPEECH_PROVIDER } from '../providers/provider.constants.js';
import { SocialService, channelsOf, masterHash, type PostRow } from './social.service.js';
import { buildSrt, sceneWordRanges } from './social-timing.js';

/** Stile delle illustrazioni, lo stesso dei cartoon dei corsi. */
/** Stile delle immagini dei social: acceso e contrastato (non quello sobrio delle lezioni), pensato per il verticale. */
export const SOCIAL_STYLE_SUFFIX =
  ', bold vibrant editorial illustration, saturated punchy colors, strong contrast, dramatic lighting, dynamic close-up composition, ' +
  'expressive modern characters, depth of field, vertical framing with the subject in the center, no text, no letters, no logos, high detail';
const NEGATIVE = 'text, letters, words, captions, labels, watermark, signature, typography';
const KEN_BURNS = ['in', 'out', 'left', 'right'] as const;
const LEASE_MS = 10 * 60_000;
const FPS = 30;
const DEFAULT_PALETTE = ['#0f766e', '#f59e0b'];

const PromptsOut = z.object({ prompts: z.array(z.string()) });
const PROMPTS_SCHEMA = jsonSchemaOf(PromptsOut, 'ImagePrompts');

interface StoredVideo {
  status?: string;
  key?: string;
  durationSec?: number;
  error?: string;
  of?: string;
}

const msg = (err: unknown): string => {
  const cause = err instanceof Error ? (err as { cause?: unknown }).cause : undefined;
  const base = cause instanceof Error && cause.message ? cause.message : err instanceof Error ? err.message : String(err);
  return base.replace(/\s+/g, ' ').slice(0, 280) || 'Errore sconosciuto';
};
const sha = (s: string): string => createHash('sha1').update(s).digest('hex').slice(0, 12);

/**
 * Voce, illustrazioni, video per formato, copertine e sottotitoli di un'uscita. Il lavoro gira in
 * background (la richiesta torna subito); i crediti si riservano prima e si addebita quanto consegnato.
 */
@Injectable()
export class SocialMediaService implements OnModuleInit {
  private readonly logger = new Logger(SocialMediaService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly social: SocialService,
    private readonly billing: BillingService,
    private readonly meter: UsageMeterService,
    private readonly config: ConfigService<AppConfig, true>,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    @Inject(SPEECH_PROVIDER) private readonly speech: SpeechProvider,
    @Inject(IMAGE_PROVIDER) private readonly images: ImageProvider,
    @Inject(LLM_PROVIDER) private readonly llm: LLMProvider,
  ) {}

  /** Dopo un riavvio: libera le riserve dei lavori rimasti appesi e li segna come interrotti. */
  async onModuleInit(): Promise<void> {
    try {
      const stale = await this.prisma.socialPost.findMany({ where: { work: { not: 'idle' }, leaseUntil: { lt: new Date() } } });
      for (const p of stale) await this.recover(p);
      if (stale.length) this.logger.log(`Recuperate ${stale.length} uscite social con un lavoro interrotto`);
    } catch (err) {
      this.logger.warn(`Recupero uscite social non riuscito: ${msg(err)}`);
    }
  }

  private async recover(p: PostRow): Promise<void> {
    if (p.billing) await this.billing.release(p.tenantId, p.billing as unknown as Reservation).catch(() => undefined);
    const videos = Object.fromEntries(
      Object.entries((p.videos ?? {}) as Record<string, StoredVideo>).map(([f, v]) =>
        v.status === 'rendering' ? [f, { ...v, status: 'failed', error: 'Interrotto da un riavvio: riprova.' }] : [f, v],
      ),
    );
    await this.prisma.socialPost.update({
      where: { id: p.id },
      data: { work: 'idle', leaseUntil: null, billing: Prisma.DbNull, videos: videos as object, workError: 'Il lavoro è stato interrotto da un riavvio: riprova.' },
    });
  }

  /**
   * Avvia voce, illustrazioni, video e copertine. Rifà solo ciò che serve: voce e immagini già
   * pronte per questo master si riusano. `only` limita i formati da (ri)fare.
   */
  async produce(tenantId: string, postId: string, only?: SocialFormat[]): Promise<SocialPostView> {
    const post = await this.social.requirePost(tenantId, postId);
    this.social.assertIdle(post);
    const series = await this.social.requireSeries(tenantId, post.seriesId);
    const { formats, needAudio, items } = this.plan(post, series, only);
    const ref = `kscorm:social:${postId}:${randomUUID()}`;
    const reservation = await this.billing.reserve(tenantId, ref, items);
    const videos = { ...((post.videos ?? {}) as Record<string, StoredVideo>) };
    for (const f of formats) videos[f] = { ...videos[f], status: 'rendering', error: undefined };
    const row = await this.prisma.socialPost.update({
      where: { id: postId },
      data: { work: 'voicing', workError: null, leaseUntil: new Date(Date.now() + LEASE_MS), billing: (reservation ?? undefined) as object | undefined, videos: videos as object },
    });
    void this.run(row, formats, needAudio, reservation);
    return this.social.postView(row, series);
  }

  /** Cosa serve per (ri)fare i video e quanto si prenota: lo stesso calcolo per il preventivo e per la spesa. */
  private plan(post: PostRow, series: Awaited<ReturnType<SocialService['requireSeries']>>, only?: SocialFormat[]): { formats: SocialFormat[]; needAudio: boolean; items: BillItem[] } {
    const master = post.master ? SocialMaster.safeParse(post.master) : null;
    if (!master?.success) throw new BadRequestException('Scrivi prima il copione (master) dell’uscita.');
    const hash = masterHash(post.master);
    const wanted = formatsForChannels(channelsOf(series));
    const formats = (only?.length ? only.filter((f) => wanted.includes(f)) : wanted).filter((f) => {
      if (only?.length) return true;
      const v = ((post.videos ?? {}) as Record<string, StoredVideo>)[f];
      return !(v?.status === 'ready' && v.of === hash);
    });
    if (formats.length === 0) throw new BadRequestException('Video già aggiornati: niente da rifare.');
    const text = voiceText(master.data);
    const needAudio = !post.audioKey || post.audioOf !== hash;
    const illust = (post.illustrations ?? {}) as Record<string, string>;
    const missingImages = master.data.scenes.filter((s) => !illust[sha(s.visual || s.text)]).length;
    // Durata massima prevista: ~0,45 s per parola + coda. Si addebita poi quella reale (a minuti iniziati).
    const words = text.split(/\s+/).filter(Boolean).length;
    const maxMinutes = (formats.length * (words * 0.45 + 4)) / 60;
    const items: BillItem[] = [
      ...(needAudio ? [{ feature: 'audio_narration', units: Math.max(0.1, text.length / 1000) }] : []),
      ...(missingImages ? [{ feature: 'image_generation', units: missingImages }] : []),
      { feature: 'video_cartoon', units: Math.max(0.1, maxMinutes) },
    ];
    return { formats, needAudio, items };
  }

  /** Preventivo dei video: le stesse voci che `produce` prenota (voce, immagini mancanti, minuti di video). */
  async estimate(tenantId: string, postId: string, only?: SocialFormat[]): Promise<{ items: BillItem[] }> {
    const post = await this.social.requirePost(tenantId, postId);
    const series = await this.social.requireSeries(tenantId, post.seriesId);
    try {
      return { items: this.plan(post, series, only).items };
    } catch (err) {
      // Niente da prevedere (copione mancante o video già aggiornati): nessuna spesa.
      if (err instanceof BadRequestException) return { items: [] };
      throw err;
    }
  }

  private async run(initial: PostRow, formats: SocialFormat[], needAudio: boolean, reservation: Reservation | null): Promise<void> {
    const { id, tenantId } = initial;
    const beat = setInterval(() => {
      void this.prisma.socialPost.update({ where: { id }, data: { leaseUntil: new Date(Date.now() + LEASE_MS) } }).catch(() => undefined);
    }, 60_000);
    const actual: Record<string, number> = { audio_narration: 0, image_generation: 0, video_cartoon: 0 };
    let failure: string | null = null;
    try {
      const series = await this.social.requireSeries(tenantId, initial.seriesId);
      const master = SocialMaster.parse(initial.master);
      const hash = masterHash(initial.master);
      const text = voiceText(master);
      const lang = series.language;

      // 1. Voce e sottotitoli.
      let audio: Buffer;
      let marks: WordMark[];
      let audioKey = initial.audioKey;
      let audioSec = initial.audioSec ?? 0;
      let srtKey = initial.srtKey;
      if (needAudio) {
        const engine = this.config.get('media', { infer: true }).speechEngine;
        // Testo semplice, senza le pause lunghe delle lezioni: nei social il ritmo è veloce.
        const tts = await this.speech.synthesizeWithMarks!({ text, language: ttsLocale(lang), engine });
        audio = Buffer.from(tts.bytes);
        marks = tts.marks as WordMark[];
        const ms = Math.max(mp3DurationMs(audio) || 0, marks.length ? marks[marks.length - 1]!.endMs : 0);
        audioSec = ms / 1000;
        const oldAudio = audioKey;
        const oldSrt = srtKey;
        audioKey = `social/${tenantId}/${id}/voce-${hash}.mp3`;
        srtKey = `social/${tenantId}/${id}/sottotitoli-${hash}.srt`;
        await this.storage.putObject(audioKey, audio, { contentType: tts.contentType || 'audio/mpeg' });
        await this.storage.putObject(srtKey, Buffer.from(buildSrt(marks), 'utf8'), { contentType: 'application/x-subrip' });
        await this.storage.putObject(`social/${tenantId}/${id}/voce-${hash}.marks.json`, Buffer.from(JSON.stringify(marks)), { contentType: 'application/json' });
        for (const old of [oldAudio, oldSrt]) if (old && old !== audioKey && old !== srtKey) await this.storage.deleteObject(old).catch(() => undefined);
        actual['audio_narration'] = text.length / 1000;
        void this.meter.record({ tenantId, courseId: null, provider: 'POLLY', model: `polly-${engine}`, unit: 'CHARACTERS', quantity: text.length, source: 'social_voice' });
        await this.prisma.socialPost.update({
          where: { id },
          data: { audioKey, audioMarks: marks as object, audioSec, audioOf: hash, srtKey, work: 'rendering' },
        });
      } else {
        audio = await this.storage.getObject(audioKey!);
        marks = (initial.audioMarks ?? []) as unknown as WordMark[];
        await this.prisma.socialPost.update({ where: { id }, data: { work: 'rendering' } });
      }

      // 2. Illustrazioni verticali (2:3): una sola immagine per tutti i formati, ritagliata da ciascuno.
      const illustrations = { ...((initial.illustrations ?? {}) as Record<string, string>) };
      const todo = master.scenes.filter((s) => !illustrations[sha(s.visual || s.text)]);
      if (todo.length) {
        const prompts = await this.imagePrompts(tenantId, lang, todo.map((s) => s.visual || s.text));
        for (let i = 0; i < todo.length; i++) {
          const s = todo[i]!;
          try {
            const res = await this.images.generate({ prompt: `${prompts[i]}${SOCIAL_STYLE_SUFFIX}`, negativePrompt: NEGATIVE, width: 1024, height: 1536 } as Parameters<ImageProvider['generate']>[0]);
            const ext = res.contentType.includes('jpeg') ? 'jpg' : 'png';
            const key = `social/${tenantId}/${id}/img-${sha(s.visual || s.text)}.${ext}`;
            await this.storage.putObject(key, Buffer.from(res.bytes), { contentType: res.contentType });
            illustrations[sha(s.visual || s.text)] = key;
            actual['image_generation'] = (actual['image_generation'] ?? 0) + 1;
            void this.meter.record({ tenantId, courseId: null, provider: 'BEDROCK_IMAGE', model: this.config.get('media', { infer: true }).imageModelId, unit: 'IMAGES', quantity: 1, source: 'social_image' });
          } catch (err) {
            this.logger.warn(`Illustrazione non generata (uscita ${id}): ${msg(err)}`);
          }
        }
        await this.prisma.socialPost.update({ where: { id }, data: { illustrations: illustrations as object } });
      }
      const dataUrls: Array<string | undefined> = [];
      for (const s of master.scenes) {
        const key = illustrations[sha(s.visual || s.text)];
        if (!key) {
          dataUrls.push(undefined);
          continue;
        }
        const bytes = await this.storage.getObject(key);
        dataUrls.push(`data:${key.endsWith('.jpg') ? 'image/jpeg' : 'image/png'};base64,${bytes.toString('base64')}`);
      }

      // 3. Un video per formato.
      const palette = await this.paletteOf(tenantId, series.brandId);
      const ranges = sceneWordRanges(master.scenes.map((s) => s.text), marks.length);
      let videos = { ...((await this.prisma.socialPost.findUniqueOrThrow({ where: { id }, select: { videos: true } })).videos as Record<string, StoredVideo>) };
      for (const f of formats) {
        try {
          const spec: VideoSpec = {
            version: 1,
            canvas: { ...SOCIAL_FORMAT_SIZE[f], fps: FPS },
            theme: { palette, bg: '#0b1220', fontFamily: 'Inter' },
            voiceover: { text, lang },
            scenes: master.scenes.map((s, i) => ({
              id: s.id,
              durationHint: 'auto' as const,
              layers: [],
              wordRange: ranges[i],
              illustration: { prompt: s.visual || s.text, src: dataUrls[i], kenBurns: KEN_BURNS[i % KEN_BURNS.length]! },
            })),
          };
          const out = await this.render({ spec, audio: new Uint8Array(audio), audioContentType: 'audio/mpeg', words: marks });
          const key = `social/${tenantId}/${id}/video-${f.replace(':', 'x')}-${hash}.mp4`;
          await this.storage.putObject(key, Buffer.from(out.bytes), { contentType: 'video/mp4' });
          const prev = videos[f]?.key;
          if (prev && prev !== key) await this.storage.deleteObject(prev).catch(() => undefined);
          videos = { ...videos, [f]: { status: 'ready', key, durationSec: out.durationSec, of: hash } };
          actual['video_cartoon'] = (actual['video_cartoon'] ?? 0) + out.durationSec / 60;
          void this.meter.record({ tenantId, courseId: null, provider: 'BEDROCK_VIDEO', model: 'remotion-code-to-video', unit: 'SECONDS', quantity: Math.max(1, Math.ceil(out.durationSec)), source: 'social_video', region: 'global' });
        } catch (err) {
          this.logger.warn(`Video ${f} non reso (uscita ${id}): ${msg(err)}`);
          videos = { ...videos, [f]: { ...videos[f], status: 'failed', error: msg(err) } };
          failure = failure ?? `Video ${f}: ${msg(err)}`;
        }
        await this.prisma.socialPost.update({ where: { id }, data: { videos: videos as object } });
      }

      // 4. Copertine per canale (un fotogramma per formato). Non bloccano il resto.
      await this.prisma.socialPost.update({ where: { id }, data: { work: 'packaging' } });
      await this.makeCovers(initial, series.title, channelsOf(series), dataUrls.find(Boolean), palette, hash);
    } catch (err) {
      failure = msg(err);
      this.logger.warn(`Produzione uscita ${id} fallita: ${failure}`);
      const cur = await this.prisma.socialPost.findUnique({ where: { id }, select: { videos: true } }).catch(() => null);
      if (cur) {
        const fixed = Object.fromEntries(
          Object.entries(cur.videos as Record<string, StoredVideo>).map(([f, v]) => (v.status === 'rendering' ? [f, { ...v, status: 'failed', error: failure }] : [f, v])),
        );
        await this.prisma.socialPost.update({ where: { id }, data: { videos: fixed as object } }).catch(() => undefined);
      }
    } finally {
      clearInterval(beat);
      try {
        await this.billing.settle(tenantId, reservation, actual);
      } catch (err) {
        this.logger.warn(`Addebito uscita ${id} non riuscito: ${msg(err)}`);
      }
      await this.prisma.socialPost.update({ where: { id }, data: { work: 'idle', leaseUntil: null, billing: Prisma.DbNull, workError: failure } }).catch(() => undefined);
    }
  }

  /** Copertina di ogni canale: la stessa per i canali che condividono il formato. */
  private async makeCovers(post: PostRow, kicker: string, channels: SocialChannel[], imageSrc: string | undefined, palette: string[], hash: string): Promise<void> {
    const covers = { ...((post.covers ?? {}) as Record<string, { key?: string; of?: string }>) };
    const byFormat = new Map<SocialFormat, string>();
    for (const c of channels) {
      const f = SOCIAL_CHANNELS[c].format;
      try {
        let key = byFormat.get(f);
        if (!key) {
          const { width, height } = SOCIAL_FORMAT_SIZE[f];
          const out = await this.renderCover({ width, height, imageSrc, title: post.title, kicker, palette });
          key = `social/${post.tenantId}/${post.id}/cover-${f.replace(':', 'x')}-${hash}.jpg`;
          await this.storage.putObject(key, Buffer.from(out.bytes), { contentType: out.contentType });
          byFormat.set(f, key);
        }
        const prev = covers[c]?.key;
        if (prev && prev !== key && !Object.values(covers).some((x, i) => x.key === prev && Object.keys(covers)[i] !== c)) await this.storage.deleteObject(prev).catch(() => undefined);
        covers[c] = { key, of: hash };
      } catch (err) {
        this.logger.warn(`Copertina ${c} non resa (uscita ${post.id}): ${msg(err)}`);
      }
    }
    await this.prisma.socialPost.update({ where: { id: post.id }, data: { covers: covers as object } });
  }

  private async render(input: { spec: VideoSpec; audio: Uint8Array; audioContentType: string; words: WordMark[] }): Promise<{ bytes: Uint8Array; durationSec: number }> {
    const cfg = this.config.get('cartoonVideo', { infer: true });
    const video = await import('@scorm/video');
    if (cfg.renderMode === 'lambda') {
      return video.renderPillolaOnLambda(input, { region: cfg.lambdaRegion, functionName: cfg.lambdaFunctionName, serveUrl: cfg.lambdaServeUrl });
    }
    return video.renderPillola(input);
  }

  private async renderCover(props: { width: number; height: number; imageSrc?: string; title: string; kicker?: string; palette?: string[] }): Promise<{ bytes: Uint8Array; contentType: string }> {
    const cfg = this.config.get('cartoonVideo', { infer: true });
    const video = await import('@scorm/video');
    if (cfg.renderMode === 'lambda') {
      return video.renderSocialCoverOnLambda(props, { region: cfg.lambdaRegion, functionName: cfg.lambdaFunctionName, serveUrl: cfg.lambdaServeUrl });
    }
    return video.renderSocialCover(props);
  }

  /** Descrizioni delle illustrazioni in inglese (i modelli di immagini rendono meglio). Se fallisce, si usa il testo originale. */
  private async imagePrompts(tenantId: string, lang: string, visuals: string[]): Promise<string[]> {
    try {
      const result = await this.llm.generate({
        system: 'You write prompts for an image generator.',
        messages: [
          {
            role: 'user',
            content:
              `Translate and polish each scene description (written in ${languageName(lang)}) into one concise English image prompt: subject, action, setting. ` +
              'No text, letters, logos or brand names in the image. Keep the same order and count.\n' +
              visuals.map((v, i) => `${i + 1}. ${v}`).join('\n'),
          },
        ],
        schema: PROMPTS_SCHEMA as Record<string, unknown>,
        temperature: 0.3,
        maxTokens: 1200,
      });
      for (const unit of ['INPUT_TOKENS', 'OUTPUT_TOKENS'] as const) {
        void this.meter.record({ tenantId, courseId: null, provider: 'BEDROCK_LLM', model: result.model, unit, quantity: unit === 'INPUT_TOKENS' ? result.usage.inputTokens : result.usage.outputTokens, source: 'social_image_prompts' });
      }
      const out = PromptsOut.parse(JSON.parse(result.text)).prompts;
      return visuals.map((v, i) => out[i]?.trim() || v);
    } catch (err) {
      this.logger.warn(`Prompt delle illustrazioni non tradotti: ${msg(err)}`);
      return visuals;
    }
  }

  private async paletteOf(tenantId: string, brandId: string | null): Promise<string[]> {
    if (!brandId) return DEFAULT_PALETTE;
    const brand = await this.prisma.brand.findFirst({ where: { id: brandId, tenantId }, select: { definition: true } });
    const colors = (brand?.definition as { colors?: { primary?: string; secondary?: string } } | undefined)?.colors;
    if (!colors?.primary) return DEFAULT_PALETTE;
    return [colors.primary, colors.secondary ?? DEFAULT_PALETTE[1]!];
  }
}

/** Testo letto dalla voce: le scene una dopo l'altra (il gancio e l'invito finale sono già dentro). */
export function voiceText(master: SocialMaster): string {
  return master.scenes.map((s) => s.text.trim()).join(' ').replace(/\s+/g, ' ');
}
