/**
 * Configurazione dell'applicazione, caricata da variabili d'ambiente.
 * I segreti dei provider restano server-side (Requisito 10.5 / 12).
 */
export interface AppConfig {
  port: number;
  databaseUrl: string;
  /** Provider attivi, selezionabili per ambiente (Requisito 10.4). */
  providers: {
    llm: 'bedrock' | 'mock';
    embeddings: 'bedrock' | 'mock';
    vectorStore: 'pgvector' | 'in-memory';
    objectStorage: 's3' | 'local';
    jobQueue: 'sqs' | 'in-memory';
    /** Generazione immagini (Stability su Bedrock) e audio (Polly). */
    image: 'bedrock' | 'mock';
    speech: 'polly' | 'mock';
    /** Trascrizione automatica video (Amazon Transcribe). */
    transcription: 'transcribe' | 'mock';
  };
  auth: {
    /** Provider di autenticazione (Requisito 1 / 10). */
    provider: 'jwt' | 'oidc' | 'dev';
    jwtSecret: string;
    jwtIssuer: string;
    jwtAudience: string;
    /** OIDC: issuer e audience dell'IdP (quando provider = 'oidc'). */
    oidcIssuer?: string;
    oidcAudience?: string;
    oidcJwksUri?: string;
    /** OIDC: claim del tenant (CSV, provati in ordine). Default per Cognito. */
    oidcTenantClaim?: string;
    /** OIDC: impone token_use ("access" | "id"), utile con Cognito. */
    oidcTokenUse?: 'access' | 'id';
    /**
     * Spazio personale: accetta utenti senza company (token privo del claim tenant) e li ospita in un
     * tenant individuale pagato dal loro wallet personale. Richiede anche il wallet attivo.
     */
    personalSpaceEnabled: boolean;
  };
  /**
   * Integrazioni B2B (accesso macchina-a-macchina via OAuth2 client-credentials).
   * I token di servizio sono JWT HS256 firmati da noi con `jwtSecret` (chiave
   * dedicata, distinta dall'auth utente): rappresentano un IntegrationClient,
   * non una persona. Separati dal flusso SSO (Cognito), che resta per gli utenti.
   */
  integration: {
    jwtSecret: string;
    issuer: string;
    audience: string;
    /** Durata (secondi) dell'access token di servizio. */
    tokenTtlSec: number;
  };
  /**
   * SSO via ticket (Scenario 2): una piattaforma terza, autenticata con la sua
   * API key, emette un ticket monouso per un utente; il browser dell'utente lo
   * scambia con una sessione nella nostra web app. Il token utente risultante è
   * un JWT HS256 firmato con `userJwtSecret` (chiave dedicata).
   */
  sso: {
    userJwtSecret: string;
    issuer: string;
    audience: string;
    /** Durata (secondi) dell'access token utente emesso dal redeem. */
    userTokenTtlSec: number;
    /** Durata (secondi) del ticket monouso (breve). */
    ticketTtlSec: number;
    /** Ruolo massimo che una terza parte può assegnare via SSO (mai OWNER). */
    maxRole: 'ADMIN' | 'EDITOR' | 'VIEWER';
  };
  /**
   * Ecosistema Knowkube (lato CONSUMER): K Scorm consuma i servizi di Manager
   * (fonte di verità per entitlement e wallet) via OAuth2 client-credentials.
   * Separato da `integration`/`sso`, che sono il lato SERVER (K Scorm come IdP
   * per terze parti). Default: disabilitato/soft, così è sicuro in produzione
   * finché Manager non espone/attiva gli endpoint `cognito`.
   */
  ecosystem: {
    /** URL base dell'API Manager, es. https://manager.knowkube.com/api/ecosystem */
    managerUrl?: string;
    /** Endpoint token OAuth2 (Cognito), es. https://auth.knowkube.com/oauth2/token */
    tokenUrl?: string;
    /** Credenziali M2M (client-credentials) emesse da Manager. */
    m2mClientId?: string;
    m2mClientSecret?: string;
    /** Scope richiesti al token (CSV). */
    scopes: string;
    /** Chiave canonica del prodotto nell'ecosistema (es. "kscorm"). */
    productKey: string;
    /** Id univoco dell'installazione (mono-prodotto: = productKey). */
    installationId: string;
    /** Region dell'installazione (per il self-register). */
    installationRegion: string;
    /** Domini serviti dall'installazione (CSV), per branding/hub su Manager. */
    installationDomains: string[];
    /** Abilita il self-register all'avvio (POST /installations/self). */
    selfRegisterEnabled: boolean;
    /**
     * Nome del secret M2M in Secrets Manager dove persistere il client_secret
     * ricevuto nel kit. DEVE combaciare col prefisso consentito dalla policy IAM
     * (default `scorm/…`, come creato da Terraform), NON con productKey.
     */
    m2mSecretName: string;
    /** Card del prodotto nell'hub owner (campi opzionali; merge lato Manager). */
    card: {
      displayName?: string;
      logoUrl?: string;
      tagline?: string;
      description?: string;
      accentColor?: string;
    };
    /**
     * Gate di entitlement:
     *  - 'off'  → nessuna verifica (default);
     *  - 'soft' → verifica ma non blocca (consente + log warning su errori);
     *  - 'hard' → nega l'accesso se la company non ha contratto attivo/grace.
     */
    entitlementEnforce: 'off' | 'soft' | 'hard';
    /** TTL (secondi) della cache entitlement per company. */
    entitlementCacheTtlSec: number;
    /** Abilita hold/capture/release del wallet (feature a consumo). */
    walletEnabled: boolean;
    /** Timeout (ms) delle chiamate HTTP verso Manager. */
    httpTimeoutMs: number;
  };
  /** Registrazione pubblica degli account personali: captcha opzionale (Cloudflare Turnstile). */
  signup: {
    turnstileSiteKey?: string;
    turnstileSecret?: string;
  };
  /** URL base della web app (per i redirect SSO documentati). */
  webAppUrl: string;
  /** Origini CORS consentite (CSV). */
  corsOrigins: string[];
  /** Object storage S3/MinIO. */
  s3: {
    bucket: string;
    region: string;
    endpoint?: string;
    /** Endpoint pubblico per gli URL firmati (browser), se diverso da endpoint. */
    publicEndpoint?: string;
    accessKeyId?: string;
    secretAccessKey?: string;
  };
  /** Embeddings: dimensione dei vettori (determina lo schema pgvector). */
  embeddings: {
    dimensions: number;
  };
  /** Amazon Bedrock (LLM + embeddings) quando selezionato come provider. */
  bedrock: {
    region: string;
    llmModelId: string;
    embeddingsModelId: string;
    accessKeyId?: string;
    secretAccessKey?: string;
    sessionToken?: string;
  };
  /** Generazione media: immagini (Stability su Bedrock) e audio (Polly). */
  media: {
    region: string;
    imageModelId: string;
    /** Modello delle immagini «Premium» dei social (vuoto = opzione spenta). */
    premiumImageModelId: string;
    /** Formato immagine di output: png|jpeg|webp (jpeg più leggero per SCORM). */
    imageFormat: 'png' | 'jpeg' | 'webp';
    /** Larghezza/altezza richieste; mappate all'aspect ratio supportato. */
    imageWidth: number;
    imageHeight: number;
    /** Engine Polly e voce di default (override per lingua nell'adapter). */
    speechEngine: 'standard' | 'neural' | 'generative';
    speechDefaultVoice: string;
  };
  /** Podcast: voce (regione e motore) e indirizzo pubblico di feed e audio. */
  podcast: {
    speechRegion: string;
    speechEngine: 'standard' | 'neural' | 'generative';
    /** Modello che scrive i copioni e li rivede (più capace del modello generale). */
    llmModelId: string;
    /** Indirizzo pubblico di base (es. https://podcast.knowkube.com). Vuoto = pubblicazione non configurata. */
    publicBaseUrl: string;
    /** Prefisso del bucket degli asset da cui la distribuzione serve i file pubblici. */
    publicPrefix: string;
  };
  /** Amazon Transcribe (ASR) per la trascrizione dei video caricati. */
  transcribe: {
    region: string;
    /** Lingua di default (es. "it-IT"); se assente, auto-detect. */
    defaultLanguage?: string;
  };
  /**
   * Amazon Cognito per la gestione utenti admin (inviti). Se userPoolId è
   * assente (dev/test), la funzione inviti è disabilitata.
   */
  cognito: {
    userPoolId?: string;
    region: string;
  };
  /**
   * Libreria immagini stock (royalty-free). `provider` seleziona l'adapter; se
   * la relativa API key è assente, la ricerca stock è disabilitata (501).
   */
  stock: {
    provider: 'pexels' | 'unsplash' | 'none';
    pexelsApiKey?: string;
    unsplashAccessKey?: string;
  };
  /**
   * Generazione video avatar (HeyGen). `provider` seleziona l'adapter; se
   * `heygen` è scelto ma manca l'API key, la generazione video è disabilitata
   * (501). Il piano Free HeyGen consente 3 video/mese (720p, con watermark):
   * `monthlyQuota` applica il limite a monte, per tenant, contando i consumi.
   */
  heygen: {
    provider: 'heygen' | 'mock' | 'none';
    apiKey?: string;
    baseUrl: string;
    /** Avatar di default se l'autore non ne sceglie uno. */
    defaultAvatarId?: string;
    /** Voce di default se l'autore non ne sceglie una. */
    defaultVoiceId?: string;
    /** Risoluzione di output (Free: 720p). */
    resolution: string;
    /**
     * Motore di rendering di FALLBACK: 'avatar_iii' | 'avatar_iv' | 'avatar_v'
     * | '' (vuoto). L'engine ora è una scelta per-generazione fatta dall'autore
     * nella UI; questo valore è usato SOLO come ripiego se la richiesta non ne
     * specifica uno. Se vuoto, si usa il default applicativo (Avatar III, il
     * più economico). Non è più necessario impostarlo.
     */
    engine: string;
    /** Numero massimo di video generabili per tenant al mese (piano Free: 3). */
    monthlyQuota: number;
    /** Tetto di minuti di parlato stimati per una singola esecuzione "slide + avatar". */
    slideClipMaxMinutes: number;
  };
  /**
   * Generazione cartoon delle scene "pillole". `provider`:
   *  - 'remotion': code-to-video deterministico (LLM→VideoSpec + TTS + Remotion),
   *    economico e nitido (nessun modello neurale, nessun outputS3Uri);
   *  - 'luma' (Luma Ray 2) / 'nova' (Nova Reel): modelli video Bedrock (premium,
   *    async + output su S3);
   *  - 'mock' (dev/test); 'none' (disabilitato → 501).
   */
  cartoonVideo: {
    provider: 'remotion' | 'luma' | 'nova' | 'mock' | 'none';
    modelId: string;
    region: string;
    /** URI S3 base dove il modello neurale scrive l'output (solo luma/nova). */
    outputS3Uri: string;
    /** Durata di default di una scena, in secondi (Luma usa 5s o 9s). */
    sceneDurationSec: number;
    /** Numero massimo di scene-cartoon generabili per tenant al mese. */
    monthlyQuota: number;
    /** Risoluzione del code-to-video (Remotion): larghezza×altezza di default. */
    width: number;
    height: number;
    /** Frame rate del code-to-video (Remotion). */
    fps: number;
    /**
     * Dove gira il rendering Remotion quando provider='remotion':
     *  - 'inprocess': Chromium nel processo API (MVP, volumi bassi);
     *  - 'lambda': AWS Lambda (@remotion/lambda) — enterprise, isolato e scalabile.
     */
    renderMode: 'inprocess' | 'lambda';
    /** (lambda) Nome della function Remotion deployata. */
    lambdaFunctionName: string;
    /** (lambda) Serve URL del site Remotion deployato. */
    lambdaServeUrl: string;
    /** (lambda) Region della function/bucket Remotion. */
    lambdaRegion: string;
  };
  /** Limiti di upload della knowledge base. */
  upload: {
    maxFileBytes: number;
  };
  /** Coda SQS quando selezionata come job queue. */
  sqs: {
    queueUrl: string;
    region: string;
    endpoint?: string;
  };
}

function env(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined) {
    throw new Error(`Variabile d'ambiente mancante: ${name}`);
  }
  return value;
}

/** Modello dei copioni dei podcast: Claude Opus 5.5 nella stessa area (eu., us., global.) del modello generale. */
function podcastModelFor(general: string): string {
  const prefix = /^(eu|us|global|apac)\./.exec(general)?.[1];
  return prefix ? `${prefix}.anthropic.claude-opus-5-5` : general;
}

export function loadConfiguration(): AppConfig {
  return {
    port: Number(env('PORT', '3000')),
    databaseUrl: env('DATABASE_URL', 'postgresql://scorm:scorm_dev_password@db:5432/scorm'),
    providers: {
      llm: env('PROVIDER_LLM', 'mock') as AppConfig['providers']['llm'],
      embeddings: env('PROVIDER_EMBEDDINGS', 'mock') as AppConfig['providers']['embeddings'],
      vectorStore: env('PROVIDER_VECTOR_STORE', 'in-memory') as AppConfig['providers']['vectorStore'],
      objectStorage: env('PROVIDER_OBJECT_STORAGE', 'local') as AppConfig['providers']['objectStorage'],
      jobQueue: env('PROVIDER_JOB_QUEUE', 'in-memory') as AppConfig['providers']['jobQueue'],
      image: env('PROVIDER_IMAGE', 'mock') as AppConfig['providers']['image'],
      speech: env('PROVIDER_SPEECH', 'mock') as AppConfig['providers']['speech'],
      transcription: env('PROVIDER_TRANSCRIPTION', 'mock') as AppConfig['providers']['transcription'],
    },
    auth: {
      provider: env('AUTH_PROVIDER', 'jwt') as AppConfig['auth']['provider'],
      jwtSecret: env('AUTH_JWT_SECRET', 'dev-insecure-secret-change-me'),
      jwtIssuer: env('AUTH_JWT_ISSUER', 'scorm-generator'),
      jwtAudience: env('AUTH_JWT_AUDIENCE', 'scorm-api'),
      oidcIssuer: process.env['OIDC_ISSUER'],
      oidcAudience: process.env['OIDC_AUDIENCE'],
      oidcJwksUri: process.env['OIDC_JWKS_URI'],
      oidcTenantClaim: process.env['OIDC_TENANT_CLAIM'],
      oidcTokenUse: process.env['OIDC_TOKEN_USE'] as AppConfig['auth']['oidcTokenUse'],
      personalSpaceEnabled: env('PERSONAL_SPACE_ENABLED', 'false') === 'true',
    },
    integration: {
      jwtSecret: env('INTEGRATION_JWT_SECRET', 'dev-insecure-integration-secret-change-me'),
      issuer: env('INTEGRATION_JWT_ISSUER', 'scorm-generator'),
      audience: env('INTEGRATION_JWT_AUDIENCE', 'scorm-integration'),
      tokenTtlSec: Number(env('INTEGRATION_TOKEN_TTL_SEC', '3600')),
    },
    sso: {
      userJwtSecret: env('SSO_USER_JWT_SECRET', 'dev-insecure-sso-user-secret-change-me'),
      issuer: env('SSO_JWT_ISSUER', 'scorm-generator'),
      audience: env('SSO_JWT_AUDIENCE', 'scorm-webapp'),
      userTokenTtlSec: Number(env('SSO_USER_TOKEN_TTL_SEC', '28800')),
      ticketTtlSec: Number(env('SSO_TICKET_TTL_SEC', '60')),
      maxRole: env('SSO_MAX_ROLE', 'ADMIN') as AppConfig['sso']['maxRole'],
    },
    ecosystem: {
      managerUrl: process.env['MANAGER_URL'],
      tokenUrl: process.env['ECOSYSTEM_TOKEN_URL'],
      m2mClientId: process.env['MANAGER_M2M_CLIENT_ID'],
      m2mClientSecret: process.env['MANAGER_M2M_CLIENT_SECRET'],
      scopes: env(
        'ECOSYSTEM_SCOPES',
        'ecosystem/entitlements.read ecosystem/wallet.read ecosystem/wallet.write',
      ),
      productKey: env('PRODUCT_KEY', 'kscorm'),
      installationId: env('INSTALLATION_ID', env('PRODUCT_KEY', 'kscorm')),
      installationRegion: env('INSTALLATION_REGION', env('AWS_REGION', 'eu-west-1')),
      installationDomains: env('INSTALLATION_DOMAINS', '')
        .split(',')
        .map((d) => d.trim())
        .filter(Boolean),
      selfRegisterEnabled: env('ECOSYSTEM_SELF_REGISTER', 'false') === 'true',
      m2mSecretName: env('ECOSYSTEM_M2M_SECRET_NAME', 'scorm/MANAGER_M2M_CLIENT_SECRET'),
      card: {
        displayName: env('ECOSYSTEM_CARD_DISPLAY_NAME', 'K Scorm'),
        logoUrl: env(
          'ECOSYSTEM_CARD_LOGO_URL',
          'https://architect.knowkube.com/brand/kscorm-icon.png',
        ),
        tagline: env('ECOSYSTEM_CARD_TAGLINE', 'Formazione SCORM e tracciamento'),
        description: env(
          'ECOSYSTEM_CARD_DESCRIPTION',
          'Crea corsi, pubblica pacchetti SCORM e monitora i completamenti.',
        ),
        accentColor: env('ECOSYSTEM_CARD_ACCENT', '#22b573'),
      },
      entitlementEnforce: env(
        'ENTITLEMENT_ENFORCE',
        'off',
      ) as AppConfig['ecosystem']['entitlementEnforce'],
      entitlementCacheTtlSec: Number(env('ENTITLEMENT_CACHE_TTL_SEC', '60')),
      walletEnabled: env('WALLET_ENABLED', 'false') === 'true',
      httpTimeoutMs: Number(env('ECOSYSTEM_HTTP_TIMEOUT_MS', '5000')),
    },
    signup: {
      turnstileSiteKey: process.env['TURNSTILE_SITE_KEY'],
      turnstileSecret: process.env['TURNSTILE_SECRET_KEY'],
    },
    webAppUrl: env('WEB_APP_URL', 'http://localhost:3100'),
    corsOrigins: env('CORS_ORIGINS', 'http://localhost:3100')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
    s3: {
      bucket: env('S3_BUCKET', 'scorm-dev'),
      region: env('S3_REGION', 'us-east-1'),
      endpoint: process.env['S3_ENDPOINT'],
      publicEndpoint: process.env['S3_PUBLIC_ENDPOINT'],
      accessKeyId: process.env['S3_ACCESS_KEY'],
      secretAccessKey: process.env['S3_SECRET_KEY'],
    },
    embeddings: {
      dimensions: Number(env('EMBEDDINGS_DIMENSIONS', '64')),
    },
    bedrock: {
      region: env('BEDROCK_REGION', env('AWS_REGION', 'us-east-1')),
      llmModelId: env('BEDROCK_LLM_MODEL_ID', 'anthropic.claude-3-5-sonnet-20240620-v1:0'),
      embeddingsModelId: env('BEDROCK_EMBEDDINGS_MODEL_ID', 'amazon.titan-embed-text-v2:0'),
      accessKeyId: process.env['AWS_ACCESS_KEY_ID'],
      secretAccessKey: process.env['AWS_SECRET_ACCESS_KEY'],
      sessionToken: process.env['AWS_SESSION_TOKEN'],
    },
    media: {
      region: env('MEDIA_REGION', env('BEDROCK_REGION', env('AWS_REGION', 'us-west-2'))),
      imageModelId: env('IMAGE_MODEL_ID', 'stability.stable-image-core-v1:1'),
      // Stable Image Ultra: serve l'accordo AWS Marketplace attivo sull'account. Vuoto = niente «Premium».
      premiumImageModelId: env('PREMIUM_IMAGE_MODEL_ID', 'stability.stable-image-ultra-v1:1'),
      imageFormat: env('IMAGE_FORMAT', 'jpeg') as AppConfig['media']['imageFormat'],
      imageWidth: Number(env('IMAGE_WIDTH', '1024')),
      imageHeight: Number(env('IMAGE_HEIGHT', '768')),
      // Voce generativa (la più naturale) di default; il provider ripiega su neural se la voce non la supporta.
      speechEngine: env('SPEECH_ENGINE', 'generative') as AppConfig['media']['speechEngine'],
      speechDefaultVoice: env('SPEECH_DEFAULT_VOICE', 'Bianca'),
    },
    podcast: {
      // Le voci del podcast stanno a Francoforte (motore generativo disponibile, dati in UE).
      speechRegion: env('SPEECH_REGION', 'eu-central-1'),
      speechEngine: env('PODCAST_SPEECH_ENGINE', 'generative') as AppConfig['podcast']['speechEngine'],
      // Stessa area del modello generale (eu./us.): i dati restano dove sono già.
      llmModelId: env('PODCAST_LLM_MODEL_ID', podcastModelFor(env('BEDROCK_LLM_MODEL_ID', ''))),
      publicBaseUrl: env('PODCAST_PUBLIC_BASE_URL', '').replace(/\/+$/, ''),
      publicPrefix: env('PODCAST_PUBLIC_PREFIX', 'public-podcasts/'),
    },
    transcribe: {
      region: env('TRANSCRIBE_REGION', env('AWS_REGION', 'us-east-1')),
      defaultLanguage: process.env['TRANSCRIBE_LANGUAGE'],
    },
    cognito: {
      userPoolId: process.env['COGNITO_USER_POOL_ID'],
      region: env('COGNITO_REGION', env('AWS_REGION', 'eu-west-1')),
    },
    stock: {
      provider: env('STOCK_IMAGE_PROVIDER', 'none') as AppConfig['stock']['provider'],
      pexelsApiKey: process.env['PEXELS_API_KEY'],
      unsplashAccessKey: process.env['UNSPLASH_ACCESS_KEY'],
    },
    heygen: {
      provider: env('PROVIDER_VIDEO', 'none') as AppConfig['heygen']['provider'],
      apiKey: process.env['HEYGEN_API_KEY'],
      baseUrl: env('HEYGEN_BASE_URL', 'https://api.heygen.com'),
      defaultAvatarId: process.env['HEYGEN_AVATAR_ID'],
      defaultVoiceId: process.env['HEYGEN_VOICE_ID'],
      resolution: env('HEYGEN_RESOLUTION', '720p'),
      engine: env('HEYGEN_ENGINE', ''),
      monthlyQuota: Number(env('HEYGEN_MONTHLY_QUOTA', '3')),
      slideClipMaxMinutes: Number(env('HEYGEN_SLIDE_CLIP_MAX_MINUTES', '25')),
    },
    cartoonVideo: {
      provider: env('PROVIDER_CARTOON_VIDEO', 'none') as AppConfig['cartoonVideo']['provider'],
      modelId: env('CARTOON_VIDEO_MODEL_ID', 'luma.ray-v2:0'),
      region: env('CARTOON_VIDEO_REGION', env('MEDIA_REGION', 'us-west-2')),
      outputS3Uri: env('CARTOON_VIDEO_OUTPUT_S3_URI', ''),
      // Luma Ray 2 accetta 5s o 9s: default 5s.
      sceneDurationSec: Number(env('CARTOON_VIDEO_SCENE_DURATION_SEC', '5')),
      monthlyQuota: Number(env('CARTOON_VIDEO_MONTHLY_QUOTA', '20')),
      width: Number(env('CARTOON_VIDEO_WIDTH', '1920')),
      height: Number(env('CARTOON_VIDEO_HEIGHT', '1080')),
      fps: Number(env('CARTOON_VIDEO_FPS', '30')),
      renderMode: env('CARTOON_RENDER_MODE', 'inprocess') as AppConfig['cartoonVideo']['renderMode'],
      lambdaFunctionName: env('CARTOON_LAMBDA_FUNCTION_NAME', ''),
      lambdaServeUrl: env('CARTOON_LAMBDA_SERVE_URL', ''),
      lambdaRegion: env('CARTOON_LAMBDA_REGION', env('AWS_REGION', 'eu-west-1')),
    },
    upload: {
      maxFileBytes: Number(env('UPLOAD_MAX_FILE_BYTES', String(50 * 1024 * 1024))),
    },
    sqs: {
      queueUrl: env('SQS_QUEUE_URL', ''),
      region: env('SQS_REGION', env('AWS_REGION', 'us-east-1')),
      endpoint: process.env['SQS_ENDPOINT'],
    },
  };
}
