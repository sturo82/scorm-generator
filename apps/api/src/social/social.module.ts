import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ImageProvider, SpeechProvider } from '@scorm/domain';
import { BedrockImageProvider } from '@scorm/adapters/bedrock';
import { HeygenSpeechProvider } from '@scorm/adapters/heygen';
import type { AppConfig } from '../config/configuration.js';
import { KnowledgeModule } from '../knowledge/knowledge.module.js';
import { SocialController } from './social.controller.js';
import { SocialMediaService } from './social-media.service.js';
import { SocialPublishService } from './social-publish.service.js';
import { SocialVoicesService } from './social-voices.service.js';
import { SocialService } from './social.service.js';
import { SOCIAL_HEYGEN_SPEECH, SOCIAL_PREMIUM_IMAGES } from './social.constants.js';
/** Voce naturale dei video (HeyGen Voice 1, con i tempi di ogni parola): solo se c'è la chiave HeyGen. */
const socialHeygenSpeech = {
  provide: SOCIAL_HEYGEN_SPEECH,
  inject: [ConfigService],
  useFactory: (config: ConfigService<AppConfig, true>): SpeechProvider | null => {
    const h = config.get('heygen', { infer: true });
    return h.apiKey ? new HeygenSpeechProvider({ apiKey: h.apiKey, baseUrl: h.baseUrl }) : null;
  },
};
/** Immagini Premium dei social: lo stesso Bedrock delle immagini normali, con il modello migliore. */
const socialPremiumImages = {
  provide: SOCIAL_PREMIUM_IMAGES,
  inject: [ConfigService],
  useFactory: (config: ConfigService<AppConfig, true>): ImageProvider | null => {
    const media = config.get('media', { infer: true });
    if (config.get('providers', { infer: true }).image !== 'bedrock' || !media.premiumImageModelId) return null;
    const bedrock = config.get('bedrock', { infer: true });
    return new BedrockImageProvider({
      modelId: media.premiumImageModelId,
      region: media.region,
      outputFormat: media.imageFormat,
      accessKeyId: bedrock.accessKeyId,
      secretAccessKey: bedrock.secretAccessKey,
      sessionToken: bedrock.sessionToken,
    });
  },
};
/** Social, Livello 1: filoni, uscite, video per formato, kit e invio all'integrazione. */
@Module({
  imports: [KnowledgeModule],
  controllers: [SocialController],
  providers: [SocialService, SocialMediaService, SocialPublishService, SocialVoicesService, socialHeygenSpeech, socialPremiumImages],
})
export class SocialModule {}
