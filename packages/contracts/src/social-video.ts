import { z } from 'zod';
import type { WordMark } from './video-spec.js';

/**
 * Video verticale «da social» (Reels, TikTok, Shorts, LinkedIn): gancio a tutto schermo nei primi istanti,
 * battute rapide con un'immagine o uno spezzone ciascuna, sottotitoli grandi a 1-3 parole con le parole chiave
 * colorate, una frase forte a schermo per battuta, barra di avanzamento e chiusura con l'invito all'azione.
 * È diverso dal video delle pillole (spiegazione a scene lente con il karaoke in basso).
 */
export const SocialBeatMedia = z.object({
  kind: z.enum(['image', 'video']),
  /** Indirizzo del file (data URL per le immagini, URL firmato per gli spezzoni video). */
  src: z.string().min(1),
  /** Secondo da cui far partire lo spezzone. */
  startSec: z.number().nonnegative().default(0),
});
export type SocialBeatMedia = z.infer<typeof SocialBeatMedia>;

export const SocialVideoBeat = z.object({
  id: z.string().min(1),
  /** Parole del parlato coperte dalla battuta (indici, `end` escluso). */
  wordRange: z.object({ start: z.number().int().nonnegative(), end: z.number().int().positive() }),
  /** Frase forte a schermo (2-5 parole), diversa dal sottotitolo. */
  onScreen: z.string().max(60).default(''),
  /** Parole da colorare nei sottotitoli (le parole chiave della battuta). */
  emphasis: z.array(z.string()).max(6).default([]),
  media: SocialBeatMedia.optional(),
  /** Battuta in cui si vede il presentatore a tutto schermo (se c'è un presentatore). */
  presenter: z.boolean().default(false),
});
export type SocialVideoBeat = z.infer<typeof SocialVideoBeat>;

export const SocialVideoBrand = z.object({
  name: z.string().max(80),
  /** Colore del testo sopra il colore principale (scheda iniziale e chiusura). */
  onPrimary: z.string().default('#ffffff'),
  /** Colore del testo sopra il colore d'accento (frase a schermo, parola detta). */
  onAccent: z.string().default('#111111'),
  /** Logo adatto al colore principale (scheda iniziale e chiusura). */
  logoSrc: z.string().optional(),
  /** Il logo non si legge sul colore principale: va su una targhetta bianca. */
  logoPlate: z.boolean().default(false),
  /** Logo adatto a stare sopra le immagini del video. */
  watermarkSrc: z.string().optional(),
  watermarkPlate: z.boolean().default(false),
});
export type SocialVideoBrand = z.infer<typeof SocialVideoBrand>;

export const SocialVideoSpec = z.object({
  version: z.literal(1),
  canvas: z.object({ width: z.number().int().positive(), height: z.number().int().positive(), fps: z.number().int().positive().max(60).default(30) }),
  /** Colore principale e colore d'accento (parole chiave, frasi a schermo, barra). */
  palette: z.tuple([z.string(), z.string()]),
  /** Gancio mostrato a tutto schermo nei primi istanti. */
  hook: z.string().max(120),
  beats: z.array(SocialVideoBeat).min(1).max(12),
  /** Chiusura: invito all'azione e riga piccola sopra (es. il nome del filone o del brand). */
  cta: z.object({ text: z.string().max(120), kicker: z.string().max(60).default('') }).optional(),
  /** Identità del brand: colori del testo e logo (URL firmati). Senza brand il video usa i colori di base. */
  brand: SocialVideoBrand.optional(),
  /** Scheda iniziale di brand (colore e logo) prima del gancio: sposta tutto il video di `introMs`. */
  intro: z.boolean().default(false),
  /** Logo piccolo in alto a sinistra durante il video (non nella scheda iniziale e nella chiusura, che hanno già il logo grande). */
  watermark: z.boolean().default(false),
  /** Video del presentatore (avatar): se c'è, la sua voce è l'audio del video. */
  presenterSrc: z.string().optional(),
});
export type SocialVideoSpec = z.infer<typeof SocialVideoSpec>;

/** Durate fisse della composizione (ms). */
export const SOCIAL_VIDEO_TIMING = {
  /** Il gancio resta a tutto schermo per questo tempo. */
  hookMs: 1600,
  /** Scheda iniziale di brand (solo se attiva). */
  introMs: 1000,
  /** Pausa dopo l'ultima parola prima della chiusura. */
  tailMs: 350,
  /** Durata della chiusura con l'invito all'azione. */
  ctaMs: 2400,
} as const;

export interface SocialBeatBounds {
  startFrame: number;
  endFrame: number;
}

/**
 * Inizio e fine (in frame) di ogni battuta e durata totale. Una battuta comincia quando la voce ne dice la prima
 * parola (la prima battuta da 0) e finisce dove comincia la successiva: lo stacco cade sempre sul parlato.
 */
export function socialVideoTimeline(spec: SocialVideoSpec, words: WordMark[], fps: number): { beats: SocialBeatBounds[]; speechEndFrame: number; totalFrames: number; introFrames: number } {
  const msToFrame = (ms: number): number => Math.max(0, Math.round((ms / 1000) * fps));
  const introFrames = spec.intro ? msToFrame(SOCIAL_VIDEO_TIMING.introMs) : 0;
  const lastWordEnd = words.length ? words[words.length - 1]!.endMs : 1000;
  const speechEndFrame = msToFrame(lastWordEnd + SOCIAL_VIDEO_TIMING.tailMs);
  const starts = spec.beats.map((b, i) => {
    if (i === 0) return 0;
    const w = words[Math.min(b.wordRange.start, Math.max(0, words.length - 1))];
    return w ? msToFrame(w.startMs) : 0;
  });
  // Inizi crescenti (difesa contro tempi strani): ogni battuta dura almeno mezzo secondo.
  for (let i = 1; i < starts.length; i++) starts[i] = Math.max(starts[i]!, starts[i - 1]! + Math.round(fps / 2));
  const beats = starts.map((s, i) => ({ startFrame: s, endFrame: i < starts.length - 1 ? starts[i + 1]! : Math.max(s + 1, speechEndFrame) }));
  const totalFrames = introFrames + Math.max(beats[beats.length - 1]!.endFrame, speechEndFrame) + (spec.cta ? msToFrame(SOCIAL_VIDEO_TIMING.ctaMs) : 0);
  // Gli istanti delle battute e della voce sono relativi all'inizio del parlato; la scheda iniziale li sposta in avanti di `introFrames`.
  return { beats, speechEndFrame: Math.max(speechEndFrame, beats[beats.length - 1]!.endFrame), totalFrames, introFrames };
}

/**
 * Tormentone: battute (frase con immagine, frase a schermo e sottotitoli) e urli (immagine d'impatto e logo a
 * schiaffo, intensità 1-4). I tempi sono in millisecondi dall'inizio dell'audio.
 */
export const SocialJingleSegment = z.object({
  kind: z.enum(['line', 'shout']),
  startMs: z.number().nonnegative(),
  endMs: z.number().nonnegative(),
  media: SocialBeatMedia.optional(),
  onScreen: z.string().max(60).default(''),
  emphasis: z.array(z.string()).max(6).default([]),
  level: z.number().int().min(1).max(4).default(1),
});
export type SocialJingleSegment = z.infer<typeof SocialJingleSegment>;

export const SocialJingleSpec = z.object({
  version: z.literal(1),
  canvas: z.object({ width: z.number().int().positive(), height: z.number().int().positive(), fps: z.number().int().positive().max(60).default(30) }),
  palette: z.tuple([z.string(), z.string()]),
  brand: SocialVideoBrand.optional(),
  /** Testo dell'urlo: compare al posto del logo se il brand non ha un logo. */
  shoutText: z.string().max(40),
  hook: z.string().max(120),
  segments: z.array(SocialJingleSegment).min(1).max(16),
  /** Fine del parlato (ms): da qui parte la chiusura. */
  speechEndMs: z.number().nonnegative(),
  cta: z.object({ line: z.string().max(200).default(''), button: z.string().max(40).default(''), url: z.string().max(120).default('') }),
  /** Firma «Creato con K.Coach» nella chiusura. */
  madeWith: z.boolean().default(true),
});
export type SocialJingleSpec = z.infer<typeof SocialJingleSpec>;

export const SOCIAL_JINGLE_TIMING = {
  /** Il gancio resta a tutto schermo per questo tempo. */
  hookMs: 1600,
  /** Durata della chiusura con logo, pulsante e indirizzo. */
  endMs: 3200,
} as const;

/** Durata del tormentone in frame: parlato più chiusura. */
export function socialJingleTimeline(spec: SocialJingleSpec, fps: number): { speechEndFrame: number; totalFrames: number } {
  const speechEndFrame = Math.max(1, Math.round((spec.speechEndMs / 1000) * fps));
  return { speechEndFrame, totalFrames: speechEndFrame + Math.round((SOCIAL_JINGLE_TIMING.endMs / 1000) * fps) };
}

/**
 * I tempi parola per parola della voce non hanno la punteggiatura: se le parole del testo e quelle della voce sono
 * tante quante, si mostrano quelle del testo (con virgole e punti), così i sottotitoli vanno a capo sulle frasi.
 */
export function alignWordsToText(marks: WordMark[], text: string): WordMark[] {
  const tokens = text.split(/\s+/).filter(Boolean);
  if (tokens.length !== marks.length) return marks;
  return marks.map((m, i) => ({ ...m, word: tokens[i]! }));
}
