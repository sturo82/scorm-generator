'use client';

/**
 * Client OIDC lato browser: flusso Authorization Code + PKCE (RFC 7636), senza
 * dipendenze esterne (usa Web Crypto). Attivo quando NEXT_PUBLIC_AUTH_MODE=oidc;
 * altrimenti resta il login mock di sviluppo (vedi lib/auth.ts). I segreti del
 * client NON vivono qui: PKCE evita il client secret nel browser.
 *
 * Config via env pubbliche (build-time Next.js):
 *  - NEXT_PUBLIC_AUTH_MODE=oidc           abilita il flusso reale
 *  - NEXT_PUBLIC_OIDC_ISSUER              issuer dell'IdP (per discovery)
 *  - NEXT_PUBLIC_OIDC_CLIENT_ID           client pubblico (SPA)
 *  - NEXT_PUBLIC_OIDC_REDIRECT_URI        es. http://localhost:3100/auth/callback
 *  - NEXT_PUBLIC_OIDC_SCOPE               default "openid profile email"
 *  - NEXT_PUBLIC_OIDC_AUDIENCE            opzionale (Auth0: parametro audience)
 *  - NEXT_PUBLIC_OIDC_AUTH_DOMAIN         opzionale: dominio custom della login
 *        (es. auth.knowkube.com). Se presente, la pagina di login e lo scambio
 *        token avvengono su questo dominio brandizzato invece che sull'URL AWS;
 *        l'issuer (validazione `iss` del token) resta quello regionale di Cognito.
 */

export interface OidcConfig {
  issuer: string;
  clientId: string;
  redirectUri: string;
  scope: string;
  audience?: string;
  /** Host del dominio custom della login (senza schema), se configurato. */
  authDomain?: string;
}

const PKCE_KEY = 'scorm.oidc.pkce';
const STATE_KEY = 'scorm.oidc.state';

/** True se il flusso OIDC reale è configurato e attivo. */
export function isOidcEnabled(): boolean {
  return process.env.NEXT_PUBLIC_AUTH_MODE === 'oidc';
}

/**
 * URL dell'endpoint di logout di Cognito. Invalida la **sessione del pool**
 * (cookie su auth.knowkube.com): senza questo, il logout locale non basta e un
 * nuovo accesso rientra senza richiedere credenziali. `logout_uri` deve essere
 * tra gli "Allowed sign-out URLs" dell'app-client.
 *
 * Il `client_id` deve essere quello REALE dell'app-client (config runtime
 * dell'API): le variabili di build possono riferirsi a un client precedente e
 * Cognito risponde "Invalid request" sulla pagina di logout. Per questo la
 * config runtime si legge dall'API se non è già in cache (tab nuova, sessione
 * scaduta). Se non è disponibile ritorna null e si fa solo il logout locale:
 * meglio nessun logout del pool che una pagina di errore.
 */
export async function resolveOidcLogoutUrl(): Promise<string | null> {
  if (!isOidcEnabled()) return null;
  const redirectUri = process.env.NEXT_PUBLIC_OIDC_REDIRECT_URI;
  if (!redirectUri) return null;
  let runtime: RuntimeOidcConfig | null = null;
  try {
    runtime = await fetchRuntimeOidcConfig(3000);
  } catch {
    runtime = null;
  }
  const authDomain = runtime?.authDomain ?? undefined;
  const clientId = runtime?.clientId ?? undefined;
  if (!authDomain || !clientId) return null;
  // Torna alla pagina di login dopo il sign-out del pool.
  const logoutUri = new URL('/login', redirectUri).toString();
  const p = new URLSearchParams({ client_id: clientId, logout_uri: logoutUri });
  return `https://${authDomain}/logout?${p.toString()}`;
}
/** Risposta dell'endpoint runtime config OIDC dell'API (onboarding zero-touch). */
interface RuntimeOidcConfig {
  issuer: string | null;
  clientId: string | null;
  authDomain: string | null;
  scope: string;
  provisioned: boolean;
}

const RUNTIME_CFG_KEY = 'scorm.oidc.runtime';

/**
 * Config OIDC servita dall'API a RUNTIME (`GET /ecosystem/oidc-config`). Nel
 * modello zero-touch il client web OIDC è creato da Manager e noto solo dopo il
 * provisioning: il web non può avere issuer/clientId a build-time, quindi li
 * legge qui. Best-effort + cache per sessione; ritorna null se non disponibile
 * (si ricade sulle env build-time).
 */
async function fetchRuntimeOidcConfig(timeoutMs?: number): Promise<RuntimeOidcConfig | null> {
  const cached = sessionStorage.getItem(RUNTIME_CFG_KEY);
  if (cached) return JSON.parse(cached) as RuntimeOidcConfig;
  const apiBase = process.env.NEXT_PUBLIC_API_URL;
  if (!apiBase) return null;
  try {
    const res = await fetch(`${apiBase.replace(/\/$/, '')}/ecosystem/oidc-config`, {
      ...(timeoutMs ? { signal: AbortSignal.timeout(timeoutMs) } : {}),
    });
    if (!res.ok) return null;
    const doc = (await res.json()) as RuntimeOidcConfig;
    sessionStorage.setItem(RUNTIME_CFG_KEY, JSON.stringify(doc));
    return doc;
  } catch {
    return null;
  }
}

/**
 * Config OIDC effettiva. Precedenza: config RUNTIME dall'API (zero-touch) →
 * env build-time (fallback/modalità manuale). `redirectUri` e `authDomain`
 * restano dalle env se il runtime non li fornisce. Async perché può interrogare
 * l'API.
 */
export async function getOidcConfig(): Promise<OidcConfig> {
  const runtime = await fetchRuntimeOidcConfig();

  const issuer = runtime?.issuer ?? process.env.NEXT_PUBLIC_OIDC_ISSUER;
  const clientId = runtime?.clientId ?? process.env.NEXT_PUBLIC_OIDC_CLIENT_ID;
  const redirectUri = process.env.NEXT_PUBLIC_OIDC_REDIRECT_URI;
  if (!issuer || !clientId || !redirectUri) {
    throw new Error(
      'OIDC abilitato ma issuer/clientId (runtime o env) o REDIRECT_URI mancanti',
    );
  }
  return {
    issuer: issuer.replace(/\/$/, ''),
    clientId,
    redirectUri,
    scope: runtime?.scope ?? process.env.NEXT_PUBLIC_OIDC_SCOPE ?? 'openid profile email',
    // Cognito usa client_id come audience: coincide con clientId risolto a runtime.
    audience: process.env.NEXT_PUBLIC_OIDC_AUDIENCE,
    authDomain:
      runtime?.authDomain ?? process.env.NEXT_PUBLIC_OIDC_AUTH_DOMAIN ?? undefined,
  };
}

/**
 * Se è configurato un dominio custom della login, riscrive l'host di un endpoint
 * OIDC (authorize/token) scoperto dal discovery verso quel dominio. Cognito serve
 * entrambi gli endpoint anche sul custom domain, mantenendo lo stesso path.
 */
function applyAuthDomain(endpoint: string, authDomain?: string): string {
  if (!authDomain) return endpoint;
  const u = new URL(endpoint);
  u.host = authDomain;
  return u.toString();
}

interface Discovery {
  authorization_endpoint: string;
  token_endpoint: string;
}

/** Scarica i metadata OIDC (.well-known). Cache in sessionStorage per sessione. */
async function discover(issuer: string): Promise<Discovery> {
  const cacheKey = `scorm.oidc.disc.${issuer}`;
  const cached = sessionStorage.getItem(cacheKey);
  if (cached) return JSON.parse(cached) as Discovery;
  const res = await fetch(`${issuer}/.well-known/openid-configuration`);
  if (!res.ok) throw new Error(`OIDC discovery fallita: ${res.status}`);
  const doc = (await res.json()) as Discovery;
  sessionStorage.setItem(cacheKey, JSON.stringify(doc));
  return doc;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let str = '';
  for (const b of bytes) str += String.fromCharCode(b);
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomString(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

async function sha256Challenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64UrlEncode(new Uint8Array(digest));
}

/**
 * Avvia il flusso: genera PKCE + state, li salva in sessionStorage e reindirizza
 * all'authorization endpoint dell'IdP.
 */
export async function beginLogin(options?: { loginHint?: string }): Promise<void> {
  const config = await getOidcConfig();
  const discovered = await discover(config.issuer);
  const authorization_endpoint = applyAuthDomain(
    discovered.authorization_endpoint,
    config.authDomain,
  );

  const verifier = randomString(32);
  const challenge = await sha256Challenge(verifier);
  const state = randomString(16);
  sessionStorage.setItem(PKCE_KEY, verifier);
  sessionStorage.setItem(STATE_KEY, state);

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    scope: config.scope,
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  });
  if (config.audience) params.set('audience', config.audience);
  // Opzionale: pre-popola l'email nel form Cognito (passato dall'hub di Manager
  // come login_hint). Non tocca lo state/PKCE, che restano generati e validati
  // qui lato prodotto.
  if (options?.loginHint) params.set('login_hint', options.loginHint);

  window.location.assign(`${authorization_endpoint}?${params.toString()}`);
}

export interface OidcTokens {
  accessToken: string;
  idToken?: string;
  expiresIn?: number;
}

/**
 * Completa il flusso: valida lo state, scambia il code con i token via PKCE
 * (nessun client secret). Da chiamare nella pagina /auth/callback.
 */
export async function completeLogin(search: string): Promise<OidcTokens> {
  const config = await getOidcConfig();
  const url = new URLSearchParams(search);
  const code = url.get('code');
  const returnedState = url.get('state');
  const error = url.get('error');
  if (error) throw new Error(`Errore dall'IdP: ${error} ${url.get('error_description') ?? ''}`);
  if (!code) throw new Error('Callback OIDC senza authorization code');

  const expectedState = sessionStorage.getItem(STATE_KEY);
  if (!expectedState || expectedState !== returnedState) {
    throw new Error('State OIDC non valido (possibile CSRF)');
  }
  const verifier = sessionStorage.getItem(PKCE_KEY);
  if (!verifier) throw new Error('Code verifier PKCE assente');

  const discovered = await discover(config.issuer);
  const token_endpoint = applyAuthDomain(discovered.token_endpoint, config.authDomain);
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: config.redirectUri,
    client_id: config.clientId,
    code_verifier: verifier,
  });
  const res = await fetch(token_endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  if (!res.ok) throw new Error(`Scambio token fallito: ${res.status}`);
  const json = (await res.json()) as {
    access_token: string;
    id_token?: string;
    expires_in?: number;
  };

  sessionStorage.removeItem(PKCE_KEY);
  sessionStorage.removeItem(STATE_KEY);

  return {
    accessToken: json.access_token,
    idToken: json.id_token,
    expiresIn: json.expires_in,
  };
}

/** Decodifica (senza verifica di firma) il payload di un JWT per i claim UI. */
export function decodeJwtPayload(token: string): Record<string, unknown> {
  const part = token.split('.')[1];
  if (!part) return {};
  const padded = part.replace(/-/g, '+').replace(/_/g, '/');
  try {
    return JSON.parse(decodeURIComponent(escape(atob(padded)))) as Record<string, unknown>;
  } catch {
    try {
      return JSON.parse(atob(padded)) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
}
