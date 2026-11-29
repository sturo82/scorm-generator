import { BadRequestException, ForbiddenException, Inject, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import type { ObjectStorage, SpeechProvider } from '@scorm/domain';
import { PODCAST_LIMITS, podcastVoiceKey, type PodcastVoiceOption, type PodcastVoiceProvider, type PodcastVoiceRef, type VoiceLibraryItem, type VoiceStudioEstimate } from '@scorm/contracts';
import type { AppConfig } from '../config/configuration.js';
import { BillingService } from '../billing/billing.service.js';
import { UsageMeterService } from '../metering/usage-meter.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { OBJECT_STORAGE } from '../providers/provider.constants.js';
import { AUDIO_WEIGHT, CHARS_PER_WORD, type AudioKind } from './podcast-audio.js';
import { PODCAST_HEYGEN_SPEECH, PODCAST_SPEECH, heygenTtsEngine } from './podcast.constants.js';

type CloneSimilarity = 'medium' | 'high' | 'extra_high' | 'max';
/** Registrazione inviata in linea a HeyGen: al massimo 16 MB dopo la decodifica. */
const CLONE_MAX_BYTES = 15 * 1024 * 1024;
/**
 * Prezzo della creazione di una voce (da descrizione o clonata): come un testo leggero. HeyGen non
 * la fa pagare, ma ogni voce occupa un posto nell'account condiviso: il prezzo scoraggia le prove a raffica.
 */
const VOICE_CREATE_ITEMS = [{ feature: 'text_light', units: 1 }];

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
  'it-IT':
    'Allora, ti racconto una cosa. L\u2019altro giorno ero al bar e, niente, mi metto a parlare con uno sconosciuto. Cioè, ma ti rendi conto? Dopo dieci minuti sembravamo amici da una vita! E sai qual è la cosa più bella? Che non me l\u2019aspettavo proprio.',
  'en-US':
    'So, let me tell you something. The other day I was at this coffee place and, well, I just start talking to a total stranger. I mean, can you believe it? Ten minutes later we were like old friends! And you know the best part? I really did not see it coming.',
  'es-ES':
    'Bueno, te cuento una cosa. El otro día estaba en un bar y, nada, me pongo a hablar con un desconocido. O sea, ¿te lo puedes creer? ¡A los diez minutos parecíamos amigos de toda la vida! ¿Y sabes lo mejor? Que no me lo esperaba para nada.',
  'fr-FR':
    'Alors, je te raconte un truc. L\u2019autre jour, j\u2019étais au café et, bon, je me mets à parler avec un inconnu. Enfin, tu te rends compte ? Dix minutes après, on avait l\u2019air de vieux amis ! Et tu sais le plus beau ? Je ne m\u2019y attendais pas du tout.',
  'de-DE':
    'Also, ich erzähl dir was. Neulich war ich im Café und, na ja, ich komme mit einem Fremden ins Gespräch. Ich meine, kannst du dir das vorstellen? Nach zehn Minuten waren wir wie alte Freunde! Und weißt du, was das Schönste war? Ich hätte es echt nicht erwartet.',
  'pt-BR':
    'Então, deixa eu te contar uma coisa. Outro dia eu estava no café e, sei lá, comecei a conversar com um desconhecido. Tipo, dá pra acreditar? Dez minutos depois parecia que a gente se conhecia desde sempre! E sabe o melhor? Eu não esperava mesmo.',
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
/** Motori con cui HeyGen può leggere una voce. */
export const HEYGEN_ENGINES = ['heygen-voice-1', 'elevenlabs_v3'] as const;
export type HeygenEngine = (typeof HEYGEN_ENGINES)[number];
export const isHeygenEngine = (v: unknown): v is HeygenEngine => typeof v === 'string' && (HEYGEN_ENGINES as readonly string[]).includes(v);
/** Modello del listino per il consumo di un motore HeyGen. */
export const heygenMeterModel = (engine: HeygenEngine): string => (engine === 'elevenlabs_v3' ? 'heygen-elevenlabs-v3' : HEYGEN_VOICE_MODEL);
/** Come si conta nei crediti una voce letta da un motore HeyGen. */
export const heygenAudioKind = (engine: HeygenEngine): AudioKind => (engine === 'elevenlabs_v3' ? 'elevenlabs' : 'heygen');
/** Motore predefinito delle voci HeyGen senza una scelta registrata (HEYGEN_TTS_ENGINE; vuoto = HeyGen Voice 1). */
const defaultHeygenEngine = (): HeygenEngine => {
  const e = heygenTtsEngine().trim();
  return isHeygenEngine(e) ? e : 'heygen-voice-1';
};
const ENGINE_CACHE_MS = 60_000;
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
  private readonly engineCache = new Map<string, { at: number; engine: HeygenEngine }>();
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

  /** True per l'azienda della piattaforma (Knowkube): gestisce l'account HeyGen e vede tutte le voci. */
  isPlatform(tenantId: string): boolean {
    return tenantId === platformTenantId();
  }

  /** Si possono creare voci (da descrizione o clonandole) se HeyGen è configurato: vale per ogni utente. */
  /**
   * Chi può creare voci nuove. L'account HeyGen ha un numero massimo di voci (piano gratuito: 10)
   * condiviso da tutti: finché non c'è un piano con più posti, solo Knowkube; con
   * VOICE_STUDIO_ALL_USERS=true lo studio si apre a tutti gli utenti.
   */
  canCreate(tenantId: string): boolean {
    return this.canDesign() && (this.isPlatform(tenantId) || process.env['VOICE_STUDIO_ALL_USERS'] === 'true');
  }

  private assertCanCreate(tenantId: string): void {
    if (!this.canCreate(tenantId)) throw new ForbiddenException('Per ora la creazione di voci nuove è riservata allo staff Knowkube.');
  }

  /** Errore di HeyGen «posti voce esauriti»: messaggio chiaro per chi crea la voce. */
  private slotsMessage(err: unknown, tenantId: string): never {
    const msg = err instanceof Error ? err.message : String(err);
    if (/numero massimo di voci/.test(msg)) {
      throw new BadRequestException(
        this.isPlatform(tenantId)
          ? 'Posti voce esauriti sull\u2019account HeyGen (piano gratuito: 10 voci). Elimina una voce che non serve o passa a un piano con più voci.'
          : 'Posti voce esauriti: al momento non si possono creare voci nuove. Riprova più tardi.',
      );
    }
    throw err;
  }

  canDesign(): boolean {
    return this.heygen !== null && 'designVoice' in this.heygen && 'cloneVoice' in this.heygen;
  }

  private studio(): VoiceStudioProvider {
    if (!this.canDesign()) throw new ForbiddenException('Lo studio voci non è disponibile: HeyGen non è configurato.');
    return this.heygen as unknown as VoiceStudioProvider;
  }

  /** Limite di voci per utente (l'account HeyGen e il suo numero massimo di voci sono condivisi). */
  private async assertQuota(tenantId: string, userId: string): Promise<void> {
    if (this.isPlatform(tenantId)) return;
    const max = Number(process.env['PODCAST_VOICES_PER_USER'] || 10);
    const n = await this.prisma.podcastVoice.count({ where: { tenantId, userId } });
    if (n >= max) throw new BadRequestException(`Hai già ${n} voci (massimo ${max}): elimina una voce che non usi e riprova.`);
  }

  /** Registra la voce creata; se non riesce la si toglie da HeyGen (nessuna voce senza autore). */
  private async record(tenantId: string, userId: string, voiceId: string, data: { name: string; language: string; mode: 'design' | 'clone'; description?: string; consent?: boolean }): Promise<void> {
    try {
      await this.prisma.podcastVoice.create({
        data: { tenantId, userId, voiceId, name: data.name, language: data.language, mode: data.mode, description: data.description, consentAt: data.consent ? new Date() : null },
      });
    } catch (err) {
      await this.studio().deleteVoice(voiceId).catch(() => undefined);
      throw err;
    }
  }

  /** Prenota il prezzo della creazione, crea la voce e addebita; se la creazione non parte, libera i crediti. */
  private async charged(tenantId: string, create: () => Promise<string>): Promise<string> {
    const reservation = await this.billing.reserve(tenantId, `kscorm:voice-create:${randomUUID()}`, VOICE_CREATE_ITEMS);
    let voiceId: string;
    try {
      voiceId = await create();
    } catch (err) {
      await this.billing.release(tenantId, reservation).catch(() => undefined);
      this.slotsMessage(err, tenantId);
    }
    await this.billing.settle(tenantId, reservation).catch((err) => this.logger.warn(`Addebito creazione voce ${voiceId}: ${err instanceof Error ? err.message : err}`));
    return voiceId;
  }

  /** Avvia la creazione di una voce HeyGen da una descrizione. */
  async designVoice(tenantId: string, userId: string, input: { name: string; description: string; language: string }): Promise<{ voiceId: string }> {
    this.assertCanCreate(tenantId);
    await this.assertQuota(tenantId, userId);
    const locale = podcastLocale(input.language);
    const voiceId = await this.charged(tenantId, async () => {
      const id = await this.studio().designVoice({ name: input.name, description: input.description, language: locale });
      await this.record(tenantId, userId, id, { name: input.name, language: locale, mode: 'design', description: input.description });
      return id;
    });
    this.logger.log(`Voce progettata ${voiceId} (${input.name}) da ${tenantId}/${userId}`);
    return { voiceId };
  }

  /** Clona una voce da una registrazione. Serve la conferma che la voce è di chi carica o che ha dato il consenso. */
  async cloneVoice(
    tenantId: string,
    userId: string,
    input: { name: string; language: string; audio: { bytes: Uint8Array; contentType: string }; similarity?: CloneSimilarity; removeNoise?: boolean; consent: boolean },
  ): Promise<{ voiceId: string }> {
    this.assertCanCreate(tenantId);
    const studio = this.studio();
    if (!input.consent) throw new BadRequestException('Conferma che la voce è tua o che la persona ha dato il consenso a clonarla');
    const type = input.audio.contentType.toLowerCase();
    const contentType = /wav/.test(type) ? 'audio/wav' : /mpeg|mp3/.test(type) ? 'audio/mpeg' : null;
    if (!contentType) throw new BadRequestException('Formato non supportato: carica un file MP3 o WAV');
    if (input.audio.bytes.length > CLONE_MAX_BYTES) throw new BadRequestException('Registrazione troppo grande: massimo 15 MB (bastano 1-2 minuti)');
    if (input.audio.bytes.length < 20_000) throw new BadRequestException('Registrazione troppo corta: serve almeno mezzo minuto di parlato');
    await this.assertQuota(tenantId, userId);
    const locale = podcastLocale(input.language);
    const voiceId = await this.charged(tenantId, async () => {
      const id = await studio.cloneVoice({
        name: input.name,
        language: locale,
        audio: { bytes: input.audio.bytes, contentType },
        similarity: input.similarity,
        removeBackgroundNoise: input.removeNoise ?? true,
      });
      // Traccia del consenso dichiarato (chi, quando, quale voce).
      await this.record(tenantId, userId, id, { name: input.name, language: locale, mode: 'clone', consent: true });
      return id;
    });
    this.logger.log(`Voce clonata ${voiceId} (${input.name}) da ${tenantId}/${userId}: consenso confermato`);
    return { voiceId };
  }

  /** La voce è dell'utente (o chi chiede è Knowkube)? Le voci dell'account senza autore sono di Knowkube. */
  private async canManage(tenantId: string, userId: string, voiceId: string): Promise<{ ok: boolean; ownerTenantId: string }> {
    const row = await this.prisma.podcastVoice.findUnique({ where: { voiceId } });
    if (this.isPlatform(tenantId)) return { ok: true, ownerTenantId: row?.tenantId ?? tenantId };
    return { ok: Boolean(row && row.tenantId === tenantId && row.userId === userId), ownerTenantId: tenantId };
  }

  /** Elimina una voce propria (o qualsiasi voce, per Knowkube). Non si elimina se un podcast la usa. */
  async deleteVoice(tenantId: string, userId: string, voiceId: string): Promise<void> {
    const studio = this.studio();
    const { ok, ownerTenantId } = await this.canManage(tenantId, userId, voiceId);
    if (!ok) throw new ForbiddenException('Si possono eliminare solo le tue voci');
    const pods = await this.prisma.podcast.findMany({ where: { tenantId: ownerTenantId }, select: { title: true, hosts: true } });
    const using = pods.find((p) => JSON.stringify(p.hosts).includes(`"${voiceId}"`));
    if (using) throw new BadRequestException(`La voce è usata nel podcast «${using.title}»: cambiala lì prima di eliminarla`);
    await studio.deleteVoice(voiceId);
    await this.prisma.podcastVoice.deleteMany({ where: { voiceId } });
    this.cache.clear();
  }

  /** Preventivo dello studio: creare una voce costa un prezzo fisso, ascoltarla no; usarla in una puntata costa a minuto. */
  async studioEstimate(tenantId: string): Promise<VoiceStudioEstimate> {
    const perMinute = (kind: AudioKind): number | null => {
      const q = this.billing.quote([{ feature: 'audio_narration', units: (PODCAST_LIMITS.wordsPerMinute * CHARS_PER_WORD * AUDIO_WEIGHT[kind]) / 1000 }]);
      return q.priced ? q.total : null;
    };
    const create = this.billing.quote(VOICE_CREATE_ITEMS);
    return {
      billed: await this.billing.isBilled(tenantId),
      createCredits: create.priced ? create.total : 0,
      previewCredits: 0,
      perMinuteCredits: perMinute('elevenlabs'),
      perMinuteByEngine: { 'heygen-voice-1': perMinute('heygen'), elevenlabs_v3: perMinute('elevenlabs') },
    };
  }

  /** Stato di una voce in creazione; quando è pronta si svuota l'elenco in memoria, così compare tra le voci. */
  async designStatus(tenantId: string, userId: string, voiceId: string): Promise<{ status: 'PENDING' | 'ACTIVE' | 'FAILED'; previewUrl?: string; failureReason?: string }> {
    if (!(await this.canManage(tenantId, userId, voiceId)).ok) throw new NotFoundException('Voce non trovata');
    const st = await this.studio().voiceStatus(voiceId);
    if (st.status === 'ACTIVE') this.cache.clear();
    return st;
  }

  /**
   * Motore con cui si legge una voce HeyGen: quello scelto nello studio; altrimenti HeyGen Voice 1
   * per le voci create da descrizione (ElevenLabs le appiattisce) e il predefinito per le altre.
   */
  async engineOf(voiceId: string): Promise<HeygenEngine> {
    const hit = this.engineCache.get(voiceId);
    if (hit && Date.now() - hit.at < ENGINE_CACHE_MS) return hit.engine;
    const row = await this.prisma.podcastVoice.findUnique({ where: { voiceId }, select: { engine: true, mode: true } });
    const engine = isHeygenEngine(row?.engine) ? row.engine : row?.mode === 'design' ? 'heygen-voice-1' : defaultHeygenEngine();
    this.engineCache.set(voiceId, { at: Date.now(), engine });
    return engine;
  }

  /** Come si legge (e si conta nei crediti) la voce di ogni partecipante. */
  async readingOf(hosts: Array<{ key: string; voice: Pick<PodcastVoiceRef, 'provider' | 'id'> }>): Promise<(host: string) => { kind: AudioKind; engine?: HeygenEngine }> {
    const map = new Map<string, { kind: AudioKind; engine?: HeygenEngine }>();
    for (const h of hosts) {
      if (h.voice.provider !== 'heygen') map.set(h.key, { kind: 'polly' });
      else {
        const engine = await this.engineOf(h.voice.id);
        map.set(h.key, { kind: heygenAudioKind(engine), engine });
      }
    }
    return (host) => map.get(host) ?? { kind: 'polly' };
  }

  /** Sceglie il motore di una voce (proprietario o Knowkube). Le voci dell'account senza autore si registrano come «account». */
  async setEngine(tenantId: string, userId: string, voiceId: string, engine: HeygenEngine): Promise<{ engine: HeygenEngine }> {
    if (!isHeygenEngine(engine)) throw new BadRequestException('Motore non valido');
    const { ok } = await this.canManage(tenantId, userId, voiceId);
    if (!ok) throw new ForbiddenException('Si può cambiare solo il motore delle tue voci');
    const row = await this.prisma.podcastVoice.findUnique({ where: { voiceId } });
    if (row) await this.prisma.podcastVoice.update({ where: { voiceId }, data: { engine } });
    else {
      const v = (await this.allVoices('it-IT')).find((x) => x.provider === 'heygen' && x.id === voiceId && x.mine);
      if (!v) throw new NotFoundException('Voce non trovata');
      await this.prisma.podcastVoice.create({ data: { tenantId, userId, voiceId, name: v.name, language: v.language, mode: 'account', engine } });
    }
    this.engineCache.delete(voiceId);
    return { engine };
  }

  /**
   * Le voci dello studio. Ogni utente vede solo le sue; Knowkube vede tutte le voci dell'account
   * HeyGen con l'autore (utente e azienda), comprese quelle create prima dello studio.
   */
  async library(tenantId: string, userId: string): Promise<VoiceLibraryItem[]> {
    const heygen = this.heygen as unknown as { listOwnVoices?: () => Promise<Array<{ id: string; name: string; language?: string; status: string }>> } | null;
    if (!heygen?.listOwnVoices) return [];
    const remote = await heygen.listOwnVoices();
    const platform = this.isPlatform(tenantId);
    const rows = await this.prisma.podcastVoice.findMany({ where: platform ? {} : { tenantId, userId }, orderBy: { createdAt: 'desc' } });
    const byId = new Map(rows.map((r) => [r.voiceId, r]));
    const owners = platform ? await this.ownerLabels(rows) : new Map<string, NonNullable<VoiceLibraryItem['owner']>>();
    const items: VoiceLibraryItem[] = [];
    for (const v of remote) {
      const row = byId.get(v.id);
      if (!platform && !row) continue;
      items.push({
        voiceId: v.id,
        name: row?.name ?? v.name,
        language: row?.language ?? v.language,
        mode: row?.mode === 'clone' ? 'clone' : row?.mode === 'design' ? 'design' : 'account',
        engine: await this.engineOf(v.id),
        status: v.status,
        createdAt: row?.createdAt.toISOString(),
        ...(platform ? { owner: row && row.mode !== 'account' ? (owners.get(row.voiceId) ?? null) : null } : {}),
      });
    }
    return items;
  }

  /** Nome dell'autore e della sua azienda, per ogni voce (solo per Knowkube). */
  private async ownerLabels(rows: Array<{ voiceId: string; userId: string; tenantId: string }>): Promise<Map<string, NonNullable<VoiceLibraryItem['owner']>>> {
    const [users, tenants] = await Promise.all([
      this.prisma.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.userId))] } }, select: { id: true, displayName: true, email: true } }),
      this.prisma.tenant.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.tenantId))] } }, select: { id: true, name: true } }),
    ]);
    const u = new Map(users.map((x) => [x.id, x]));
    const t = new Map(tenants.map((x) => [x.id, x.name]));
    return new Map(
      rows.map((r) => {
        const user = u.get(r.userId);
        return [r.voiceId, { userId: r.userId, name: user?.displayName || user?.email || 'Utente eliminato', email: user?.email, tenantId: r.tenantId, tenantName: t.get(r.tenantId) ?? r.tenantId }];
      }),
    );
  }

  /** Tutte le voci per una lingua (in memoria per un'ora), senza filtri per utente. */
  private async allVoices(locale: string): Promise<PodcastVoiceOption[]> {
    let hit = this.cache.get(locale);
    if (!hit || Date.now() - hit.at >= CACHE_MS) {
      const [polly, heygen] = await Promise.all([this.listPolly(locale), this.listHeygen(locale)]);
      polly.sort((a, b) => a.name.localeCompare(b.name));
      const voices = [...polly, ...heygen];
      hit = { at: Date.now(), voices };
      // Non si conserva in cache un elenco vuoto: potrebbe essere un errore passeggero.
      if (voices.length > 0) this.cache.set(locale, hit);
    }
    return hit.voices;
  }

  /**
   * Voci che l'utente può scegliere: cataloghi + le proprie voci dello studio. Knowkube vede tutte
   * le voci dell'account, con l'autore.
   */
  async list(language: string, tenantId: string, userId?: string): Promise<PodcastVoiceOption[]> {
    const voices = await this.allVoices(podcastLocale(language));
    if (!voices.some((v) => v.mine)) return voices;
    if (this.isPlatform(tenantId)) {
      const rows = await this.prisma.podcastVoice.findMany({ where: { voiceId: { in: voices.filter((v) => v.mine).map((v) => v.id) } } });
      const owners = await this.ownerLabels(rows);
      return voices.map((v) => {
        const o = v.mine ? owners.get(v.id) : undefined;
        return o ? { ...v, owner: `${o.name} · ${o.tenantName}` } : v;
      });
    }
    const own = new Set(userId ? (await this.prisma.podcastVoice.findMany({ where: { tenantId, userId }, select: { voiceId: true } })).map((r) => r.voiceId) : []);
    return voices.filter((v) => !v.mine || own.has(v.id));
  }

  /** La voce si può usare in un podcast dell'azienda: cataloghi, voci di un utente dell'azienda (anche di un collega), tutte per Knowkube. */
  private async usable(voice: Pick<PodcastVoiceRef, 'provider' | 'id'>, locale: string, tenantId: string): Promise<PodcastVoiceOption | undefined> {
    const key = podcastVoiceKey(voice);
    const option = (await this.allVoices(locale)).find((v) => v.key === key);
    if (!option || !option.mine || this.isPlatform(tenantId)) return option;
    const row = await this.prisma.podcastVoice.findUnique({ where: { voiceId: option.id } });
    return row?.tenantId === tenantId ? option : undefined;
  }

  /** True se la voce è valida per la lingua e utilizzabile da quell'azienda. */
  async isValid(voice: Pick<PodcastVoiceRef, 'provider' | 'id'>, language: string, tenantId: string): Promise<boolean> {
    return Boolean(await this.usable(voice, podcastLocale(language), tenantId));
  }

  /**
   * Anteprima di una voce, uguale a come suonerà nella puntata. L'audio di prova di HeyGen è letto dal
   * suo motore originale: se le puntate usano un altro motore (ElevenLabs v3) si sintetizza una breve
   * prova con quel motore e la si conserva per riusarla.
   */
  async preview(tenantId: string, voice: Pick<PodcastVoiceRef, 'provider' | 'id'>, language: string, engineChoice?: HeygenEngine): Promise<{ url: string }> {
    const locale = podcastLocale(language);
    const option = await this.usable(voice, locale, tenantId);
    if (!option) throw new NotFoundException('Voce non disponibile per questa lingua');
    // Le voci HeyGen si fanno sentire col motore delle puntate (o con quello da confrontare), su un parlato colloquiale.
    const engine = option.provider === 'heygen' ? (engineChoice ?? (await this.engineOf(option.id))) : undefined;
    const key = `podcast-previews/v2/${tenantId}/${locale}-${option.provider}-${option.id}${engine ? `-${engine}` : ''}.mp3`;
    if (!(await this.storage.exists(key))) {
      const cfg = this.config.get('podcast', { infer: true });
      const text = SAMPLES[locale] ?? SAMPLES['en-US']!;
      const res = await this.speechFor(option.provider).synthesize({ text, language: locale, voice: option.id, engine: cfg.speechEngine, voiceEngine: engine });
      await this.storage.putObject(key, Buffer.from(res.bytes), { contentType: res.contentType });
      await this.meter.record(
        option.provider === 'heygen'
          ? { tenantId, courseId: null, provider: 'HEYGEN', model: heygenMeterModel(engine ?? 'heygen-voice-1'), unit: 'CHARACTERS', quantity: text.length, source: 'podcast_preview' }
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
