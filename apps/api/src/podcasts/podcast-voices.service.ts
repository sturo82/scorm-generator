import { BadRequestException, ForbiddenException, Inject, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ObjectStorage, SpeechProvider } from '@scorm/domain';
import { PODCAST_LIMITS, podcastVoiceKey, type PodcastVoiceOption, type PodcastVoiceProvider, type PodcastVoiceRef, type VoiceStudioEstimate } from '@scorm/contracts';
import type { AppConfig } from '../config/configuration.js';
import { BillingService } from '../billing/billing.service.js';
import { UsageMeterService } from '../metering/usage-meter.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { OBJECT_STORAGE } from '../providers/provider.constants.js';
import { AUDIO_WEIGHT, CHARS_PER_WORD } from './podcast-audio.js';
import { PODCAST_HEYGEN_SPEECH, PODCAST_SPEECH, heygenTtsEngine } from './podcast.constants.js';

type CloneSimilarity = 'medium' | 'high' | 'extra_high' | 'max';
/** Registrazione inviata in linea a HeyGen: al massimo 16 MB dopo la decodifica. */
const CLONE_MAX_BYTES = 15 * 1024 * 1024;

/** Le funzioni dello studio voci del fornitore HeyGen. */
interface VoiceStudioProvider {
  designVoice(i: { name: string; language: string; description: string }): Promise<string>;
  cloneVoice(i: {
    name: string;
    language?: string;
    audio: { bytes: Uint8Array; contentType: 'audio/mpeg' | 'audio/wav' };
    similarity?: CloneSimilarity;
    removeBackgroundNoise?: boolean;
  }): Promise<string>;
  deleteVoice(id: string): Promise<void>;
  voiceStatus(id: string): Promise<{ status: 'PENDING' | 'ACTIVE' | 'FAILED'; previewUrl?: string; failureReason?: string }>;
}

/** Locale per la sintesi: le voci generative sono per locale (it-IT, en-US, …). */
const LOCALES: Record<string, string> = {
  it: 'it-IT',
  en: 'en-US',
  es: 'es-ES',
  fr: 'fr-FR',
  de: 'de-DE',
  pt: 'pt-BR',
};

export function podcastLocale(language?: string | null): string {
  const raw = (language ?? '').trim();
  if (raw.includes('-')) return raw;
  return LOCALES[raw.slice(0, 2).toLowerCase()] ?? 'it-IT';
}

/** Frase di prova per l'anteprima di una voce, nella lingua della serie. */
const SAMPLES: Record<string, string> = {
  'it-IT': 'Ciao, benvenuti. Questa è la mia voce: vi accompagnerò nelle puntate di questo podcast.',
  'en-US': 'Hello, and welcome. This is my voice: I will be with you through the episodes of this podcast.',
  'es-ES': 'Hola, bienvenidos. Esta es mi voz: os acompañaré en los episodios de este pódcast.',
  'fr-FR': 'Bonjour et bienvenue. Voici ma voix : je vous accompagnerai dans les épisodes de ce podcast.',
  'de-DE': 'Hallo und willkommen. Das ist meine Stimme: Ich begleite Sie durch die Folgen dieses Podcasts.',
  'pt-BR': 'Olá, sejam bem-vindos. Esta é a minha voz: vou acompanhar vocês nos episódios deste podcast.',
};

/**
 * Elenco di riserva, usato se il fornitore non risponde (per esempio manca il permesso per
 * leggere il catalogo). Verificato sull'account: voci generative italiane a Francoforte.
 */
const FALLBACK: Record<string, PodcastVoiceOption[]> = {
  'it-IT': [
    { key: 'polly:Bianca', provider: 'polly', mine: false, accent: false, id: 'Bianca', name: 'Bianca', gender: 'female', language: 'it-IT' },
    { key: 'polly:Beatrice', provider: 'polly', mine: false, accent: false, id: 'Beatrice', name: 'Beatrice', gender: 'female', language: 'it-IT' },
    { key: 'polly:Lorenzo', provider: 'polly', mine: false, accent: false, id: 'Lorenzo', name: 'Lorenzo', gender: 'male', language: 'it-IT' },
  ],
};

/** Modello con cui si registra il consumo delle voci HeyGen (deve esistere nel listino). */
export const HEYGEN_VOICE_MODEL = 'heygen-voice-1';
const CACHE_MS = 60 * 60_000;
const PREVIEW_URL_TTL_SEC = 3600;

/**
 * Le voci proprie dell'account HeyGen (clonate con gli avatar) sono di un solo account: si
 * mettono a disposizione solo dell'azienda della piattaforma, come gli avatar non assegnati.
 */
const platformTenantId = (): string => process.env['AVATAR_DEFAULT_TENANT'] || 'knowkube';

/** Catalogo delle voci del podcast (Polly e HeyGen) e anteprime. */
@Injectable()
export class PodcastVoicesService {
  private readonly logger = new Logger(PodcastVoicesService.name);
  private readonly cache = new Map<string, { at: number; voices: PodcastVoiceOption[] }>();
  constructor(
    @Inject(PODCAST_SPEECH) private readonly speech: SpeechProvider,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    private readonly meter: UsageMeterService,
    private readonly config: ConfigService<AppConfig, true>,
    private readonly billing: BillingService,
    private readonly prisma: PrismaService,
    @Optional() @Inject(PODCAST_HEYGEN_SPEECH) private readonly heygen: SpeechProvider | null = null,
  ) {}

  /** Il fornitore che produce le voci di un tipo. */
  speechFor(provider: PodcastVoiceProvider): SpeechProvider {
    if (provider === 'heygen') {
      if (!this.heygen) throw new NotFoundException('Le voci HeyGen non sono configurate');
      return this.heygen;
    }
    return this.speech;
  }

  private async listPolly(locale: string): Promise<PodcastVoiceOption[]> {
    const cfg = this.config.get('podcast', { infer: true });
    let voices: PodcastVoiceOption[] = [];
    try {
      if (this.speech.listVoices) {
        voices = (await this.speech.listVoices({ language: locale, engine: cfg.speechEngine })).map((v) => ({
          key: podcastVoiceKey({ provider: 'polly', id: v.id }),
          provider: 'polly' as const,
          id: v.id,
          name: v.name,
          gender: v.gender,
          language: v.language || locale,
          mine: false,
          accent: false,
        }));
      }
    } catch (err) {
      this.logger.warn(`Elenco voci non disponibile (${locale}): ${err instanceof Error ? err.message : 'errore'}. Uso l'elenco di riserva.`);
    }
    return voices.length > 0 ? voices : (FALLBACK[locale] ?? []);
  }

  private async listHeygen(locale: string): Promise<PodcastVoiceOption[]> {
    if (!this.heygen?.listVoices) return [];
    try {
      return (await this.heygen.listVoices({ language: locale })).map((v) => ({
        key: podcastVoiceKey({ provider: 'heygen', id: v.id }),
        provider: 'heygen' as const,
        id: v.id,
        name: v.name,
        gender: v.gender,
        language: v.language || locale,
        mine: v.mine ?? false,
        accent: v.accent ?? false,
        previewUrl: v.previewUrl,
      }));
    } catch (err) {
      this.logger.warn(`Voci HeyGen non disponibili (${locale}): ${err instanceof Error ? err.message : 'errore'}`);
      return [];
    }
  }

  /** Le voci nuove dall'account HeyGen le crea solo l'azienda della piattaforma (account e quote sono condivisi). */
  canDesign(tenantId: string): boolean {
    return tenantId === platformTenantId() && this.heygen !== null && 'designVoice' in this.heygen && 'cloneVoice' in this.heygen;
  }

  private designer(tenantId: string): VoiceStudioProvider {
    if (!this.canDesign(tenantId)) throw new ForbiddenException('Creare voci nuove è riservato agli utenti Knowkube.');
    return this.heygen as unknown as VoiceStudioProvider;
  }

  /** Avvia la creazione di una voce HeyGen da una descrizione. */
  async designVoice(tenantId: string, input: { name: string; description: string; language: string }): Promise<{ voiceId: string }> {
    const voiceId = await this.designer(tenantId).designVoice({ name: input.name, description: input.description, language: podcastLocale(input.language) });
    this.logger.log(`Voce progettata ${voiceId} (${input.name}) da ${tenantId}`);
    return { voiceId };
  }

  /** Clona una voce da una registrazione. Serve la conferma che la voce è di chi carica o che ha dato il consenso. */
  async cloneVoice(
    tenantId: string,
    userId: string | undefined,
    input: { name: string; language: string; audio: { bytes: Uint8Array; contentType: string }; similarity?: CloneSimilarity; removeNoise?: boolean; consent: boolean },
  ): Promise<{ voiceId: string }> {
    const studio = this.designer(tenantId);
    if (!input.consent) throw new BadRequestException('Conferma che la voce è tua o che la persona ha dato il consenso a clonarla');
    const type = input.audio.contentType.toLowerCase();
    const contentType = /wav/.test(type) ? 'audio/wav' : /mpeg|mp3/.test(type) ? 'audio/mpeg' : null;
    if (!contentType) throw new BadRequestException('Formato non supportato: carica un file MP3 o WAV');
    if (input.audio.bytes.length > CLONE_MAX_BYTES) throw new BadRequestException('Registrazione troppo grande: massimo 15 MB (bastano 1-2 minuti)');
    if (input.audio.bytes.length < 20_000) throw new BadRequestException('Registrazione troppo corta: serve almeno mezzo minuto di parlato');
    const voiceId = await studio.cloneVoice({
      name: input.name,
      language: podcastLocale(input.language),
      audio: { bytes: input.audio.bytes, contentType },
      similarity: input.similarity,
      removeBackgroundNoise: input.removeNoise ?? true,
    });
    // Traccia del consenso dichiarato (chi, quando, quale voce).
    this.logger.log(`Voce clonata ${voiceId} (${input.name}) da ${tenantId}/${userId ?? '?'}: consenso confermato`);
    return { voiceId };
  }

  /** Elimina una voce propria (per scartare una prova). Non si elimina se un podcast la usa. */
  async deleteVoice(tenantId: string, voiceId: string): Promise<void> {
    const studio = this.designer(tenantId);
    const all = await this.list('it', tenantId).catch(() => []);
    const known = all.find((v) => v.provider === 'heygen' && v.id === voiceId);
    if (known && !known.mine) throw new ForbiddenException('Si possono eliminare solo le tue voci');
    const users = await this.prisma.podcast.findMany({ where: { tenantId }, select: { title: true, hosts: true } });
    const using = users.find((p) => JSON.stringify(p.hosts).includes(`"${voiceId}"`));
    if (using) throw new BadRequestException(`La voce è usata nel podcast «${using.title}»: cambiala lì prima di eliminarla`);
    await studio.deleteVoice(voiceId);
    this.cache.clear();
  }

  /** Preventivo dello studio: creare e ascoltare una voce non costa; usarla in una puntata costa a minuto. */
  async studioEstimate(tenantId: string): Promise<VoiceStudioEstimate> {
    const perMinuteUnits = (PODCAST_LIMITS.wordsPerMinute * CHARS_PER_WORD * AUDIO_WEIGHT.heygen) / 1000;
    const q = this.billing.quote([{ feature: 'audio_narration', units: perMinuteUnits }]);
    return { billed: await this.billing.isBilled(tenantId), createCredits: 0, previewCredits: 0, perMinuteCredits: q.priced ? q.total : null };
  }

  /** Stato di una voce in creazione; quando è pronta si svuota l'elenco in memoria, così compare tra le voci. */
  async designStatus(tenantId: string, voiceId: string): Promise<{ status: 'PENDING' | 'ACTIVE' | 'FAILED'; previewUrl?: string; failureReason?: string }> {
    const st = await this.designer(tenantId).voiceStatus(voiceId);
    if (st.status === 'ACTIVE') this.cache.clear();
    return st;
  }

  /** Voci disponibili per la lingua della serie, per chi le chiede (le voci proprie sono riservate). */
  async list(language: string, tenantId: string): Promise<PodcastVoiceOption[]> {
    const locale = podcastLocale(language);
    let hit = this.cache.get(locale);
    if (!hit || Date.now() - hit.at >= CACHE_MS) {
      const [polly, heygen] = await Promise.all([this.listPolly(locale), this.listHeygen(locale)]);
      polly.sort((a, b) => a.name.localeCompare(b.name));
      const voices = [...polly, ...heygen];
      hit = { at: Date.now(), voices };
      // Non si conserva in cache un elenco vuoto: potrebbe essere un errore passeggero.
      if (voices.length > 0) this.cache.set(locale, hit);
    }
    const isPlatform = tenantId === platformTenantId();
    return hit.voices.filter((v) => !v.mine || isPlatform);
  }

  /** True se la voce è valida per la lingua e utilizzabile da quell'azienda. */
  async isValid(voice: Pick<PodcastVoiceRef, 'provider' | 'id'>, language: string, tenantId: string): Promise<boolean> {
    const key = podcastVoiceKey(voice);
    return (await this.list(language, tenantId)).some((v) => v.key === key);
  }

  /**
   * Anteprima di una voce, uguale a come suonerà nella puntata. L'audio di prova di HeyGen è letto dal
   * suo motore originale: se le puntate usano un altro motore (ElevenLabs v3) si sintetizza una breve
   * prova con quel motore e la si conserva per riusarla.
   */
  async preview(tenantId: string, voice: Pick<PodcastVoiceRef, 'provider' | 'id'>, language: string): Promise<{ url: string }> {
    const locale = podcastLocale(language);
    const option = (await this.list(locale, tenantId)).find((v) => v.key === podcastVoiceKey(voice));
    if (!option) throw new NotFoundException('Voce non disponibile per questa lingua');
    const engine = option.provider === 'heygen' ? heygenTtsEngine().trim() : '';
    if (option.previewUrl && !engine) return { url: option.previewUrl };
    const key = `podcast-previews/${tenantId}/${locale}-${option.provider}-${option.id}${engine ? `-${engine}` : ''}.mp3`;
    if (!(await this.storage.exists(key))) {
      const cfg = this.config.get('podcast', { infer: true });
      const text = SAMPLES[locale] ?? SAMPLES['en-US']!;
      const res = await this.speechFor(option.provider).synthesize({ text, language: locale, voice: option.id, engine: cfg.speechEngine });
      await this.storage.putObject(key, Buffer.from(res.bytes), { contentType: res.contentType });
      await this.meter.record(
        option.provider === 'heygen'
          ? { tenantId, courseId: null, provider: 'HEYGEN', model: HEYGEN_VOICE_MODEL, unit: 'CHARACTERS', quantity: text.length, source: 'podcast_preview' }
          : {
              tenantId,
              courseId: null,
              provider: 'POLLY',
              model: `polly-${res.engine ?? cfg.speechEngine}`,
              unit: 'CHARACTERS',
              quantity: text.length,
              source: 'podcast_preview',
              region: cfg.speechRegion,
            },
      );
    }
    return { url: await this.storage.getSignedUrl(key, { expiresInSec: PREVIEW_URL_TTL_SEC }) };
  }
}
