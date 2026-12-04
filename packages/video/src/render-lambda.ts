import { Buffer } from 'node:buffer';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  renderMediaOnLambda,
  renderStillOnLambda,
  presignUrl,
  getRenderProgress,
  downloadMedia,
  type AwsRegion,
} from '@remotion/lambda';
import { defaultProvider } from '@aws-sdk/credential-provider-node';
import {
  computeAllSceneBounds,
  slideVideoSegments,
  type SlideVideoSpec,
  type SocialJingleSpec,
  type SocialVideoSpec,
  socialJingleTimeline,
  socialVideoTimeline,
  type VideoSpec,
  type WordMark,
} from '@scorm/contracts';
import { COMPOSITION_ID, SLIDE_COMPOSITION_ID, SOCIAL_COVER_ID, SOCIAL_JINGLE_ID, SOCIAL_VIDEO_ID } from './Root.js';
import type { SocialCoverProps } from './components/SocialCover.js';
import type { RenderPillolaInput, RenderPillolaResult } from './render.js';

/**
 * Flag: le env REMOTION_AWS_* in uso sono state popolate DA NOI dal ruolo IAM
 * (credenziali temporanee STS) e non fornite dall'esterno. Serve a distinguere
 * le chiavi STATICHE di sviluppo (da lasciare intatte) dalle temporanee (da
 * rinfrescare a ogni render, perché scadono).
 */
let remotionCredsManagedByUs = false;

/**
 * Remotion Lambda NON usa la default credential chain dell'AWS SDK: cerca le env
 * REMOTION_AWS_ACCESS_KEY_ID/SECRET(/SESSION_TOKEN). In produzione l'API gira con
 * un RUOLO IAM (App Runner instance role), senza chiavi statiche: le credenziali
 * sono TEMPORANEE (STS) e scadono (~1h). Per questo le RI-RISOLVIAMO dal provider
 * a OGNI render e sovrascriviamo le env: `defaultProvider()` fa caching interno e
 * le rinnova quando stanno per scadere, evitando l'errore "token expired" sui
 * render successivi al primo.
 *
 * Caso sviluppo: se all'avvio esistono già env REMOTION_AWS_* fornite
 * dall'ESTERNO (chiavi statiche IAM), le lasciamo intatte e non le tocchiamo.
 * Best-effort: se la risoluzione fallisce, si lascia ciò che c'è.
 */
async function ensureRemotionCredentials(): Promise<void> {
  // Chiavi statiche fornite dall'esterno (non da noi): rispettale e non toccarle.
  const hasEnv =
    !!process.env['REMOTION_AWS_ACCESS_KEY_ID'] && !!process.env['REMOTION_AWS_SECRET_ACCESS_KEY'];
  if (hasEnv && !remotionCredsManagedByUs) return;

  try {
    // defaultProvider() memorizza e rinnova le credenziali temporanee vicino alla
    // scadenza: chiamarlo a ogni render garantisce un token valido.
    const creds = await defaultProvider()();
    process.env['REMOTION_AWS_ACCESS_KEY_ID'] = creds.accessKeyId;
    process.env['REMOTION_AWS_SECRET_ACCESS_KEY'] = creds.secretAccessKey;
    if (creds.sessionToken) {
      process.env['REMOTION_AWS_SESSION_TOKEN'] = creds.sessionToken;
    } else {
      // Credenziali senza session token (statiche assunte dal ruolo?): niente stale.
      delete process.env['REMOTION_AWS_SESSION_TOKEN'];
    }
    remotionCredsManagedByUs = true;
  } catch {
    // best-effort: in locale potrebbero esserci già le env statiche.
  }
}

/**
 * Opzioni per il rendering su AWS Lambda (@remotion/lambda). La function e il
 * "site" (bundle della composizione) sono deployati a parte (vedi script di
 * deploy); qui li referenziamo per nome/URL.
 */
export interface LambdaRenderOptions {
  region: string;
  /** Nome della Lambda Remotion deployata (deployFunction → getFunctions). */
  functionName: string;
  /** Serve URL del site Remotion deployato (deploySite). */
  serveUrl: string;
  /** Intervallo di polling del progresso (ms). */
  pollIntervalMs?: number;
  /** Timeout complessivo (ms). */
  timeoutMs?: number;
}

/**
 * RenderFn su Lambda: il voiceover (audio) viene passato come data URL negli
 * inputProps (clip brevi: qualche centinaio di KB), così la Lambda non deve
 * accedere a storage esterni. `renderMediaOnLambda` distribuisce il render su
 * più invocazioni; `getRenderProgress` traccia fino al completamento; poi si
 * scarica l'MP4 e si consegnano i byte, come per l'in-process.
 */
export async function renderPillolaOnLambda(
  input: RenderPillolaInput,
  opts: LambdaRenderOptions,
): Promise<RenderPillolaResult> {
  await ensureRemotionCredentials();
  const audioSrc = toDataUrl(input.audio, input.audioContentType);
  const inputProps: { spec: VideoSpec; audioSrc: string; words: WordMark[] } = {
    spec: input.spec,
    audioSrc,
    words: input.words,
  };
  const region = opts.region as AwsRegion;

  const { renderId, bucketName } = await renderMediaOnLambda({
    region,
    functionName: opts.functionName,
    serveUrl: opts.serveUrl,
    composition: COMPOSITION_ID,
    inputProps,
    codec: 'h264',
  });

  const pollInterval = opts.pollIntervalMs ?? 2000;
  // Deadline ampio: un video-lezione di 3-5 min (molti frame + molte scene) può
  // richiedere più del clip breve. Remotion distribuisce il render su più
  // invocazioni, ma l'orchestrazione deve attendere abbastanza a lungo.
  const deadline = Date.now() + (opts.timeoutMs ?? 20 * 60_000);
  for (;;) {
    if (Date.now() > deadline) throw new Error('Render Lambda: timeout');
    const progress = await progressWithRetry({ renderId, bucketName, functionName: opts.functionName, region });
    if (progress === null) {
      await sleep(pollInterval * 2);
      continue;
    }
    if (progress.fatalErrorEncountered) {
      const msg = progress.errors?.[0]?.message ?? 'errore sconosciuto';
      throw new Error(`Render Lambda fallito: ${msg}`);
    }
    if (progress.done) break;
    await sleep(pollInterval);
  }

  // Scarica l'MP4 prodotto su un file temporaneo e leggine i byte.
  const dir = await mkdtemp(join(tmpdir(), 'pillola-lambda-'));
  const outPath = join(dir, 'out.mp4');
  try {
    await retryTransient(() => downloadMedia({ region, bucketName, renderId, outPath }));
    const bytes = await readFile(outPath);
    return { bytes: new Uint8Array(bytes), durationSec: durationFromSpec(input.spec, input.words) };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/**
 * Render su Lambda del video "slide + avatar". Gli asset (PNG slide, clip MP4)
 * NON sono negli inputProps: lo spec contiene solo URL presigned, che devono
 * restare validi per tutta la durata del render (TTL consigliato >= 1 h).
 */
/** Cache dei fotogrammi video per il render delle slide (vedi renderSlideVideoOnLambda). */
export const SLIDE_VIDEO_CACHE_BYTES = 1024 * 1024 * 1024;

export async function renderSlideVideoOnLambda(
  spec: SlideVideoSpec,
  opts: LambdaRenderOptions,
): Promise<RenderPillolaResult> {
  await ensureRemotionCredentials();
  const region = opts.region as AwsRegion;
  const timeline = slideVideoSegments(spec, spec.canvas.fps);
  const { renderId, bucketName } = await renderMediaOnLambda({
    region,
    functionName: opts.functionName,
    serveUrl: opts.serveUrl,
    composition: SLIDE_COMPOSITION_ID,
    inputProps: { spec },
    codec: 'h264',
    // Tetto alla cache dei fotogrammi video: senza, cresce fino a esaurire la memoria della Lambda
    // (errore "No frame found at position"). 1 GB basta per i video delle slide e la clip avatar.
    offthreadVideoCacheSizeInBytes: SLIDE_VIDEO_CACHE_BYTES,
  });

  const pollInterval = opts.pollIntervalMs ?? 2000;
  const deadline = Date.now() + (opts.timeoutMs ?? 30 * 60_000);
  for (;;) {
    if (Date.now() > deadline) throw new Error('Render Lambda: timeout');
    const progress = await progressWithRetry({ renderId, bucketName, functionName: opts.functionName, region });
    if (progress === null) {
      await sleep(pollInterval * 2);
      continue;
    }
    if (progress.fatalErrorEncountered) {
      throw new Error(`Render Lambda fallito: ${progress.errors?.[0]?.message ?? 'errore sconosciuto'}`);
    }
    if (progress.done) break;
    await sleep(pollInterval);
  }

  const dir = await mkdtemp(join(tmpdir(), 'slidevideo-lambda-'));
  const outPath = join(dir, 'out.mp4');
  try {
    await retryTransient(() => downloadMedia({ region, bucketName, renderId, outPath }));
    const bytes = await readFile(outPath);
    return { bytes: new Uint8Array(bytes), durationSec: timeline.totalSec };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}


/** Video da social su Lambda: la voce va negli inputProps come data URL, gli spezzoni come URL firmati nello spec. */
export async function renderSocialVideoOnLambda(
  input: { spec: SocialVideoSpec; audio?: Uint8Array; audioContentType?: string; words: WordMark[] },
  opts: LambdaRenderOptions,
): Promise<RenderPillolaResult> {
  await ensureRemotionCredentials();
  const region = opts.region as AwsRegion;
  const inputProps = { spec: input.spec, audioSrc: input.audio ? toDataUrl(input.audio, input.audioContentType ?? 'audio/mpeg') : undefined, words: input.words };
  const { renderId, bucketName } = await renderMediaOnLambda({
    region,
    functionName: opts.functionName,
    serveUrl: opts.serveUrl,
    composition: SOCIAL_VIDEO_ID,
    inputProps,
    codec: 'h264',
    offthreadVideoCacheSizeInBytes: SLIDE_VIDEO_CACHE_BYTES,
  });
  const pollInterval = opts.pollIntervalMs ?? 2000;
  const deadline = Date.now() + (opts.timeoutMs ?? 20 * 60_000);
  for (;;) {
    if (Date.now() > deadline) throw new Error('Render Lambda: timeout');
    const progress = await progressWithRetry({ renderId, bucketName, functionName: opts.functionName, region });
    if (progress === null) {
      await sleep(pollInterval * 2);
      continue;
    }
    if (progress.fatalErrorEncountered) throw new Error(`Render Lambda fallito: ${progress.errors?.[0]?.message ?? 'errore sconosciuto'}`);
    if (progress.done) break;
    await sleep(pollInterval);
  }
  const dir = await mkdtemp(join(tmpdir(), 'social-lambda-'));
  const outPath = join(dir, 'out.mp4');
  try {
    await retryTransient(() => downloadMedia({ region, bucketName, renderId, outPath }));
    const fps = input.spec.canvas.fps;
    return { bytes: new Uint8Array(await readFile(outPath)), durationSec: socialVideoTimeline(input.spec, input.words, fps).totalFrames / fps };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/** Tormentone su Lambda (serve un sito Remotion pubblicato con la composizione SocialJingle). */
export async function renderSocialJingleOnLambda(
  input: { spec: SocialJingleSpec; audio: Uint8Array; audioContentType?: string; words: WordMark[] },
  opts: LambdaRenderOptions,
): Promise<RenderPillolaResult> {
  await ensureRemotionCredentials();
  const region = opts.region as AwsRegion;
  const inputProps = { spec: input.spec, audioSrc: toDataUrl(input.audio, input.audioContentType ?? 'audio/mpeg'), words: input.words };
  const { renderId, bucketName } = await renderMediaOnLambda({
    region,
    functionName: opts.functionName,
    serveUrl: opts.serveUrl,
    composition: SOCIAL_JINGLE_ID,
    inputProps,
    codec: 'h264',
    crf: 18,
    offthreadVideoCacheSizeInBytes: SLIDE_VIDEO_CACHE_BYTES,
  });
  const pollInterval = opts.pollIntervalMs ?? 2000;
  const deadline = Date.now() + (opts.timeoutMs ?? 20 * 60_000);
  for (;;) {
    if (Date.now() > deadline) throw new Error('Render Lambda: timeout');
    const progress = await progressWithRetry({ renderId, bucketName, functionName: opts.functionName, region });
    if (progress === null) {
      await sleep(pollInterval * 2);
      continue;
    }
    if (progress.fatalErrorEncountered) throw new Error(`Render Lambda fallito: ${progress.errors?.[0]?.message ?? 'errore sconosciuto'}`);
    if (progress.done) break;
    await sleep(pollInterval);
  }
  const dir = await mkdtemp(join(tmpdir(), 'jingle-lambda-'));
  const outPath = join(dir, 'out.mp4');
  try {
    await retryTransient(() => downloadMedia({ region, bucketName, renderId, outPath }));
    const fps = input.spec.canvas.fps;
    return { bytes: new Uint8Array(await readFile(outPath)), durationSec: socialJingleTimeline(input.spec, fps).totalFrames / fps };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/** Copertina social su Lambda: still privato, poi scaricato con URL firmato. */
export async function renderSocialCoverOnLambda(
  props: SocialCoverProps,
  opts: LambdaRenderOptions,
): Promise<{ bytes: Uint8Array; contentType: string }> {
  await ensureRemotionCredentials();
  const region = opts.region as AwsRegion;
  const { bucketName, renderId } = await renderStillOnLambda({
    region,
    functionName: opts.functionName,
    serveUrl: opts.serveUrl,
    composition: SOCIAL_COVER_ID,
    inputProps: props as unknown as Record<string, unknown>,
    imageFormat: 'jpeg',
    jpegQuality: 88,
    privacy: 'private',
  });
  const url = await presignUrl({ region, bucketName, objectKey: `renders/${renderId}/out.jpeg`, expiresInSeconds: 300 });
  if (!url) throw new Error('Copertina Lambda: URL non disponibile');
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Copertina Lambda: download fallito (${res.status})`);
  return { bytes: new Uint8Array(await res.arrayBuffer()), contentType: 'image/jpeg' };
}
/**
 * Durata del video calcolata dallo spec + word-timings (stessa logica del
 * renderer): robusta e type-safe, senza dipendere dai campi interni del
 * progress di Lambda.
 */
function durationFromSpec(spec: VideoSpec, words: WordMark[]): number {
  const fps = spec.canvas.fps;
  const bounds = computeAllSceneBounds(spec.scenes, words, fps);
  const end = bounds.length ? bounds[bounds.length - 1]!.endFrame : fps;
  return Math.max(1, end) / fps;
}

function toDataUrl(bytes: Uint8Array, contentType: string): string {
  const b64 = Buffer.from(bytes).toString('base64');
  return `data:${contentType};base64,${b64}`;
}


/** Errori di lettura dello stato che passano da soli (rete, throttling): si tollerano alcuni di fila, poi si fallisce. */
const MAX_CONSECUTIVE_POLL_ERRORS = 6;
let consecutivePollErrors = 0;
async function progressWithRetry(
  args: Parameters<typeof getRenderProgress>[0],
): Promise<Awaited<ReturnType<typeof getRenderProgress>> | null> {
  try {
    const p = await getRenderProgress(args);
    consecutivePollErrors = 0;
    return p;
  } catch (err) {
    consecutivePollErrors += 1;
    if (consecutivePollErrors >= MAX_CONSECUTIVE_POLL_ERRORS) {
      consecutivePollErrors = 0;
      throw err;
    }
    return null;
  }
}

/** Ripete un'operazione che può fallire per un problema passeggero (fino a 3 volte, con attesa crescente). */
async function retryTransient<T>(fn: () => Promise<T>): Promise<T> {
  let last: unknown;
  for (let i = 0; i < 3; i++) {
    try {
      return await fn();
    } catch (err) {
      last = err;
      await sleep(1500 * (i + 1));
    }
  }
  throw last;
}
function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
