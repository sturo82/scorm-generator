import { ProviderUnavailableError } from '@scorm/domain';

/** Uno spezzone video stock pronto da scaricare. */
export interface StockVideoClip {
  id: string;
  /** Indirizzo del file MP4 (diretto, senza autenticazione). */
  url: string;
  width: number;
  height: number;
  durationSec: number;
  /** Pagina dello spezzone e autore, per l'attribuzione (Pexels non la richiede, ma è cortese). */
  pageUrl: string;
  author: string;
}

interface PexelsVideoFile { quality?: string; file_type?: string; width?: number; height?: number; link?: string }
interface PexelsVideo { id: number; url: string; duration: number; width: number; height: number; user?: { name?: string }; video_files?: PexelsVideoFile[] }

/**
 * Ricerca di spezzoni video su Pexels (licenza libera, uso commerciale ammesso). Sceglie il file MP4 più vicino al
 * formato richiesto, al massimo Full HD, per non scaricare inutilmente file 4K.
 */
export class PexelsVideoSearch {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  constructor(private readonly opts: { apiKey: string; baseUrl?: string; fetchImpl?: typeof fetch }) {
    this.baseUrl = (opts.baseUrl ?? 'https://api.pexels.com').replace(/\/+$/, '');
    this.fetchImpl = opts.fetchImpl ?? fetch;
  }

  /** Il primo spezzone adatto (durata almeno `minSec`), oppure null se non ce ne sono. */
  async find(query: string, opts: { orientation: 'portrait' | 'landscape' | 'square'; minSec: number; exclude?: Set<string> }): Promise<StockVideoClip | null> {
    const qs = new URLSearchParams({ query, orientation: opts.orientation, size: 'medium', per_page: '15' });
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.baseUrl}/videos/search?${qs}`, { headers: { Authorization: this.opts.apiKey }, signal: AbortSignal.timeout(15_000) });
    } catch (err) {
      throw new ProviderUnavailableError('pexels', err, 'timeout');
    }
    if (!res.ok) throw new ProviderUnavailableError('pexels', new Error(`Pexels videos ${res.status}`), res.status === 429 ? 'rate_limited' : undefined);
    const json = (await res.json()) as { videos?: PexelsVideo[] };
    for (const v of json.videos ?? []) {
      if (opts.exclude?.has(String(v.id)) || v.duration < opts.minSec) continue;
      const files = (v.video_files ?? []).filter((f) => f.link && f.file_type === 'video/mp4' && f.width && f.height && Math.max(f.width, f.height) <= 1920);
      if (files.length === 0) continue;
      // Il più grande entro il Full HD.
      const best = files.sort((a, b) => b.width! * b.height! - a.width! * a.height!)[0]!;
      return { id: String(v.id), url: best.link!, width: best.width!, height: best.height!, durationSec: v.duration, pageUrl: v.url, author: v.user?.name ?? '' };
    }
    return null;
  }
}
