import type { SocialVoice } from '@scorm/contracts';

/** Voce HeyGen per i video dei social (con i tempi parola per parola). Assente se manca la chiave HeyGen. */
export const SOCIAL_HEYGEN_SPEECH = Symbol('SOCIAL_HEYGEN_SPEECH');

/**
 * Voce predefinita dei social: una voce italiana naturale dell'account HeyGen («Oscar engaging»). Si cambia con
 * SOCIAL_DEFAULT_VOICE_ID, e ogni filone può sceglierne un'altra.
 */
export const SOCIAL_DEFAULT_VOICE: SocialVoice = {
  provider: 'heygen',
  id: process.env['SOCIAL_DEFAULT_VOICE_ID'] || 'b45ef72328394aeb87863244b3252d04',
  name: process.env['SOCIAL_DEFAULT_VOICE_NAME'] || 'Oscar',
};
