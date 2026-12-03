import type { WordMark } from '@scorm/contracts';

/**
 * Indici di parola (0-based, `end` esclusivo) di ogni scena sul voiceover globale. Le parole del
 * sintetizzatore possono non coincidere con quelle separate da spazi (numeri, apostrofi): si
 * distribuiscono in proporzione, coprendo sempre tutte le parole senza buchi.
 */
export function sceneWordRanges(texts: string[], markCount: number): Array<{ start: number; end: number }> {
  const counts = texts.map((t) => Math.max(1, t.split(/\s+/).filter(Boolean).length));
  const total = counts.reduce((a, b) => a + b, 0);
  const n = Math.max(markCount, texts.length);
  const out: Array<{ start: number; end: number }> = [];
  let acc = 0;
  let prev = 0;
  for (let i = 0; i < texts.length; i++) {
    acc += counts[i]!;
    const end = i === texts.length - 1 ? n : Math.min(n - (texts.length - 1 - i), Math.max(prev + 1, Math.round((acc / total) * n)));
    out.push({ start: prev, end });
    prev = end;
  }
  return out;
}

const pad = (n: number, w = 2): string => String(Math.floor(n)).padStart(w, '0');
function stamp(ms: number): string {
  const t = Math.max(0, Math.round(ms));
  return `${pad(t / 3_600_000)}:${pad((t / 60_000) % 60)}:${pad((t / 1000) % 60)},${pad(t % 1000, 3)}`;
}

/** Sottotitoli SRT dai tempi parola per parola: righe brevi, a capo sulla punteggiatura. */
export function buildSrt(marks: WordMark[], maxWords = 6, maxMs = 2800): string {
  const cues: Array<{ start: number; end: number; text: string }> = [];
  let cur: WordMark[] = [];
  const flush = (): void => {
    if (cur.length === 0) return;
    cues.push({ start: cur[0]!.startMs, end: cur[cur.length - 1]!.endMs, text: cur.map((w) => w.word).join(' ') });
    cur = [];
  };
  for (const m of marks) {
    cur.push(m);
    const long = m.endMs - cur[0]!.startMs >= maxMs;
    if (cur.length >= maxWords || long || /[.!?;:]$/.test(m.word)) flush();
  }
  flush();
  return cues.map((c, i) => `${i + 1}\n${stamp(c.start)} --> ${stamp(Math.max(c.end, c.start + 300))}\n${c.text}\n`).join('\n');
}
