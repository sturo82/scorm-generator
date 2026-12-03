const NETWORK = 'Connessione assente o server non raggiungibile. Controlla la rete e riprova. Se l’operazione era lunga, controlla prima che non sia già stata completata.';
const TIMEOUT = 'Il server sta impiegando troppo tempo. L’operazione potrebbe essere comunque in corso: controlla tra qualche minuto prima di rifarla.';
const UNEXPECTED = 'Errore imprevisto del server. Riprova; se si ripete, contatta l’assistenza Coach indicando l’ora.';
const GATEWAY = 'Il servizio è temporaneamente non raggiungibile. Riprova tra poco.';

/**
 * Messaggio leggibile da un errore dell'API ("API 403: {...}"), dalla rete o da un timeout: il testo del
 * server se è comprensibile, altrimenti una spiegazione con il passo successivo. Usa `fallback` solo
 * quando non c'è nulla di meglio.
 */
export function apiErrorText(err: unknown, fallback = 'Operazione non riuscita'): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const name = err instanceof Error ? err.name : '';
  const m = /^API (\d+):?\s*/.exec(raw);
  if (!m) {
    if (name === 'AbortError' || name === 'TimeoutError') return TIMEOUT;
    if (/Failed to fetch|NetworkError|Load failed|network request failed/i.test(raw)) return NETWORK;
    return raw && raw.length < 240 ? raw : fallback;
  }
  const status = Number(m[1]);
  const body = raw.slice(m[0].length);
  let msg = body;
  try {
    const j = JSON.parse(body) as { message?: string | string[] };
    if (j?.message) msg = Array.isArray(j.message) ? j.message.join('. ') : j.message;
  } catch {
    // Testo semplice o JSON troncato: si prova a estrarre il campo "message".
    const t = /"message"\s*:\s*"((?:[^"\\]|\\.)*)/.exec(body);
    if (t) msg = t[1]!.replace(/\\"/g, '"');
  }
  msg = msg.trim();
  if (status === 0) return NETWORK;
  if (status === 403 && /ruolo/i.test(msg)) return 'Serve il ruolo di amministratore dell’azienda per questa operazione.';
  if (status === 409 && /Unique constraint|already exists|esiste già/i.test(msg)) return 'Esiste già un elemento con questo nome.';
  if (status === 401) return 'Sessione scaduta: accedi di nuovo.';
  if (status === 413) return 'Il file è troppo grande.';
  if (/^</.test(msg) || /<html/i.test(body)) return GATEWAY;
  if (status === 408 || status === 504) return msg && msg.length < 240 && !/gateway|timeout/i.test(msg) ? msg : TIMEOUT;
  if (status === 429) return msg && msg.length < 240 ? msg : 'Troppe richieste: attendi circa un minuto e riprova.';
  if (status >= 500 && (!msg || /^internal server error$/i.test(msg) || /bad gateway|service unavailable/i.test(msg))) {
    return status === 500 ? UNEXPECTED : GATEWAY;
  }
  return msg && msg.length < 240 ? msg : fallback;
}
