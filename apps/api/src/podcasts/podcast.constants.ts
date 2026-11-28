/** Token di iniezione del modulo podcast. */
export const PODCAST_SPEECH = 'PODCAST_SPEECH';
export const PODCAST_FEED = 'PODCAST_FEED';
/** Modello di linguaggio dei podcast (copioni e controllo di realismo). */
export const PODCAST_LLM = 'PODCAST_LLM';
/** Voce HeyGen (catalogo e cloni dell'account); null se HeyGen non è configurato. */
export const PODCAST_HEYGEN_SPEECH = 'PODCAST_HEYGEN_SPEECH';
/** Motore delle voci HeyGen: ElevenLabs v3 (scelto all'ascolto); HEYGEN_TTS_ENGINE="" torna a heygen-voice-1. */
export const heygenTtsEngine = (): string => process.env['HEYGEN_TTS_ENGINE'] ?? 'elevenlabs_v3';
