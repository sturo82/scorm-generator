/**
 * Errori di dominio. Gli adapter traducono gli errori specifici del provider
 * in queste classi, così che la logica di dominio non dipenda da dettagli
 * infrastrutturali (Requisito 10.1).
 */

export class DomainError extends Error {
  readonly code: string;

  constructor(message: string, code: string, cause?: unknown) {
    // Usa l'opzione standard `cause` di Error (ES2022).
    super(message, cause !== undefined ? { cause } : undefined);
    this.name = new.target.name;
    this.code = code;
  }
}

/** Tipo di problema di un provider esterno (AI, voce, immagini, video): decide se ritentare e cosa dire all'utente. */
export type ProviderErrorKind =
  | 'rate_limited'
  | 'too_long'
  | 'content_filtered'
  | 'access_denied'
  | 'timeout'
  | 'quota'
  | 'bad_input'
  | 'unavailable';

/** Cosa dire all'utente per ogni tipo di problema: in italiano, senza nomi di fornitori, con il passo successivo. */
export const PROVIDER_ERROR_MESSAGE: Record<ProviderErrorKind, string> = {
  rate_limited: 'Il servizio AI è molto richiesto in questo momento. Attendi circa un minuto e riprova.',
  too_long: 'Il contenuto è troppo lungo per l’AI. Riduci il testo o i documenti usati e riprova.',
  content_filtered: 'Il contenuto è stato bloccato dai filtri di sicurezza del servizio AI. Riformula il testo, evitando descrizioni esplicite, e riprova.',
  access_denied: 'Il servizio AI non è raggiungibile per un problema di configurazione. Contatta l’assistenza Coach.',
  timeout: 'Il servizio AI ha impiegato troppo tempo a rispondere. Riprova tra poco.',
  quota: 'I crediti o il limite del servizio AI sono esauriti. Contatta l’assistenza Coach.',
  bad_input: 'Il servizio AI ha rifiutato la richiesta perché i dati non sono validi. Controlla il contenuto e riprova.',
  unavailable: 'Il servizio AI non è disponibile al momento. Riprova tra poco.',
};

/** Tipi di problema che passano da soli: ha senso riprovare dopo un'attesa. */
export const RETRYABLE_PROVIDER_ERRORS: ReadonlySet<ProviderErrorKind> = new Set(['rate_limited', 'timeout', 'unavailable']);

/**
 * Riconosce il tipo di problema da un errore grezzo di un fornitore (nome dell'eccezione AWS, codice HTTP,
 * testo del messaggio). Ordine: dal più specifico al più generico.
 */
export function classifyProviderError(cause: unknown): ProviderErrorKind {
  const c = (cause ?? {}) as { name?: unknown; message?: unknown; $metadata?: { httpStatusCode?: number }; status?: unknown; code?: unknown };
  const name = typeof c.name === 'string' ? c.name : '';
  const text = `${name} ${typeof c.code === 'string' ? c.code : ''} ${cause instanceof Error ? cause.message : typeof cause === 'string' ? cause : typeof c.message === 'string' ? c.message : ''}`;
  const status = c.$metadata?.httpStatusCode ?? (typeof c.status === 'number' ? c.status : undefined);
  if (/content[ _-]?filter|guardrail|safety|moderation|nsfw|blocked by/i.test(text)) return 'content_filtered';
  if (/Throttl|TooManyRequests|rate[ _-]?(limit|exceeded)|too many requests|\b429\b/i.test(text) || status === 429) return 'rate_limited';
  if (/TextLengthExceeded|too long|too many tokens|input is too|exceeds? the (maximum|max)|maximum (context|input)|context (length|window)|prompt.*(length|too)/i.test(text)) return 'too_long';
  if (/AccessDenied|UnrecognizedClient|ExpiredToken|InvalidSignature|InvalidClientTokenId|not authorized|unauthorized|forbidden|api key|\b40[13]\b/i.test(text) || status === 401 || status === 403) return 'access_denied';
  if (/insufficient|credit|quota|balance|payment/i.test(text) || status === 402) return 'quota';
  if (/Timeout|timed? ?out|ETIMEDOUT|ECONNRESET|aborted|AbortError/i.test(text) || status === 408 || status === 504) return 'timeout';
  if (/ValidationException|InvalidSsml|BadRequest|invalid|unsupported/i.test(text) || status === 400 || status === 422) return 'bad_input';
  return 'unavailable';
}

/**
 * Il provider non è disponibile (rete, rate limit, errore interno). Il `message` è già il testo da mostrare
 * all'utente (in base al tipo di problema); il dettaglio tecnico resta in `cause` e nei log.
 */
export class ProviderUnavailableError extends DomainError {
  readonly provider: string;
  readonly kind: ProviderErrorKind;
  constructor(provider: string, cause?: unknown, kind?: ProviderErrorKind) {
    const k = kind ?? classifyProviderError(cause);
    super(PROVIDER_ERROR_MESSAGE[k], 'provider_unavailable', cause);
    this.provider = provider;
    this.kind = k;
  }
  get retryable(): boolean {
    return RETRYABLE_PROVIDER_ERRORS.has(this.kind);
  }
}

/** Input non valido rispetto alle regole di dominio. */
export class ValidationError extends DomainError {
  constructor(message: string, cause?: unknown) {
    super(message, 'validation_error', cause);
  }
}

/** Risorsa non trovata (documento, oggetto, job). */
export class NotFoundError extends DomainError {
  constructor(resource: string, cause?: unknown) {
    super(`Risorsa non trovata: ${resource}`, 'not_found', cause);
  }
}

/** Formato di file non supportato in ingestion (Requisito 3.2). */
export class UnsupportedFormatError extends DomainError {
  constructor(mime: string, cause?: unknown) {
    super(`Formato non supportato: ${mime}`, 'unsupported_format', cause);
  }
}
