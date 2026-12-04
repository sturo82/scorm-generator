import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { SpeechProvider } from '@scorm/domain';
import { HeygenSpeechProvider } from '@scorm/adapters/heygen';
import type { AppConfig } from '../config/configuration.js';
import { KnowledgeModule } from '../knowledge/knowledge.module.js';
import { SocialController } from './social.controller.js';
import { SocialMediaService } from './social-media.service.js';
import { SocialPublishService } from './social-publish.service.js';
import { SocialVoicesService } from './social-voices.service.js';
import { SocialService } from './social.service.js';
import { SOCIAL_HEYGEN_SPEECH } from './social.constants.js';

/** Voce naturale dei video (HeyGen Voice 1, con i tempi di ogni parola): solo se c'è la chiave HeyGen. */
const socialHeygenSpeech = {
  provide: SOCIAL_HEYGEN_SPEECH,
  inject: [ConfigService],
  useFactory: (config: ConfigService<AppConfig, true>): SpeechProvider | null => {
    const h = config.get('heygen', { infer: true });
    return h.apiKey ? new HeygenSpeechProvider({ apiKey: h.apiKey, baseUrl: h.baseUrl }) : null;
  },
};

/** Social, Livello 1: filoni, uscite, video per formato, kit e invio all'integrazione. */
@Module({
  imports: [KnowledgeModule],
  controllers: [SocialController],
  providers: [SocialService, SocialMediaService, SocialPublishService, SocialVoicesService, socialHeygenSpeech],
})
export class SocialModule {}
