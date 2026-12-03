import { Module } from '@nestjs/common';
import { MediaLibraryModule } from '../media-library/media-library.module.js';
import { VideosService } from './videos.service.js';
import { VideosController } from './videos.controller.js';

@Module({
  imports: [MediaLibraryModule],
  controllers: [VideosController],
  providers: [VideosService],
  exports: [VideosService],
})
export class VideosModule {}
