import { Module } from '@nestjs/common';
import { ImagesController } from './images.controller.js';
import { ImagesService } from './images.service.js';
import { MediaUsageService } from './media-usage.service.js';

@Module({
  controllers: [ImagesController],
  providers: [ImagesService, MediaUsageService],
  exports: [MediaUsageService],
})
export class MediaLibraryModule {}
