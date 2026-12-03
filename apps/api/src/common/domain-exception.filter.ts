import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { DomainError, ProviderUnavailableError, type ProviderErrorKind } from '@scorm/domain';

const PROVIDER_STATUS: Record<ProviderErrorKind, number> = {
  rate_limited: HttpStatus.TOO_MANY_REQUESTS,
  too_long: HttpStatus.UNPROCESSABLE_ENTITY,
  content_filtered: HttpStatus.UNPROCESSABLE_ENTITY,
  bad_input: HttpStatus.UNPROCESSABLE_ENTITY,
  access_denied: HttpStatus.SERVICE_UNAVAILABLE,
  quota: HttpStatus.SERVICE_UNAVAILABLE,
  timeout: HttpStatus.GATEWAY_TIMEOUT,
  unavailable: HttpStatus.SERVICE_UNAVAILABLE,
};

const DOMAIN_STATUS: Record<string, number> = {
  validation_error: HttpStatus.UNPROCESSABLE_ENTITY,
  not_found: HttpStatus.NOT_FOUND,
  unsupported_format: HttpStatus.UNSUPPORTED_MEDIA_TYPE,
};

/**
 * Trasforma gli errori di dominio (provider AI, formati, risorse) in risposte con un messaggio da mostrare
 * all'utente e, quando serve, il tempo di attesa. Senza questo filtro uscirebbero tutti come 500 muti.
 */
@Catch(DomainError)
export class DomainExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('DomainError');

  catch(err: DomainError, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const cause = (err as { cause?: unknown }).cause;
    const detail = cause instanceof Error ? `${cause.name}: ${cause.message}` : cause ? String(cause) : '';
    if (err instanceof ProviderUnavailableError) {
      const status = PROVIDER_STATUS[err.kind];
      this.logger.warn(`${err.provider} (${err.kind}): ${detail.slice(0, 400)}`);
      if (err.kind === 'rate_limited') res.setHeader('Retry-After', '30');
      res.status(status).json({ statusCode: status, message: err.message, code: err.code, kind: err.kind, retryable: err.retryable });
      return;
    }
    const status = DOMAIN_STATUS[err.code] ?? HttpStatus.INTERNAL_SERVER_ERROR;
    if (status >= 500) this.logger.error(`${err.code}: ${err.message} ${detail.slice(0, 400)}`);
    res.status(status).json({ statusCode: status, message: err.message, code: err.code, retryable: false });
  }
}
