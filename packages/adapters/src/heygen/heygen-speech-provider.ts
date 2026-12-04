import { Buffer } from 'node:buffer';
import {
  ProviderUnavailableError,
  type SpeechProvider,
  type SpeechSynthesizeInput,
  type SpeechSynthesizeResult,
  type SpeechSynthesizeWithMarksResult,
  type SpeechVoice,
} from '@scorm/domain';

export interface HeygenSpeechProviderOptions {
  apiKey: string;
  baseUrl?: string;
  /** Modello di voce HeyGen (default heygen-voice-1). */
  model?: string;
  /**
   * Motore di sintesi. Vuoto = endpoint /v3/models/audio/tts (heygen-voice-1). Con un motore
   * ('elevenlabs_v3', 'elevenlabs', 'orca', 'starfish', 'heygen_voice') si usa /v3/voices/speech.
   * Quell'audio è MP3 a 44,1 kHz: il podcast lo ricampiona nel mix (serve ffmpeg).
   */
  engine?: string;
  fetchImpl?: typeof fetch;
  /** Pausa minima tra due richieste (ms): HeyGen ammette 30 richieste al minuto per utente. */
  minIntervalMs?: number;
}

interface AudioVoice {
  voice_id?: string;
  name?: string;
  gender?: string;
  language?: string;
  status?: string;
  preview_audio_url?: string;
  failure_reason?: string | null;
}
interface VoicesPage {
  data?: AudioVoice[];
  has_more?: boolean;
  next_token?: string | null;
}

/** Nome del motore «modello HeyGen» (endpoint /v3/models/audio/tts). */
export const HEYGEN_MODEL_ENGINE = 'heygen-voice-1';

/** Il motore scelto non accetta la voce o il testo: si ripiega sul modello HeyGen. */
class EngineRejected extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const baseLang = (code?: string): string => (code ?? '').slice(0, 2).toLowerCase();
/** Voci "di catalogo" in più, tra quelle multilingua, quando HeyGen non ha voci native per la lingua. */
const MULTILINGUAL_EXTRA = 16;
const NATIVE_ENOUGH = 4;

/**
 * Voce con HeyGen Voice (POST /v3/models/audio/tts): voci del catalogo e voci proprie dell'account
 * (cloni creati con gli avatar). L'audio esce in MP3 mono a 24 kHz, come quello di Polly, così le
 * battute di fornitori diversi si uniscono nello stesso file.
 */
export class HeygenSpeechProvider implements SpeechProvider {
  readonly id = 'heygen';
  private readonly baseUrl: string;
  private readonly model: string;
  private readonly fetchImpl: typeof fetch;
  private readonly minIntervalMs: number;
  private nextSlot = 0;

  constructor(private readonly opts: HeygenSpeechProviderOptions) {
    this.baseUrl = (opts.baseUrl ?? 'https://api.heygen.com').replace(/\/+$/, '');
    this.model = opts.model ?? 'heygen-voice-1';
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.minIntervalMs = opts.minIntervalMs ?? 2200;
  }

  private headers(): Record<string, string> {
    return { 'X-Api-Key': this.opts.apiKey, 'Content-Type': 'application/json' };
  }

  private async getVoices(query: Record<string, string>, maxPages: number): Promise<AudioVoice[]> {
    const out: AudioVoice[] = [];
    let token: string | undefined;
    for (let i = 0; i < maxPages; i++) {
      const qs = new URLSearchParams({ limit: '50', ...query, ...(token ? { token } : {}) });
      const res = await this.fetchImpl(`${this.baseUrl}/v3/models/audio/voices?${qs}`, { headers: this.headers() });
      if (!res.ok) throw new ProviderUnavailableError(`HeyGen voci: HTTP ${res.status}`);
      const json = (await res.json()) as VoicesPage;
      out.push(...(json.data ?? []));
      if (!json.has_more || !json.next_token) break;
      token = json.next_token;
    }
    return out;
  }

  /**
   * Voci per una lingua: prima le proprie (clonate), poi quelle del catalogo nella lingua; se il
   * catalogo ne ha poche (per l'italiano nessuna) si aggiungono le migliori multilingua, segnalate.
   */
  async listVoices(input: { language?: string } = {}): Promise<SpeechVoice[]> {
    const lang = baseLang(input.language) || 'en';
    const toVoice = (v: AudioVoice, mine: boolean, accent: boolean): SpeechVoice => ({
      id: v.voice_id as string,
      name: v.name ?? (v.voice_id as string),
      gender: v.gender === 'female' || v.gender === 'male' ? v.gender : 'unknown',
      language: input.language ?? lang,
      mine,
      accent,
      previewUrl: v.preview_audio_url,
    });
    const own = (await this.getVoices({}, 10)).filter((v) => v.voice_id && v.status === 'ACTIVE');
    const native = (await this.getVoices({ type: 'public', language: lang }, 2)).filter((v) => v.voice_id && v.status !== 'FAILED');
    const extra =
      native.length < NATIVE_ENOUGH
        ? (await this.getVoices({ type: 'public' }, 1)).filter((v) => v.voice_id && baseLang(v.language) !== lang).slice(0, MULTILINGUAL_EXTRA)
        : [];
    const seen = new Set<string>();
    const all: SpeechVoice[] = [];
    for (const [list, mine, accentFor] of [
      [own, true, (v: AudioVoice) => baseLang(v.language) !== lang],
      [native, false, () => false],
      [extra, false, () => true],
    ] as const) {
      for (const v of list) {
        if (seen.has(v.voice_id!)) continue;
        seen.add(v.voice_id!);
        all.push(toVoice(v, mine, accentFor(v)));
      }
    }
    return all;
  }

  /** Tutte le voci dell'account (create da descrizione o clonate), di ogni lingua e stato. */
  async listOwnVoices(): Promise<Array<{ id: string; name: string; language?: string; status: string; previewUrl?: string }>> {
    return (await this.getVoices({}, 10))
      .filter((v) => v.voice_id)
      .map((v) => ({ id: v.voice_id as string, name: v.name ?? (v.voice_id as string), language: v.language, status: v.status ?? 'UNKNOWN', previewUrl: v.preview_audio_url }));
  }

  /** POST /v3/models/audio/voices: crea una voce (descrizione o registrazione) e ne restituisce subito l'id. */
  private async createVoice(body: Record<string, unknown>): Promise<string> {
    const res = await this.fetchImpl(`${this.baseUrl}/v3/models/audio/voices`, { method: 'POST', headers: this.headers(), body: JSON.stringify(body) });
    if (res.status === 429) throw new ProviderUnavailableError('HeyGen: troppe voci create di recente, riprova più tardi');
    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 300);
      if (/resource_limit_reached/.test(detail)) throw new ProviderUnavailableError('HeyGen: raggiunto il numero massimo di voci dell\u2019account. Elimina una voce che non usi e riprova.');
      if (res.status === 403) throw new ProviderUnavailableError('HeyGen: l\u2019account non può creare voci');
      throw new ProviderUnavailableError(`HeyGen non ha creato la voce: HTTP ${res.status} ${detail}`);
    }
    const json = (await res.json()) as { data?: { voice_id?: string } };
    const id = json.data?.voice_id;
    if (!id) throw new ProviderUnavailableError('HeyGen: risposta senza identificativo della voce');
    return id;
  }

  /** Crea una voce nuova da una descrizione (età, tono, accento, stile). La voce è pronta dopo qualche secondo. */
  async designVoice(input: { name: string; language: string; description: string }): Promise<string> {
    return this.createVoice({ mode: 'design', name: input.name, language: baseLang(input.language) || 'it', description: input.description });
  }

  /**
   * Clona una voce da una registrazione (MP3 o WAV, circa un minuto di parlato pulito; HeyGen usa i
   * primi 3 minuti). `similarity`: quanto la voce segue la registrazione (anche il suono della stanza).
   */
  async cloneVoice(input: {
    name: string;
    language?: string;
    audio: { bytes: Uint8Array; contentType: 'audio/mpeg' | 'audio/wav' };
    similarity?: 'medium' | 'high' | 'extra_high' | 'max';
    removeBackgroundNoise?: boolean;
  }): Promise<string> {
    return this.createVoice({
      mode: 'instant',
      name: input.name,
      ...(baseLang(input.language) ? { language: baseLang(input.language) } : {}),
      audio: [{ type: 'base64', media_type: input.audio.contentType, data: Buffer.from(input.audio.bytes).toString('base64') }],
      similarity: input.similarity ?? 'extra_high',
      remove_background_noise: input.removeBackgroundNoise ?? true,
    });
  }

  /** Elimina una voce dell'account (libera il posto nel limite di voci). */
  async deleteVoice(voiceId: string): Promise<void> {
    const res = await this.fetchImpl(`${this.baseUrl}/v3/models/audio/voices/${encodeURIComponent(voiceId)}`, { method: 'DELETE', headers: this.headers() });
    if (!res.ok && res.status !== 404) throw new ProviderUnavailableError(`HeyGen: voce non eliminata (HTTP ${res.status})`);
  }

  /** Stato di una voce dell'account: PENDING finché si prepara, ACTIVE quando si può usare. */
  async voiceStatus(voiceId: string): Promise<{ status: 'PENDING' | 'ACTIVE' | 'FAILED'; previewUrl?: string; failureReason?: string }> {
    const res = await this.fetchImpl(`${this.baseUrl}/v3/models/audio/voices/${encodeURIComponent(voiceId)}`, { headers: this.headers() });
    if (!res.ok) throw new ProviderUnavailableError(`HeyGen voce: HTTP ${res.status}`);
    const json = (await res.json()) as { data?: AudioVoice };
    const st = json.data?.status;
    const status = st === 'ACTIVE' && json.data?.preview_audio_url ? 'ACTIVE' : st === 'FAILED' ? 'FAILED' : 'PENDING';
    return { status, previewUrl: json.data?.preview_audio_url, failureReason: json.data?.failure_reason ?? undefined };
  }

  /** Aspetta il proprio turno per restare sotto il limite di richieste al minuto. */
  private async pace(): Promise<void> {
    const now = Date.now();
    const at = Math.max(now, this.nextSlot);
    this.nextSlot = at + this.minIntervalMs;
    if (at > now) await sleep(at - now);
  }

  /** Voci che il motore scelto non sa leggere (es. cloni nuovi): si usano col modello HeyGen. */
  private readonly engineUnsupported = new Set<string>();

  async synthesize(input: SpeechSynthesizeInput): Promise<SpeechSynthesizeResult> {
    if (!input.voice) throw new ProviderUnavailableError('HeyGen: manca la voce');
    // 'heygen-voice-1' (o vuoto) = modello HeyGen; un altro nome = motore dell'endpoint /v3/voices/speech.
    const chosen = (input.voiceEngine ?? this.opts.engine ?? '').trim();
    const engine = chosen === HEYGEN_MODEL_ENGINE ? '' : chosen;
    if (!engine || this.engineUnsupported.has(input.voice)) return this.speak(input, undefined);
    try {
      return await this.speak(input, engine);
    } catch (err) {
      if (!(err instanceof EngineRejected)) throw err;
      if (/voice|engine/i.test(err.message)) this.engineUnsupported.add(input.voice);
      return this.speak(input, undefined);
    }
  }

  /**
   * Sintesi con i tempi di ogni parola (per i sottotitoli dei video): HeyGen Voice 1 li restituisce con la voce.
   * Testi oltre 10.000 caratteri non servono qui (un video social ne ha poche centinaia).
   */
  async synthesizeWithMarks(input: SpeechSynthesizeInput): Promise<SpeechSynthesizeWithMarksResult> {
    if (!input.voice) throw new ProviderUnavailableError('heygen-voice', new Error('manca la voce'), 'bad_input');
    const speed = input.speed && Math.abs(input.speed - 1) > 0.01 ? { speed: Math.min(1.25, Math.max(0.75, input.speed)) } : {};
    const body = JSON.stringify({
      voice_id: input.voice,
      text: input.text.slice(0, 10_000),
      language: baseLang(input.language) || undefined,
      model: this.model,
      ...speed,
      with_timestamps: true,
      output_format: { encoding: 'mp3', sample_rate_hertz: 44100 },
    });
    let lastStatus = 0;
    for (let attempt = 0; attempt < 5; attempt++) {
      await this.pace();
      let res: Response;
      try {
        res = await this.fetchImpl(`${this.baseUrl}/v3/models/audio/tts`, { method: 'POST', headers: this.headers(), body, signal: AbortSignal.timeout(120_000) });
      } catch (err) {
        if (attempt === 4) throw new ProviderUnavailableError('heygen-voice', err, 'timeout');
        await sleep(3000 * (attempt + 1));
        continue;
      }
      lastStatus = res.status;
      if (res.status === 429 || res.status >= 500) {
        const retryAfter = Number(res.headers.get('retry-after'));
        await sleep((Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 4 * 2 ** attempt) * 1000);
        continue;
      }
      if (res.status === 402) throw new ProviderUnavailableError('heygen-voice', new Error('insufficient credit'), 'quota');
      if (!res.ok) {
        const detail = (await res.text().catch(() => '')).slice(0, 200);
        throw new ProviderUnavailableError('heygen-voice', new Error(`HTTP ${res.status} ${detail}`), /voice/i.test(detail) ? 'bad_input' : undefined);
      }
      const json = (await res.json()) as { data?: { audio_url?: string; original_words?: Array<{ text: string; start_time: number; end_time: number }> } };
      const url = json.data?.audio_url;
      if (!url) throw new ProviderUnavailableError('heygen-voice', new Error('risposta senza audio'));
      const audio = await this.fetchImpl(url, { signal: AbortSignal.timeout(60_000) });
      if (!audio.ok) throw new ProviderUnavailableError('heygen-voice', new Error(`download audio HTTP ${audio.status}`));
      // I tag audio tra parentesi quadre ([excited]) non sono parole da mostrare nei sottotitoli.
      const marks = (json.data?.original_words ?? [])
        .filter((w) => w.text && !/^\[.*\]$/.test(w.text))
        .map((w) => ({ word: w.text, startMs: Math.round(w.start_time * 1000), endMs: Math.round(w.end_time * 1000) }));
      return { bytes: Buffer.from(await audio.arrayBuffer()), contentType: 'audio/mpeg', voice: input.voice, marks };
    }
    throw new ProviderUnavailableError('heygen-voice', new Error(`servizio occupato (HTTP ${lastStatus})`), 'rate_limited');
  }

  private async speak(input: SpeechSynthesizeInput, engine: string | undefined): Promise<SpeechSynthesizeResult> {
    if (!input.voice) throw new ProviderUnavailableError('HeyGen: manca la voce');
    const speed = input.speed && Math.abs(input.speed - 1) > 0.01 ? { speed: Math.min(1.5, Math.max(0.5, input.speed)) } : {};
    const language = baseLang(input.language) || undefined;
    const path = engine ? '/v3/voices/speech' : '/v3/models/audio/tts';
    const body = engine
      ? JSON.stringify({ voice_id: input.voice, text: input.text, language, engine, ...speed })
      : JSON.stringify({
          voice_id: input.voice,
          text: input.text,
          language,
          model: this.model,
          ...speed,
          output_format: { encoding: 'mp3', sample_rate_hertz: 24000 },
        });
    let lastStatus = 0;
    for (let attempt = 0; attempt < 5; attempt++) {
      await this.pace();
      const res = await this.fetchImpl(`${this.baseUrl}${path}`, { method: 'POST', headers: this.headers(), body });
      lastStatus = res.status;
      if (res.status === 429 || res.status === 503 || res.status === 500) {
        const retryAfter = Number(res.headers.get('retry-after'));
        await sleep((Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 4 * 2 ** attempt) * 1000);
        continue;
      }
      if (res.status === 402) throw new ProviderUnavailableError('HeyGen: crediti API esauriti');
      if (!res.ok) {
        const detail = (await res.text().catch(() => '')).slice(0, 200);
        // Il motore scelto rifiuta la voce (es. un clone nuovo che non supporta ElevenLabs): si riprova col modello HeyGen.
        if (engine && (res.status === 400 || res.status === 404 || res.status === 422)) throw new EngineRejected(`HTTP ${res.status} ${detail}`);
        throw new ProviderUnavailableError(`HeyGen voce: HTTP ${res.status} ${detail}`);
      }
      const json = (await res.json()) as { data?: { audio_url?: string } };
      const url = json.data?.audio_url;
      if (!url) throw new ProviderUnavailableError('HeyGen voce: risposta senza audio');
      const audio = await this.fetchImpl(url);
      if (!audio.ok) throw new ProviderUnavailableError(`HeyGen voce: download audio HTTP ${audio.status}`);
      return { bytes: Buffer.from(await audio.arrayBuffer()), contentType: 'audio/mpeg', voice: input.voice };
    }
    throw new ProviderUnavailableError(`HeyGen voce: servizio occupato (HTTP ${lastStatus}), riprova più tardi`);
  }
}
