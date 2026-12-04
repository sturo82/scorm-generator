import { Buffer } from 'node:buffer';
import { z } from 'zod';
import type { SocialMaster, SocialScene, SocialShout, WordMark } from '@scorm/contracts';
import { SOCIAL_MAX_SCENES } from '@scorm/contracts';
import { MIX_RATE, decodeToPcm, masterToMp3, mixPcm, trimSilence, type MixTrack } from '../podcasts/podcast-mix.js';

/**
 * Tormentone («jingle»): copione a botta e risposta, voce a clip (frasi con i tempi parola per parola, urli con
 * ElevenLabs v3 e il tag dell'intensità), colpo e whoosh sotto ogni urlo, montaggio e tempi delle scene.
 */

// --- Copione ----------------------------------------------------------------------------------------------------

const LineOut = z.object({
  text: z.string(),
  onScreen: z.string().default(''),
  emphasis: z.array(z.string()).default([]),
  visual: z.string().default(''),
});
export const JingleOut = z.object({
  hook: z.string(),
  problems: z.array(LineOut),
  payoff: z.array(LineOut).default([]),
  spoken: z.string().default(''),
  cta: z.string().default(''),
  ctaButton: z.string().default(''),
});
export type JingleOut = z.infer<typeof JingleOut>;

/**
 * Sfondi d'impatto degli urli, sempre più esplosivi (intensità 1-4). Il colore d'accento del brand si aggiunge al
 * momento di generare. In inglese: vanno al modello di immagini così come sono.
 */
export const SHOUT_VISUALS: Record<number, string> = {
  1: 'luxury dark product launch stage, glossy black reflective floor, a single intense spotlight beam from above hitting the empty center, thin haze, cinematic',
  2: 'premium dark studio with concentric neon light rings around an empty glowing center, volumetric fog, mirror reflections, high-end tech keynote, cinematic',
  3: 'explosive burst of light from an empty center, glossy 3D glass shards and particles flying outward toward the camera, intense volumetric light rays, black background, cinematic high-end',
  4: 'epic stadium-scale light explosion shockwave radiating from an empty center, thousands of glowing particles and confetti, concert laser beams, euphoric celebration, cinematic, ultra high-end',
};

/** Prompt completo dello sfondo di un urlo, nel colore d'accento del brand. */
export function shoutImagePrompt(visual: string, accent: string): string {
  return (
    `${visual}, dominant ${accent} colored light and glow, premium commercial photography, award-winning advertising visual, ultra detailed, sharp, ` +
    'rich deep blacks, symmetric composition, large empty dark space in the exact center, vertical framing, no text, no letters, no logos, no people'
  );
}

/** Intensità di `n` urli, da 1 a 4 (l'ultimo sempre 4). */
export function shoutLevels(n: number): number[] {
  if (n <= 1) return [4];
  return Array.from({ length: n }, (_, k) => Math.max(1, Math.min(4, Math.round(1 + (3 * k) / (n - 1)))));
}

/** Copione del tormentone: problema, urlo, problema, urlo… risposta, urlo finale. */
export function buildJingleMaster(out: JingleOut, shout: SocialShout): SocialMaster {
  const problems = out.problems.filter((p) => p.text.trim()).slice(0, 4);
  if (problems.length === 0) problems.push({ text: out.hook, onScreen: '', emphasis: [], visual: '' });
  const payoff = out.payoff.filter((p) => p.text.trim()).slice(0, 2);
  // Un urlo dopo ogni problema, più quello finale dopo la risposta (se c'è).
  const levels = shoutLevels(problems.length + (payoff.length ? 1 : 0));
  const scenes: SocialScene[] = [];
  let n = 0;
  const line = (l: z.infer<typeof LineOut>): SocialScene => {
    const text = l.text.trim().slice(0, 600);
    const said = new Set(text.toLowerCase().split(/[^\p{L}\p{N}]+/u));
    return {
      id: `s${++n}`,
      text,
      visual: l.visual.trim().slice(0, 400),
      onScreen: l.onScreen.trim().toUpperCase().slice(0, 60),
      emphasis: l.emphasis.map((e) => e.trim()).filter((e) => e && e.toLowerCase().split(/\s+/).every((w) => said.has(w.replace(/[^\p{L}\p{N}]+/gu, '')))).slice(0, 4),
      media: 'illustration',
      stockQuery: '',
      shout: false,
      intensity: 1,
    };
  };
  const shoutScene = (k: number): SocialScene => ({
    id: `s${++n}`,
    text: shout.text,
    // Il numero rende diversa l'immagine di urli con la stessa intensità.
    visual: `${SHOUT_VISUALS[levels[k]!]!} (${k + 1})`,
    onScreen: '',
    emphasis: [],
    media: 'illustration',
    stockQuery: '',
    shout: true,
    intensity: levels[k]!,
  });
  problems.forEach((p, i) => {
    scenes.push(line(p));
    scenes.push(shoutScene(i));
  });
  if (payoff.length) {
    for (const p of payoff) scenes.push(line(p));
    scenes.push(shoutScene(problems.length));
  }
  return {
    hook: (out.hook.trim() || problems[0]!.text).slice(0, 200),
    scenes: scenes.slice(0, SOCIAL_MAX_SCENES),
    cta: out.cta.trim().slice(0, 200),
    shout: { text: shout.text, spoken: (out.spoken.trim() || shout.spoken || shout.text).slice(0, 60) },
    ctaButton: out.ctaButton.trim().slice(0, 40),
    ctaUrl: '',
  };
}

/** Testo che legge ElevenLabs v3 per un urlo: tag dell'emozione e scrittura sempre più «gridata». */
export function shoutTtsText(spoken: string, level: number): string {
  const s = spoken.trim().replace(/[!?.]+$/, '');
  switch (level) {
    case 1:
      return `[confident] ${s}!`;
    case 2:
      return `[excited] ${s}!`;
    case 3:
      return `[excited] ${s.toUpperCase()}!`;
    default: {
      const parts = s.toUpperCase().split(/\s+/);
      return `[shouting] ${parts.length > 1 ? `${parts.slice(0, -1).join(' ')}... ${parts[parts.length - 1]}` : parts[0]}!!!`;
    }
  }
}

/** Testo letto dalla voce per l'impronta della voce (urli compresi: cambiando pronuncia o intensità la voce si rifà). */
export function jingleVoiceKey(master: SocialMaster): string {
  return master.scenes.map((s) => (s.shout ? `#${s.intensity}:${master.shout?.spoken || s.text}` : s.text)).join('|');
}

/** Caratteri letti, divisi per motore (per preventivo e addebito). */
export function jingleChars(master: SocialMaster): { lines: number; shouts: number } {
  let lines = 0;
  let shouts = 0;
  for (const s of master.scenes) {
    if (s.shout) shouts += shoutTtsText(master.shout?.spoken || s.text, s.intensity).length;
    else lines += s.text.length;
  }
  return { lines, shouts };
}

// --- Montaggio dell'audio -----------------------------------------------------------------------------------------

export interface JingleClip {
  shout: boolean;
  intensity: number;
  /** MP3 della clip. */
  bytes: Uint8Array;
  /** Parole mostrate (testo della scena). */
  text: string;
  /** Tempi della voce relativi alla clip (solo frasi). */
  marks: WordMark[];
}

const GAP_MS = { normal: 220, beforeShout: 140, afterShout: 160 };
const LEAD_MS = 120;
const TAIL_MS = 350;
const SHOUT_PEAK = [0.82, 0.9, 0.96, 1.0];
const LINE_PEAK = 0.72;

const tokensOf = (text: string): string[] => text.split(/\s+/).filter(Boolean);

/**
 * Un tempo per ogni parola del testo. Se la voce ne dà tanti quanti, si tengono i suoi (con le parole del testo,
 * punteggiatura compresa); altrimenti si distribuiscono le parole sulla durata parlata, in proporzione alla lunghezza.
 */
export function fitMarks(text: string, marks: WordMark[], fallback: { startMs: number; endMs: number }): WordMark[] {
  const tokens = tokensOf(text);
  if (tokens.length === 0) return [];
  if (marks.length === tokens.length) return marks.map((m, i) => ({ ...m, word: tokens[i]! }));
  const start = marks.length ? marks[0]!.startMs : fallback.startMs;
  const end = marks.length ? marks[marks.length - 1]!.endMs : fallback.endMs;
  const weights = tokens.map((t) => Math.max(1, t.replace(/[^\p{L}\p{N}]/gu, '').length));
  const total = weights.reduce((a, b) => a + b, 0);
  const span = Math.max(tokens.length * 80, end - start);
  let acc = 0;
  return tokens.map((word, i) => {
    const a = start + (acc / total) * span;
    acc += weights[i]!;
    return { word, startMs: Math.round(a), endMs: Math.round(start + (acc / total) * span - 30) };
  });
}

function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Colpo secco: «boom» che scende di tono più uno schiocco iniziale. */
export function hitSfx(durSec: number, amp: number, seed = 12345): Int16Array {
  const n = Math.round(MIX_RATE * durSec);
  const out = new Int16Array(n);
  const rnd = rng(seed);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / MIX_RATE;
    phase += (2 * Math.PI * (42 + 120 * Math.exp(-t * 20))) / MIX_RATE;
    const v = amp * (Math.sin(phase) * Math.exp(-t * (3 / durSec + 3)) + (rnd() * 2 - 1) * 0.35 * Math.exp(-t * 90));
    out[i] = Math.round(Math.max(-1, Math.min(1, v)) * 32767);
  }
  return out;
}

/** Whoosh: rumore filtrato che si apre e sale fino al colpo. */
export function whooshSfx(durSec: number, amp: number, seed = 987654): Int16Array {
  const n = Math.round(MIX_RATE * durSec);
  const out = new Int16Array(n);
  const rnd = rng(seed);
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n;
    lp += (0.02 + 0.55 * u * u) * (rnd() * 2 - 1 - lp);
    const v = amp * lp * Math.pow(u, 1.6) * (u > 0.94 ? (1 - u) / 0.06 : 1) * 2.2;
    out[i] = Math.round(Math.max(-1, Math.min(1, v)) * 32767);
  }
  return out;
}

function peakGain(pcm: Int16Array, target: number): number {
  let m = 0;
  for (let i = 0; i < pcm.length; i++) m = Math.max(m, Math.abs(pcm[i]!));
  return m > 0 ? (target * 32767) / m : 1;
}

/**
 * Monta le clip in un MP3 (volume normalizzato) e restituisce i tempi di tutte le parole (urli compresi, una parola
 * per parola del testo) e la fine del parlato. Serve ffmpeg.
 */
export async function assembleJingle(clips: JingleClip[]): Promise<{ mp3: Buffer; words: WordMark[]; speechEndMs: number; durationSec: number }> {
  const tracks: MixTrack[] = [];
  const words: WordMark[] = [];
  let t = LEAD_MS;
  for (const [i, c] of clips.entries()) {
    const prev = clips[i - 1];
    if (prev) t += c.shout ? GAP_MS.beforeShout : prev.shout ? GAP_MS.afterShout : GAP_MS.normal;
    const full = await decodeToPcm(c.bytes);
    const pcm = trimSilence(full, 15, 40);
    const trimmedMs = ((pcm.byteOffset - full.byteOffset) / 2 / MIX_RATE) * 1000;
    const durMs = (pcm.length / MIX_RATE) * 1000;
    if (c.shout) {
      const lvl = Math.max(1, Math.min(4, c.intensity));
      const hit = [0.55, 0.7, 0.85, 1.0][lvl - 1]!;
      tracks.push({ pcm, startMs: t, gain: peakGain(pcm, SHOUT_PEAK[lvl - 1]!) });
      const whoosh = whooshSfx(lvl === 4 ? 0.55 : 0.32, 0.5 * hit, 987654 + i);
      tracks.push({ pcm: whoosh, startMs: Math.max(0, t - (whoosh.length / MIX_RATE) * 1000 + 30), gain: 1 });
      tracks.push({ pcm: hitSfx(lvl === 4 ? 1.0 : 0.5, 0.75 * hit, 12345 + i), startMs: Math.max(0, t - 10), gain: 1 });
      words.push(...fitMarks(c.text, [], { startMs: t, endMs: t + durMs }));
    } else {
      tracks.push({ pcm, startMs: t, gain: peakGain(pcm, LINE_PEAK) });
      const shifted = c.marks.map((m) => ({ word: m.word, startMs: Math.max(0, Math.round(m.startMs - trimmedMs + t)), endMs: Math.max(0, Math.round(m.endMs - trimmedMs + t)) }));
      words.push(...fitMarks(c.text, shifted, { startMs: t, endMs: t + durMs }));
    }
    t += durMs;
  }
  const speechEndMs = Math.round(t + TAIL_MS);
  // Un colpo più leggero all'arrivo della chiusura col pulsante.
  tracks.push({ pcm: hitSfx(0.5, 0.45, 777), startMs: speechEndMs, gain: 1 });
  const totalMs = speechEndMs + 3400;
  const mp3 = await masterToMp3(mixPcm(tracks, totalMs, false));
  return { mp3, words, speechEndMs, durationSec: totalMs / 1000 };
}

/**
 * Inizio e fine (ms) di ogni scena dai tempi delle parole: ogni scena ha tante parole quante quelle del suo testo
 * (lo garantisce `assembleJingle`). Una scena comincia alla sua prima parola e finisce dove comincia la successiva.
 */
export function jingleSceneTimes(master: SocialMaster, words: WordMark[], speechEndMs: number): Array<{ startMs: number; endMs: number }> {
  const out: Array<{ startMs: number; endMs: number }> = [];
  let k = 0;
  for (const s of master.scenes) {
    const n = Math.max(1, tokensOf(s.text).length);
    const w = words[Math.min(k, Math.max(0, words.length - 1))];
    // L'urlo parte qualche istante prima della voce: lo stacco visivo cade sul colpo.
    out.push({ startMs: Math.max(0, (w?.startMs ?? 0) - (s.shout ? 40 : 0)), endMs: speechEndMs });
    k += n;
  }
  for (let i = 0; i < out.length - 1; i++) out[i]!.endMs = Math.max(out[i]!.startMs + 1, out[i + 1]!.startMs);
  if (out[0]) out[0].startMs = 0;
  return out;
}

/** Parole delle sole frasi (i sottotitoli non mostrano gli urli: c'è il logo). */
export function lineWords(master: SocialMaster, words: WordMark[]): WordMark[] {
  const out: WordMark[] = [];
  let k = 0;
  for (const s of master.scenes) {
    const n = Math.max(1, tokensOf(s.text).length);
    if (!s.shout) out.push(...words.slice(k, k + n));
    k += n;
  }
  return out;
}
