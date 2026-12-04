import { BadRequestException, Inject, Injectable, Logger, Optional, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomUUID } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { mp3DurationMs } from '@scorm/adapters/polly';
import { PexelsVideoSearch } from '@scorm/adapters/stock';
import type { ImageProvider, LLMProvider, ObjectStorage, SpeechProvider } from '@scorm/domain';
import {
  SOCIAL_CHANNELS,
  SOCIAL_FORMAT_SIZE,
  SocialMaster,
  SOCIAL_VIDEO_TIMING,
  SocialVoice,
  alignWordsToText,
  formatsForChannels,
  jsonSchemaOf,
  type SocialChannel,
  type SocialFormat,
  type SocialPostView,
  type SocialScene,
  type SocialJingleSpec,
  type SocialVideoSpec,
  BRAND_STORAGE_PREFIX,
  type WordMark,
} from '@scorm/contracts';
import { AUDIO_WEIGHT } from '../podcasts/podcast-audio.js';
import { ffmpegAvailable } from '../podcasts/podcast-mix.js';
import { assembleJingle, jingleChars, jingleSceneTimes, lineWords, shoutImagePrompt, shoutTtsText, type JingleClip } from './social-jingle.js';
import type { AppConfig } from '../config/configuration.js';
import { BillingService, type BillItem, type Reservation } from '../billing/billing.service.js';
import { ttsLocale } from '../generation/media.service.js';
import { languageName } from '../generation/prompts.js';
import { UsageMeterService } from '../metering/usage-meter.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { IMAGE_PROVIDER, LLM_PROVIDER, OBJECT_STORAGE, SPEECH_PROVIDER } from '../providers/provider.constants.js';
import { SocialService, channelsOf, masterHash, mediaKey, videoHash, type PostRow } from './social.service.js';
import { DEFAULT_PALETTE, brandForVideo, brandLook, type BrandLook } from './social-brand.js';
import { PREMIUM_IMAGE_WEIGHT, SOCIAL_HEYGEN_SPEECH, SOCIAL_DEFAULT_VOICE, SOCIAL_PREMIUM_IMAGES } from './social.constants.js';
import { buildSrt, sceneWordRanges } from './social-timing.js';

/** Stile delle immagini dei social: acceso e contrastato (non quello sobrio delle lezioni), pensato per il verticale. */
export const SOCIAL_STYLE_SUFFIX =
  ', bold vibrant editorial illustration, saturated punchy colors, strong contrast, dramatic lighting, dynamic close-up composition, ' +
  'expressive modern characters, depth of field, vertical framing with the subject in the center, no text, no letters, no logos, high detail';
const NEGATIVE = 'text, letters, words, captions, labels, watermark, signature, typography';
const LEASE_MS = 10 * 60_000;
const FPS = 30;
/** Le parole dei social si dicono un po' più veloci del parlato normale. */
const VOICE_SPEED = 1.08;
/** Gli indirizzi dei file passati al render devono valere per tutto il montaggio. */
const RENDER_URL_TTL_SEC = 2 * 3600;
const MAX_CLIP_BYTES = 80 * 1024 * 1024;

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
    @Optional() @Inject(SOCIAL_HEYGEN_SPEECH) private readonly heygenSpeech: SpeechProvider | null = null,
    @Optional() @Inject(SOCIAL_PREMIUM_IMAGES) private readonly premiumImages: ImageProvider | null = null,
  ) {}

  /** C'è il modello delle immagini Premium (l'accordo AWS va comunque attivo: se fallisce si ripiega). */
  premiumAvailable(): boolean {
    return Boolean(this.premiumImages);
  }

  /**
   * Immagine di una battuta: Premium se richiesto e disponibile, altrimenti il modello normale (anche se Premium
   * fallisce). Dice quale modello l'ha fatta, per addebito e misura.
   */
  private async makeImage(tenantId: string, prompt: string, premium: boolean): Promise<{ bytes: Uint8Array; contentType: string; premium: boolean }> {
    const input = { prompt, negativePrompt: NEGATIVE, width: 1024, height: 1536 } as Parameters<ImageProvider['generate']>[0];
    if (premium && this.premiumImages) {
      try {
        const res = await this.premiumImages.generate(input);
        void this.meter.record({ tenantId, courseId: null, provider: 'BEDROCK_IMAGE', model: this.config.get('media', { infer: true }).premiumImageModelId, unit: 'IMAGES', quantity: 1, source: 'social_image' });
        return { ...res, premium: true };
      } catch (err) {
        this.logger.warn(`Immagine Premium non riuscita, uso il modello normale: ${msg(err)}`);
      }
    }
    const res = await this.images.generate(input);
    void this.meter.record({ tenantId, courseId: null, provider: 'BEDROCK_IMAGE', model: this.config.get('media', { infer: true }).imageModelId, unit: 'IMAGES', quantity: 1, source: 'social_image' });
    return { ...res, premium: false };
  }

  /** Prompt dell'immagine di ogni scena: gli urli hanno uno sfondo d'impatto fisso, le battute la descrizione tradotta. */
  private async scenePrompts(tenantId: string, lang: string, scenes: SocialScene[], accent: string): Promise<string[]> {
    const lines = scenes.filter((s) => !s.shout);
    const translated = lines.length ? await this.imagePrompts(tenantId, lang, lines.map((s) => s.visual || s.text)) : [];
    let k = 0;
    return scenes.map((s) => (s.shout ? shoutImagePrompt(s.visual, accent) : `${translated[k++]}${SOCIAL_STYLE_SUFFIX}`));
  }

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
    const hash = videoHash(post.master, series, post);
    const wanted = formatsForChannels(channelsOf(series));
    const formats = (only?.length ? only.filter((f) => wanted.includes(f)) : wanted).filter((f) => {
      if (only?.length) return true;
      const v = ((post.videos ?? {}) as Record<string, StoredVideo>)[f];
      return !(v?.status === 'ready' && v.of === hash);
    });
    if (formats.length === 0) throw new BadRequestException('Video già aggiornati: niente da rifare.');
    const text = voiceText(master.data);
    const jingle = post.style === 'jingle';
    if (jingle) this.social.assertMasterFits(master.data, 'jingle');
    const voice = this.voiceOf(series);
    const needAudio = !post.audioKey || post.audioOf !== masterHash(post.master) || !post.audioKey.includes(`-${voiceTag(voice)}`);
    const illust = (post.illustrations ?? {}) as Record<string, string>;
    // Si prenota un'immagine per ogni battuta senza ancora un'immagine o uno spezzone (gli spezzoni non costano:
    // la prenotazione in più si libera alla fine). Le Premium valgono 3,5 immagini.
    const missingImages = master.data.scenes.filter((s) => !illust[mediaKey(s)]).length;
    const imageWeight = jingle && post.premium && this.premiumImages ? PREMIUM_IMAGE_WEIGHT : 1;
    // Durata massima prevista: ~0,45 s per parola + coda. Si addebita poi quella reale (a minuti iniziati).
    const words = text.split(/\s+/).filter(Boolean).length;
    const maxMinutes = (formats.length * (words * 0.45 + 5)) / 60;
    const audioUnits = jingle ? jingleAudioUnits(master.data, voice) : text.length / 1000;
    const items: BillItem[] = [
      ...(needAudio ? [{ feature: 'audio_narration', units: Math.max(0.1, audioUnits) }] : []),
      ...(missingImages ? [{ feature: 'image_generation', units: missingImages * imageWeight }] : []),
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
      // Impronta dei video: copione + brand (cambiando brand o interruttori i video risultano da rifare).
      const vh = videoHash(initial.master, series, initial);
      const brandCtx = await this.brandOf(tenantId, series);
      const jingle = initial.style === 'jingle';
      // Il tormentone parte subito dal gancio: niente scheda iniziale.
      const introMs = !jingle && brandCtx.brand && brandCtx.intro ? SOCIAL_VIDEO_TIMING.introMs : 0;
      const text = voiceText(master);
      const lang = series.language;

      // 1. Voce e sottotitoli.
      const voice = this.voiceOf(series);
      let audio: Buffer;
      let marks: WordMark[];
      let audioKey = initial.audioKey;
      let audioSec = initial.audioSec ?? 0;
      let srtKey = initial.srtKey;
      if (needAudio && jingle) {
        // Tormentone: una clip per frase (con i tempi) e una per urlo (ElevenLabs v3 con l'intensità), poi il montaggio.
        if (!(await ffmpegAvailable())) throw new Error('Il tormentone richiede ffmpeg sul server.');
        const clips: JingleClip[] = [];
        for (const s of master.scenes) {
          if (s.shout) {
            const bytes = await this.synthesizeShout(tenantId, master.shout?.spoken || s.text, s.intensity, lang, voice);
            clips.push({ shout: true, intensity: s.intensity, bytes, text: s.text, marks: [] });
          } else {
            const tts = await this.synthesize(tenantId, s.text, lang, voice);
            clips.push({ shout: false, intensity: 1, bytes: tts.bytes, text: s.text, marks: tts.marks });
          }
        }
        const mixed = await assembleJingle(clips);
        audio = mixed.mp3;
        marks = mixed.words;
        audioSec = mixed.durationSec;
        const oldAudio = audioKey;
        audioKey = `social/${tenantId}/${id}/voce-${hash}-${voiceTag(voice)}-j.mp3`;
        await this.storage.putObject(audioKey, audio, { contentType: 'audio/mpeg' });
        if (oldAudio && oldAudio !== audioKey) await this.storage.deleteObject(oldAudio).catch(() => undefined);
        actual['audio_narration'] = jingleAudioUnits(master, voice);
        await this.prisma.socialPost.update({
          where: { id },
          data: { audioKey, audioMarks: marks as object, audioSec, audioOf: hash, work: 'rendering' },
        });
      } else if (needAudio) {
        const tts = await this.synthesize(tenantId, text, lang, voice);
        audio = Buffer.from(tts.bytes);
        // I tempi della voce non hanno la punteggiatura: si rimettono le parole del copione (sottotitoli che vanno a capo sulle frasi).
        marks = alignWordsToText(tts.marks, text);
        const ms = Math.max(mp3DurationMs(audio) || 0, marks.length ? marks[marks.length - 1]!.endMs : 0);
        audioSec = ms / 1000;
        const oldAudio = audioKey;
        audioKey = `social/${tenantId}/${id}/voce-${hash}-${voiceTag(voice)}.mp3`;
        await this.storage.putObject(audioKey, audio, { contentType: tts.contentType || 'audio/mpeg' });
        if (oldAudio && oldAudio !== audioKey) await this.storage.deleteObject(oldAudio).catch(() => undefined);
        actual['audio_narration'] = text.length / 1000;
        await this.prisma.socialPost.update({
          where: { id },
          data: { audioKey, audioMarks: marks as object, audioSec, audioOf: hash, work: 'rendering' },
        });
      } else {
        audio = await this.storage.getObject(audioKey!);
        marks = (initial.audioMarks ?? []) as unknown as WordMark[];
        await this.prisma.socialPost.update({ where: { id }, data: { work: 'rendering' } });
      }
      // Sottotitoli (.srt) del kit: con la scheda iniziale di brand partono dopo di lei, quindi cambiano se si accende o spegne.
      const wantSrt = `social/${tenantId}/${id}/sottotitoli-${hash}${introMs ? `-i${introMs}` : ''}.srt`;
      if (srtKey !== wantSrt) {
        const shifted = marks.map((m) => ({ ...m, startMs: m.startMs + introMs, endMs: m.endMs + introMs }));
        await this.storage.putObject(wantSrt, Buffer.from(buildSrt(shifted), 'utf8'), { contentType: 'application/x-subrip' });
        if (srtKey) await this.storage.deleteObject(srtKey).catch(() => undefined);
        srtKey = wantSrt;
        await this.prisma.socialPost.update({ where: { id }, data: { srtKey } });
      }

      // 2. Immagine di ogni battuta: uno spezzone reale per le scene filmabili (se la ricerca video è attiva),
      // altrimenti un'illustrazione verticale (2:3) che ogni formato ritaglia.
      const media = { ...((initial.illustrations ?? {}) as Record<string, string>) };
      const vertical = formats.some((f) => SOCIAL_FORMAT_SIZE[f].height > SOCIAL_FORMAT_SIZE[f].width);
      const stock = this.stockVideos();
      const usedClips = new Set<string>();
      for (const s of master.scenes) {
        const k = mediaKey(s);
        if (media[k] || s.media !== 'stock' || !s.stockQuery || !stock) continue;
        try {
          const clip = await stock.find(s.stockQuery, { orientation: vertical ? 'portrait' : 'landscape', minSec: 4, exclude: usedClips });
          if (!clip) continue;
          usedClips.add(clip.id);
          const res = await fetch(clip.url, { signal: AbortSignal.timeout(90_000) });
          if (!res.ok) throw new Error(`download ${res.status}`);
          const bytes = Buffer.from(await res.arrayBuffer());
          if (bytes.byteLength > MAX_CLIP_BYTES) continue;
          const key = `social/${tenantId}/${id}/clip-${k}.mp4`;
          await this.storage.putObject(key, bytes, { contentType: 'video/mp4' });
          media[k] = key;
        } catch (err) {
          this.logger.warn(`Spezzone non trovato per «${s.stockQuery}» (uscita ${id}): ${msg(err)}`);
        }
      }
      const todo = master.scenes.filter((s) => !media[mediaKey(s)]);
      if (todo.length) {
        const prompts = await this.scenePrompts(tenantId, lang, todo, brandCtx.palette[1]);
        const premium = jingle && initial.premium;
        for (let i = 0; i < todo.length; i++) {
          const s = todo[i]!;
          try {
            const res = await this.makeImage(tenantId, prompts[i]!, premium);
            const ext = res.contentType.includes('jpeg') ? 'jpg' : 'png';
            const key = `social/${tenantId}/${id}/img-${mediaKey(s)}.${ext}`;
            await this.storage.putObject(key, Buffer.from(res.bytes), { contentType: res.contentType });
            media[mediaKey(s)] = key;
            actual['image_generation'] = (actual['image_generation'] ?? 0) + (res.premium ? PREMIUM_IMAGE_WEIGHT : 1);
          } catch (err) {
            this.logger.warn(`Illustrazione non generata (uscita ${id}): ${msg(err)}`);
          }
        }
      }
      await this.prisma.socialPost.update({ where: { id }, data: { illustrations: media as object } });
      const sceneMedia: Array<SocialVideoSpec['beats'][number]['media']> = [];
      for (const s of master.scenes) {
        const key = media[mediaKey(s)];
        const url = key ? await this.storage.getSignedUrl(key, { expiresInSec: RENDER_URL_TTL_SEC }) : null;
        sceneMedia.push(url ? { kind: key!.endsWith('.mp4') ? 'video' : 'image', src: url, startSec: 0 } : undefined);
      }

      // 3. Un video per formato.
      const palette = brandCtx.palette;
      const ranges = sceneWordRanges(master.scenes.map((s) => s.text), marks.length);
      let videos = { ...((await this.prisma.socialPost.findUniqueOrThrow({ where: { id }, select: { videos: true } })).videos as Record<string, StoredVideo>) };
      // Tormentone: tempi delle scene dalle parole (ogni scena ha tante parole quante il suo testo), fine del parlato.
      const jingleTiming = jingle
        ? (() => {
            const speechEndMs = (marks.length ? marks[marks.length - 1]!.endMs : 1000) + 350;
            return { speechEndMs, times: jingleSceneTimes(master, marks, speechEndMs), words: lineWords(master, marks) };
          })()
        : null;
      for (const f of formats) {
        try {
          if (jingleTiming) {
            const jspec: SocialJingleSpec = {
              version: 1,
              canvas: { ...SOCIAL_FORMAT_SIZE[f], fps: FPS },
              palette,
              ...(brandCtx.brand ? { brand: brandCtx.brand } : {}),
              shoutText: (master.shout?.text ?? '').slice(0, 40),
              hook: master.hook.slice(0, 120),
              segments: master.scenes.map((s, i) => ({
                kind: s.shout ? ('shout' as const) : ('line' as const),
                startMs: jingleTiming.times[i]!.startMs,
                endMs: jingleTiming.times[i]!.endMs,
                media: sceneMedia[i],
                onScreen: s.onScreen,
                emphasis: s.emphasis,
                level: s.intensity,
              })),
              speechEndMs: jingleTiming.speechEndMs,
              cta: { line: master.cta, button: master.ctaButton, url: master.ctaUrl },
              madeWith: series.madeWith,
            };
            const out = await this.renderJingle({ spec: jspec, audio: new Uint8Array(audio), audioContentType: 'audio/mpeg', words: jingleTiming.words });
            const key = `social/${tenantId}/${id}/video-${f.replace(':', 'x')}-${vh}.mp4`;
            await this.storage.putObject(key, Buffer.from(out.bytes), { contentType: 'video/mp4' });
            const prev = videos[f]?.key;
            if (prev && prev !== key) await this.storage.deleteObject(prev).catch(() => undefined);
            videos = { ...videos, [f]: { status: 'ready', key, durationSec: out.durationSec, of: vh } };
            actual['video_cartoon'] = (actual['video_cartoon'] ?? 0) + out.durationSec / 60;
            void this.meter.record({ tenantId, courseId: null, provider: 'BEDROCK_VIDEO', model: 'remotion-code-to-video', unit: 'SECONDS', quantity: Math.max(1, Math.ceil(out.durationSec)), source: 'social_video', region: 'global' });
            await this.prisma.socialPost.update({ where: { id }, data: { videos: videos as object } });
            continue;
          }
          const spec: SocialVideoSpec = {
            version: 1,
            canvas: { ...SOCIAL_FORMAT_SIZE[f], fps: FPS },
            palette,
            hook: master.hook,
            beats: master.scenes.map((s, i) => ({
              id: s.id,
              wordRange: ranges[i]!,
              onScreen: s.onScreen,
              emphasis: s.emphasis,
              media: sceneMedia[i],
              presenter: false,
            })),
            intro: Boolean(brandCtx.brand) && brandCtx.intro,
            watermark: Boolean(brandCtx.brand) && brandCtx.watermark,
            ...(brandCtx.brand ? { brand: brandCtx.brand } : {}),
            ...(master.cta ? { cta: { text: master.cta, kicker: series.title } } : {}),
          };
          const out = await this.render({ spec, audio: new Uint8Array(audio), audioContentType: 'audio/mpeg', words: marks });
          const key = `social/${tenantId}/${id}/video-${f.replace(':', 'x')}-${vh}.mp4`;
          await this.storage.putObject(key, Buffer.from(out.bytes), { contentType: 'video/mp4' });
          const prev = videos[f]?.key;
          if (prev && prev !== key) await this.storage.deleteObject(prev).catch(() => undefined);
          videos = { ...videos, [f]: { status: 'ready', key, durationSec: out.durationSec, of: vh } };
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
      await this.makeCovers(initial, series.title, channelsOf(series), sceneMedia.find((m) => m?.kind === 'image')?.src, palette, vh, brandCtx.coverLogo);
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

  /**
   * Cambia l'immagine di una battuta: la rigenera con l'AI (a pagamento, un'immagine) oppure usa un file caricato.
   * I video già fatti risultano da rifare (l'immagine nel video cambia).
   */
  async setSceneImage(tenantId: string, postId: string, sceneId: string, upload?: { bytes: Buffer; contentType: string }): Promise<SocialPostView> {
    const post = await this.social.requirePost(tenantId, postId);
    this.social.assertIdle(post);
    const series = await this.social.requireSeries(tenantId, post.seriesId);
    const master = post.master ? SocialMaster.safeParse(post.master) : null;
    const scene = master?.success ? master.data.scenes.find((s) => s.id === sceneId) : undefined;
    if (!scene) throw new BadRequestException('Battuta non trovata: salva prima il copione.');
    const k = mediaKey(scene);
    let key: string;
    if (upload) {
      const ext = upload.contentType === 'image/png' ? 'png' : upload.contentType === 'image/jpeg' ? 'jpg' : upload.contentType === 'image/webp' ? 'webp' : null;
      if (!ext) throw new BadRequestException('Formato non supportato: usa JPG, PNG o WebP.');
      if (upload.bytes.byteLength > 10 * 1024 * 1024) throw new BadRequestException('Immagine troppo grande (max 10 MB).');
      key = `social/${tenantId}/${postId}/img-${k}-${randomUUID().slice(0, 8)}.${ext}`;
      await this.storage.putObject(key, upload.bytes, { contentType: upload.contentType });
    } else {
      const premium = post.style === 'jingle' && post.premium && Boolean(this.premiumImages);
      const units = premium ? PREMIUM_IMAGE_WEIGHT : 1;
      key = await this.billing.run(tenantId, `kscorm:social-image:${postId}:${randomUUID()}`, [{ feature: 'image_generation', units }], async () => {
        const accent = (await this.brandOf(tenantId, series)).palette[1];
        const [prompt] = await this.scenePrompts(tenantId, series.language, [scene], accent);
        const res = await this.makeImage(tenantId, prompt!, premium);
        const ext = res.contentType.includes('jpeg') ? 'jpg' : 'png';
        const k2 = `social/${tenantId}/${postId}/img-${k}-${randomUUID().slice(0, 8)}.${ext}`;
        await this.storage.putObject(k2, Buffer.from(res.bytes), { contentType: res.contentType });
        // Se Premium ha ripiegato sul modello normale si addebita il prezzo normale.
        return { result: k2, ...(premium && !res.premium ? { actual: { image_generation: 1 } } : {}) };
      });
    }
    const media = { ...((post.illustrations ?? {}) as Record<string, string>) };
    const prev = media[k];
    media[k] = key;
    // I video già pronti contengono la vecchia immagine: risultano da rifare.
    const videos = Object.fromEntries(Object.entries((post.videos ?? {}) as Record<string, StoredVideo>).map(([f, v]) => [f, v.status === 'ready' ? { ...v, of: 'immagini-cambiate' } : v]));
    const row = await this.prisma.socialPost.update({ where: { id: postId }, data: { illustrations: media as object, videos: videos as object } });
    if (prev && prev !== key) await this.storage.deleteObject(prev).catch(() => undefined);
    return this.social.postView(row, series);
  }

  /** Copertina di ogni canale: la stessa per i canali che condividono il formato. */
  private async makeCovers(post: PostRow, kicker: string, channels: SocialChannel[], imageSrc: string | undefined, palette: string[], hash: string, logo?: { src: string; plate: boolean }): Promise<void> {
    const covers = { ...((post.covers ?? {}) as Record<string, { key?: string; of?: string }>) };
    const byFormat = new Map<SocialFormat, string>();
    for (const c of channels) {
      const f = SOCIAL_CHANNELS[c].format;
      try {
        let key = byFormat.get(f);
        if (!key) {
          const { width, height } = SOCIAL_FORMAT_SIZE[f];
          const out = await this.renderCover({ width, height, imageSrc, title: post.title, kicker, palette, ...(logo ? { logoSrc: logo.src, logoPlate: logo.plate } : {}) });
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

  private async render(input: { spec: SocialVideoSpec; audio: Uint8Array; audioContentType: string; words: WordMark[] }): Promise<{ bytes: Uint8Array; durationSec: number }> {
    const cfg = this.config.get('cartoonVideo', { infer: true });
    const video = await import('@scorm/video');
    if (cfg.renderMode === 'lambda') {
      return video.renderSocialVideoOnLambda(input, { region: cfg.lambdaRegion, functionName: cfg.lambdaFunctionName, serveUrl: cfg.lambdaServeUrl });
    }
    return video.renderSocialVideo(input);
  }

  private async renderJingle(input: { spec: SocialJingleSpec; audio: Uint8Array; audioContentType: string; words: WordMark[] }): Promise<{ bytes: Uint8Array; durationSec: number }> {
    const cfg = this.config.get('cartoonVideo', { infer: true });
    const video = await import('@scorm/video');
    if (cfg.renderMode === 'lambda') {
      return video.renderSocialJingleOnLambda(input, { region: cfg.lambdaRegion, functionName: cfg.lambdaFunctionName, serveUrl: cfg.lambdaServeUrl });
    }
    return video.renderSocialJingle(input);
  }

  /**
   * Urlo del tormentone: con una voce HeyGen lo legge ElevenLabs v3 con il tag dell'intensità (se la voce non lo
   * supporta HeyGen ripiega da solo sul suo modello); con la voce di riserva si legge il testo semplice.
   */
  private async synthesizeShout(tenantId: string, spoken: string, level: number, lang: string, voice: SocialVoice): Promise<Uint8Array> {
    const text = shoutTtsText(spoken, level);
    if (voice.provider === 'heygen' && this.heygenSpeech) {
      const tts = await this.heygenSpeech.synthesize({ text, language: lang, voice: voice.id, voiceEngine: 'elevenlabs_v3' });
      void this.meter.record({ tenantId, courseId: null, provider: 'HEYGEN', model: 'heygen-elevenlabs-v3', unit: 'CHARACTERS', quantity: text.length, source: 'social_voice', region: 'global' });
      return tts.bytes;
    }
    const engine = this.config.get('media', { infer: true }).speechEngine;
    const plain = `${spoken.replace(/[!?.]+$/, '')}!`;
    const tts = await this.speech.synthesize({ text: plain, language: ttsLocale(lang), engine });
    void this.meter.record({ tenantId, courseId: null, provider: 'POLLY', model: `polly-${engine}`, unit: 'CHARACTERS', quantity: plain.length, source: 'social_voice' });
    return tts.bytes;
  }

  /** Voce scelta nel filone, o quella predefinita (HeyGen se disponibile, altrimenti Polly). */
  voiceOf(series: { voice: unknown }): SocialVoice {
    const chosen = SocialVoice.nullable().catch(null).parse(series.voice ?? null);
    if (chosen && (chosen.provider === 'polly' || this.heygenSpeech)) return chosen;
    return this.heygenSpeech ? SOCIAL_DEFAULT_VOICE : { provider: 'polly', id: 'default', name: 'Voce standard' };
  }

  /** Voce con i tempi parola per parola, dal fornitore della voce scelta. */
  private async synthesize(tenantId: string, text: string, lang: string, voice: SocialVoice) {
    if (voice.provider === 'heygen' && this.heygenSpeech?.synthesizeWithMarks) {
      const tts = await this.heygenSpeech.synthesizeWithMarks({ text, language: lang, voice: voice.id, speed: VOICE_SPEED });
      void this.meter.record({ tenantId, courseId: null, provider: 'HEYGEN', model: 'heygen-voice-1', unit: 'CHARACTERS', quantity: text.length, source: 'social_voice', region: 'global' });
      return tts;
    }
    const engine = this.config.get('media', { infer: true }).speechEngine;
    const tts = await this.speech.synthesizeWithMarks!({ text, language: ttsLocale(lang), engine });
    void this.meter.record({ tenantId, courseId: null, provider: 'POLLY', model: `polly-${engine}`, unit: 'CHARACTERS', quantity: text.length, source: 'social_voice' });
    return tts;
  }

  /** Ricerca degli spezzoni video reali (Pexels), se è configurata la chiave. */
  private stockVideos(): PexelsVideoSearch | null {
    const key = this.config.get('stock', { infer: true }).pexelsApiKey;
    return key ? new PexelsVideoSearch({ apiKey: key }) : null;
  }

  private async renderCover(props: { width: number; height: number; imageSrc?: string; title: string; kicker?: string; palette?: string[]; logoSrc?: string; logoPlate?: boolean }): Promise<{ bytes: Uint8Array; contentType: string }> {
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

  /**
   * Brand del filone per il video: colori, scheda iniziale, logo piccolo e logo della copertina.
   * Senza brand (o se il brand non c'è più) si usano i colori di base e niente logo.
   * Con il logo spento non compare in nessun punto del video: la scheda iniziale mostra allora il nome del brand.
   */
  private async brandOf(
    tenantId: string,
    series: { brandId: string | null; brandLogo: boolean; brandIntro: boolean },
  ): Promise<{ palette: [string, string]; brand?: SocialVideoSpec['brand']; intro: boolean; watermark: boolean; coverLogo?: { src: string; plate: boolean } }> {
    const none = { palette: DEFAULT_PALETTE, intro: false, watermark: false };
    if (!series.brandId) return none;
    const row = await this.prisma.brand.findFirst({ where: { id: series.brandId, tenantId }, select: { name: true, definition: true } });
    if (!row) return none;
    const look: BrandLook = brandLook(row.definition as Parameters<typeof brandLook>[0]);
    const sign = async (raw: string | undefined): Promise<string | undefined> => {
      if (!raw) return undefined;
      if (!raw.startsWith(BRAND_STORAGE_PREFIX)) return raw;
      try {
        return await this.storage.getSignedUrl(raw.slice(BRAND_STORAGE_PREFIX.length), { expiresInSec: RENDER_URL_TTL_SEC });
      } catch (err) {
        this.logger.warn(`Logo del brand non firmato (filone ${series.brandId}): ${msg(err)}`);
        return undefined;
      }
    };
    const withLogo = series.brandLogo;
    const onPrimary = withLogo ? await sign(look.onPrimaryLogo?.raw) : undefined;
    const onMedia = withLogo ? await sign(look.onMediaLogo?.raw) : undefined;
    return {
      palette: look.palette,
      brand: brandForVideo(row.name, look, { onPrimary, onMedia }),
      intro: series.brandIntro,
      watermark: withLogo && Boolean(onMedia),
      ...(onMedia ? { coverLogo: { src: onMedia, plate: look.onMediaLogo?.plate ?? false } } : {}),
    };
  }
}

/** Testo letto dalla voce: le scene una dopo l'altra (il gancio e l'invito finale sono già dentro). */
export function voiceText(master: SocialMaster): string {
  return master.scenes.map((s) => s.text.trim()).join(' ').replace(/\s+/g, ' ');
}

/** Unità `audio_narration` di un tormentone: gli urli con ElevenLabs (voce HeyGen) pesano come nei podcast. */
function jingleAudioUnits(master: SocialMaster, voice: SocialVoice): number {
  const { lines, shouts } = jingleChars(master);
  const w = voice.provider === 'heygen' ? AUDIO_WEIGHT.elevenlabs : 1;
  return (lines + shouts * w) / 1000;
}

/** Parte del nome del file della voce che dipende dalla voce scelta (cambiando voce, la voce si rifà). */
function voiceTag(v: SocialVoice): string {
  return sha(`${v.provider}:${v.id}`).slice(0, 8);
}
