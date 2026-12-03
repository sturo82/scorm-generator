import { Module } from '@nestjs/common';
import { KnowledgeModule } from '../knowledge/knowledge.module.js';
import { SocialController } from './social.controller.js';
import { SocialMediaService } from './social-media.service.js';
import { SocialPublishService } from './social-publish.service.js';
import { SocialService } from './social.service.js';

/** Social, Livello 1: filoni, uscite, video per formato, kit e invio all'integrazione. */
@Module({
  imports: [KnowledgeModule],
  controllers: [SocialController],
  providers: [SocialService, SocialMediaService, SocialPublishService],
})
export class SocialModule {}
