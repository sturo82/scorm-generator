import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, Post, Put, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  AttachImageAsset,
  UpdateImageAsset,
  type AttachImageAsset as AttachImageAssetType,
  type UpdateImageAsset as UpdateImageAssetType,
} from '@scorm/contracts';
import { CurrentContext, type AuthContext } from '../auth/auth-context.js';
import { Roles } from '../auth/roles.decorator.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { ImagesService } from './images.service.js';

/** Libreria immagini del tenant: elenco con i luoghi d'uso, upload, modifica, eliminazione e riuso. */
@Controller('media/images')
export class ImagesController {
  constructor(private readonly images: ImagesService) {}

  @Get()
  list(@CurrentContext() ctx: AuthContext) {
    return this.images.list(ctx.tenant.tenantId);
  }

  @Post('upload')
  @Roles('EDITOR')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 8 * 1024 * 1024 } }))
  upload(@CurrentContext() ctx: AuthContext, @UploadedFile() file: { mimetype: string; buffer: Buffer; originalname?: string } | undefined) {
    if (!file) throw new BadRequestException('Nessun file ricevuto (campo "file")');
    return this.images.upload(ctx.tenant.tenantId, { mimeType: file.mimetype, content: file.buffer, filename: file.originalname });
  }

  @Put(':id')
  @Roles('EDITOR')
  update(@CurrentContext() ctx: AuthContext, @Param('id') id: string, @Body(new ZodValidationPipe(UpdateImageAsset)) body: UpdateImageAssetType) {
    return this.images.update(ctx.tenant.tenantId, id, body);
  }

  @Delete(':id')
  @Roles('EDITOR')
  @HttpCode(204)
  async remove(@CurrentContext() ctx: AuthContext, @Param('id') id: string) {
    await this.images.delete(ctx.tenant.tenantId, id);
  }

  @Post(':id/attach')
  @Roles('EDITOR')
  attach(@CurrentContext() ctx: AuthContext, @Param('id') id: string, @Body(new ZodValidationPipe(AttachImageAsset)) body: AttachImageAssetType) {
    return this.images.attach(ctx.tenant.tenantId, id, body);
  }
}
