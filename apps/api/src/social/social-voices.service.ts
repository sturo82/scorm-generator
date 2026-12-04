import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import type { SpeechProvider } from '@scorm/domain';
import type { SocialVoiceOption } from '@scorm/contracts';
import { SOCIAL_DEFAULT_VOICE, SOCIAL_HEYGEN_SPEECH } from './social.constants.js';

const CACHE_MS = 10 * 60_000;

/** Voci tra cui scegliere per i video del filone, con l'ascolto di prova. */
@Injectable()
export class SocialVoicesService {
  private readonly logger = new Logger(SocialVoicesService.name);
  private readonly cache = new Map<string, { at: number; list: SocialVoiceOption[] }>();

  constructor(@Optional() @Inject(SOCIAL_HEYGEN_SPEECH) private readonly heygen: SpeechProvider | null = null) {}

  async list(language: string): Promise<SocialVoiceOption[]> {
    const lang = (language || 'it').slice(0, 2).toLowerCase();
    const hit = this.cache.get(lang);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.list;
    const out: SocialVoiceOption[] = [];
    if (this.heygen?.listVoices) {
      try {
        const voices = await this.heygen.listVoices({ language: lang });
        for (const v of voices) {
          // Le voci proprie sono create per la lingua dell'azienda: niente avviso di accento.
          out.push({ provider: 'heygen', id: v.id, name: v.name, gender: v.gender, previewUrl: v.previewUrl ?? null, mine: v.mine === true, accent: v.mine === true ? false : v.accent === true });
        }
      } catch (err) {
        this.logger.warn(`Voci HeyGen non disponibili: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    // Prima la voce predefinita, poi le voci proprie dell'azienda, poi le madrelingua, poi le altre.
    out.sort((a, b) => Number(b.id === SOCIAL_DEFAULT_VOICE.id) - Number(a.id === SOCIAL_DEFAULT_VOICE.id) || Number(b.mine) - Number(a.mine) || Number(a.accent) - Number(b.accent) || a.name.localeCompare(b.name));
    // Riserva sempre disponibile: la voce sintetica standard.
    out.push({ provider: 'polly', id: 'default', name: 'Voce standard (sintetica)', gender: 'female', previewUrl: null, mine: false, accent: false });
    this.cache.set(lang, { at: Date.now(), list: out });
    return out;
  }
}
