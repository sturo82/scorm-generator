import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { StartAutopilot, type StartAutopilot as StartAutopilotType } from '@scorm/contracts';
import { CurrentContext, type AuthContext } from '../auth/auth-context.js';
import { Roles } from '../auth/roles.decorator.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { AutopilotService, libraryAutopilotId } from './autopilot.service.js';
import { AvatarAccessService } from './avatar-access.service.js';

/** Generazione automatica del corso: avvio, stato, ripresa dopo la revisione, annullamento. */
@Controller('courses/:courseId/autopilot')
export class AutopilotController {
  constructor(
    private readonly autopilot: AutopilotService,
    private readonly avatarAccess: AvatarAccessService,
  ) {}

  @Get()
  status(@CurrentContext() ctx: AuthContext, @Param('courseId') courseId: string) {
    return this.autopilot.status(ctx.tenant.tenantId, courseId);
  }

  @Post()
  @Roles('EDITOR')
  async start(
    @CurrentContext() ctx: AuthContext,
    @Param('courseId') courseId: string,
    @Body(new ZodValidationPipe(StartAutopilot)) body: StartAutopilotType,
  ) {
    // Gli avatar dell'account sono solo di chi ne ha accesso; quelli del catalogo sono di tutti.
    if (body.slides) {
      await this.avatarAccess.assertAvatarUsable({ tenantId: ctx.tenant.tenantId, userId: ctx.userId, role: ctx.role }, body.slides.avatarId);
      // La tariffa segue l'avatar vero, non quanto dichiarato dalla richiesta.
      body.slides.avatarType = await this.avatarAccess.billingType(body.slides.avatarId);
    }
    return this.autopilot.start(ctx, courseId, body);
  }

  @Post('resume')
  @Roles('EDITOR')
  resume(@CurrentContext() ctx: AuthContext, @Param('courseId') courseId: string) {
    return this.autopilot.resume(ctx.tenant.tenantId, courseId);
  }

  @Post('cancel')
  @Roles('EDITOR')
  cancel(@CurrentContext() ctx: AuthContext, @Param('courseId') courseId: string) {
    return this.autopilot.cancel(ctx.tenant.tenantId, courseId);
  }

  @Post('dismiss')
  dismiss(@CurrentContext() ctx: AuthContext, @Param('courseId') courseId: string) {
    return this.autopilot.dismiss(ctx.tenant.tenantId, courseId);
  }
}

/**
 * Generazione automatica di un video avatar della libreria (nessun corso): copioni → revisione
 * facoltativa → clip con l'avatar → montaggio. Stesso flusso del corso, sullo stesso import.
 */
@Controller('library/videos/:importId/autopilot')
export class LibraryAutopilotController {
  constructor(
    private readonly autopilot: AutopilotService,
    private readonly avatarAccess: AvatarAccessService,
  ) {}
  @Get()
  status(@CurrentContext() ctx: AuthContext, @Param('importId') importId: string) {
    return this.autopilot.status(ctx.tenant.tenantId, libraryAutopilotId(importId));
  }
  @Post()
  @Roles('EDITOR')
  async start(
    @CurrentContext() ctx: AuthContext,
    @Param('importId') importId: string,
    @Body(new ZodValidationPipe(StartAutopilot)) body: StartAutopilotType,
  ) {
    if (body.slides) {
      await this.avatarAccess.assertAvatarUsable({ tenantId: ctx.tenant.tenantId, userId: ctx.userId, role: ctx.role }, body.slides.avatarId);
      body.slides.avatarType = await this.avatarAccess.billingType(body.slides.avatarId);
    }
    return this.autopilot.start(ctx, libraryAutopilotId(importId), body);
  }
  @Post('resume')
  @Roles('EDITOR')
  resume(@CurrentContext() ctx: AuthContext, @Param('importId') importId: string) {
    return this.autopilot.resume(ctx.tenant.tenantId, libraryAutopilotId(importId));
  }
  @Post('cancel')
  @Roles('EDITOR')
  cancel(@CurrentContext() ctx: AuthContext, @Param('importId') importId: string) {
    return this.autopilot.cancel(ctx.tenant.tenantId, libraryAutopilotId(importId));
  }
  @Post('dismiss')
  dismiss(@CurrentContext() ctx: AuthContext, @Param('importId') importId: string) {
    return this.autopilot.dismiss(ctx.tenant.tenantId, libraryAutopilotId(importId));
  }
}
