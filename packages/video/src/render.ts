import { Buffer } from 'node:buffer';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bundle } from '@remotion/bundler';
import { makeCancelSignal, renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import type { SlideVideoSpec, SocialJingleSpec, SocialVideoSpec, VideoSpec, WordMark } from '@scorm/contracts';
import { COMPOSITION_ID, SLIDE_COMPOSITION_ID, SOCIAL_COVER_ID, SOCIAL_JINGLE_ID, SOCIAL_VIDEO_ID } from './Root.js';
import type { SocialCoverProps } from './components/SocialCover.js';


/** Tempo massimo di un render in-process: un Chromium bloccato non deve tenere il lavoro «in corso» per sempre. */
const RENDER_TIMEOUT_MS = 20 * 60_000;
/** Esegue un render con un tempo massimo; allo scadere lo annulla e fallisce con un errore chiaro. */
async function withRenderTimeout<T>(run: (cancelSignal: ReturnType<typeof makeCancelSignal>['cancelSignal']) => Promise<T>): Promise<T> {
  const { cancelSignal, cancel } = makeCancelSignal();
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      cancel();
      reject(new Error('Render in-process: timeout'));
    }, RENDER_TIMEOUT_MS);
  });
  try {
    return await Promise.race([run(cancelSignal), timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
export interface RenderPillolaInput {
  spec: VideoSpec;
  audio: Uint8Array;
  audioContentType: string;
  words: WordMark[];
}

export interface RenderPillolaResult {
  bytes: Uint8Array;
  durationSec: number;
}

/**
 * Rende un VideoSpec in un MP4 (h264) via Remotion headless (Chromium) + FFmpeg.
 * Scrive l'audio e l'output su file temporanei, poi legge i byte dell'MP4 e
 * pulisce. Il bundle della composizione è calcolato una volta e riusato.
 *
 * NB: dipende da Chromium nell'ambiente (vedi @remotion/renderer). Pesante:
 * va eseguito fuori dal thread principale (worker/coda) in produzione.
 */
export async function renderPillola(input: RenderPillolaInput): Promise<RenderPillolaResult> {
  const serveUrl = await getBundle();
  const dir = await mkdtemp(join(tmpdir(), 'pillola-'));
  const ext = input.audioContentType.includes('wav') ? 'wav' : 'mp3';
  const audioPath = join(dir, `voiceover.${ext}`);
  const outPath = join(dir, 'out.mp4');
  try {
    await writeFile(audioPath, Buffer.from(input.audio));
    const inputProps = {
      spec: input.spec,
      // Data URL: il renderer non accetta percorsi file://.
      audioSrc: `data:${input.audioContentType};base64,${Buffer.from(input.audio).toString('base64')}`,
      words: input.words,
    };
    const composition = await selectComposition({ serveUrl, id: COMPOSITION_ID, inputProps });
    await withRenderTimeout((cancelSignal) =>
      renderMedia({
        composition,
        serveUrl,
        codec: 'h264',
        outputLocation: outPath,
        inputProps,
        cancelSignal,
      }),
    );
    const bytes = await readFile(outPath);
    const durationSec = composition.durationInFrames / composition.fps;
    return { bytes: new Uint8Array(bytes), durationSec };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export interface RenderSlideVideoResult {
  bytes: Uint8Array;
  durationSec: number;
}

/**
 * Rende uno SlideVideoSpec (slide + clip avatar via URL http/https) in MP4 h264,
 * in-process. Usato per verifiche locali e come fallback senza Lambda.
 */
export async function renderSlideVideo(spec: SlideVideoSpec): Promise<RenderSlideVideoResult> {
  const serveUrl = await getBundle();
  const dir = await mkdtemp(join(tmpdir(), 'slidevideo-'));
  const outPath = join(dir, 'out.mp4');
  try {
    const inputProps = { spec };
    const composition = await selectComposition({ serveUrl, id: SLIDE_COMPOSITION_ID, inputProps });
    await withRenderTimeout((cancelSignal) => renderMedia({ composition, serveUrl, codec: 'h264', outputLocation: outPath, inputProps, cancelSignal }));
    const bytes = await readFile(outPath);
    return { bytes: new Uint8Array(bytes), durationSec: composition.durationInFrames / composition.fps };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/** Video da social (vedi SocialVideo) in MP4, in-process. L'audio è la voce, oppure quello del presentatore. */
export async function renderSocialVideo(input: { spec: SocialVideoSpec; audio?: Uint8Array; audioContentType?: string; words: WordMark[] }): Promise<RenderPillolaResult> {
  const serveUrl = await getBundle();
  const dir = await mkdtemp(join(tmpdir(), 'social-'));
  const outPath = join(dir, 'out.mp4');
  try {
    // L'audio va come data URL: il renderer scarica solo indirizzi http(s) o data.
    const audioSrc = input.audio ? `data:${input.audioContentType ?? 'audio/mpeg'};base64,${Buffer.from(input.audio).toString('base64')}` : undefined;
    const inputProps = { spec: input.spec, audioSrc, words: input.words };
    const composition = await selectComposition({ serveUrl, id: SOCIAL_VIDEO_ID, inputProps });
    await withRenderTimeout((cancelSignal) => renderMedia({ composition, serveUrl, codec: 'h264', outputLocation: outPath, inputProps, cancelSignal }));
    return { bytes: new Uint8Array(await readFile(outPath)), durationSec: composition.durationInFrames / composition.fps };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/** Tormentone (vedi SocialJingle) in MP4, in-process. */
export async function renderSocialJingle(input: { spec: SocialJingleSpec; audio: Uint8Array; audioContentType?: string; words: WordMark[] }): Promise<RenderPillolaResult> {
  const serveUrl = await getBundle();
  const dir = await mkdtemp(join(tmpdir(), 'jingle-'));
  const outPath = join(dir, 'out.mp4');
  try {
    const audioSrc = `data:${input.audioContentType ?? 'audio/mpeg'};base64,${Buffer.from(input.audio).toString('base64')}`;
    const inputProps = { spec: input.spec, audioSrc, words: input.words };
    const composition = await selectComposition({ serveUrl, id: SOCIAL_JINGLE_ID, inputProps });
    await withRenderTimeout((cancelSignal) => renderMedia({ composition, serveUrl, codec: 'h264', crf: 18, outputLocation: outPath, inputProps, cancelSignal }));
    return { bytes: new Uint8Array(await readFile(outPath)), durationSec: composition.durationInFrames / composition.fps };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/** Copertina social (un fotogramma) in JPEG, in-process. */
export async function renderSocialCover(props: SocialCoverProps): Promise<{ bytes: Uint8Array; contentType: string }> {
  const serveUrl = await getBundle();
  const dir = await mkdtemp(join(tmpdir(), 'cover-'));
  const outPath = join(dir, 'cover.jpg');
  try {
    const inputProps = props as unknown as Record<string, unknown>;
    const composition = await selectComposition({ serveUrl, id: SOCIAL_COVER_ID, inputProps });
    await renderStill({ composition, serveUrl, output: outPath, inputProps, imageFormat: 'jpeg', jpegQuality: 88 });
    return { bytes: new Uint8Array(await readFile(outPath)), contentType: 'image/jpeg' };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/** Bundle della composizione Remotion, calcolato una sola volta (cache modulo). */
let bundlePromise: Promise<string> | null = null;
function getBundle(): Promise<string> {
  if (!bundlePromise) {
    bundlePromise = bundle({
      entryPoint: new URL('./remotion-entry.js', import.meta.url).pathname,
    });
  }
  return bundlePromise;
}
