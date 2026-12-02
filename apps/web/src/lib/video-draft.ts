/**
 * Bozza di un video con avatar: materiale già caricato ma generazione non avviata. Si ricorda nel
 * browser così, riaprendo «Crea → Video con avatar», si può riprendere senza ricaricare tutto.
 * Una sola bozza alla volta (l'ultima).
 */
export interface VideoDraft {
  importId: string;
  /** "library" oppure l'id del corso creato per questo video. */
  courseId: string;
  where: 'library' | 'course';
  title: string;
  language: string;
  kind: 'slides' | 'videos';
  savedAt: string;
}
const KEY = 'video-draft';
export function getVideoDraft(): VideoDraft | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as VideoDraft) : null;
  } catch {
    return null;
  }
}
export function saveVideoDraft(d: Omit<VideoDraft, 'savedAt'>): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ ...d, savedAt: new Date().toISOString() } satisfies VideoDraft));
  } catch {
    /* storage non disponibile: nessuna ripresa */
  }
}
export function clearVideoDraft(): void {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* storage non disponibile */
  }
}
