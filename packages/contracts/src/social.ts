import { z } from 'zod';

/**
 * Social, Livello 1 (vedi docs/SOCIAL-LIVELLO-1.md): filoni editoriali, uscite con un master a
 * scene da cui nascono video e testi nativi per ogni piattaforma, kit da postare e invio firmato
 * a un'integrazione (Make, Zapier, n8n…).
 */

export const SocialChannel = z.enum(['linkedin', 'instagram', 'tiktok', 'youtube_shorts', 'facebook', 'x']);
export type SocialChannel = z.infer<typeof SocialChannel>;

/** Formato video: rapporto e dimensioni in pixel. */
export const SocialFormat = z.enum(['9:16', '4:5', '1:1', '16:9']);
export type SocialFormat = z.infer<typeof SocialFormat>;

export const SOCIAL_FORMAT_SIZE: Record<SocialFormat, { width: number; height: number }> = {
  '9:16': { width: 1080, height: 1920 },
  '4:5': { width: 1080, height: 1350 },
  '1:1': { width: 1080, height: 1080 },
  '16:9': { width: 1920, height: 1080 },
};

/** Regole native di ogni piattaforma: formato, durata, limiti del testo. */
export interface SocialChannelRule {
  label: string;
  format: SocialFormat;
  /** Durata massima del video in secondi. */
  maxSeconds: number;
  /** Titolo richiesto (con il limite di caratteri), o assente. */
  titleMax?: number;
  /** Limite del testo del post. */
  textMax: number;
  /** Caratteri visibili prima di «…altro»: il gancio deve stare qui. */
  foldAt?: number;
  hashtags: { min: number; max: number };
  /** Il canale ha il «primo commento» (link fuori dal post per non perdere visibilità). */
  firstComment: boolean;
  /** Indicazioni di scrittura per il modello e per l'autore. */
  guide: string;
}

export const SOCIAL_CHANNELS: Record<SocialChannel, SocialChannelRule> = {
  linkedin: {
    label: 'LinkedIn',
    format: '4:5',
    maxSeconds: 600,
    textMax: 3000,
    foldAt: 210,
    hashtags: { min: 0, max: 3 },
    firstComment: true,
    guide: 'Tono professionale. Gancio in 1-2 righe prima del taglio «…vedi altro», poi corpo scansionabile a righe brevi, una chiamata all’azione. Il link va nel primo commento, non nel post.',
  },
  instagram: {
    label: 'Instagram Reels',
    format: '9:16',
    maxSeconds: 90,
    textMax: 2200,
    foldAt: 125,
    hashtags: { min: 3, max: 5 },
    firstComment: false,
    guide: 'Gancio nei primi 125 caratteri, testo breve e diretto, 3-5 hashtag pertinenti alla fine.',
  },
  tiktok: {
    label: 'TikTok',
    format: '9:16',
    maxSeconds: 600,
    textMax: 2200,
    foldAt: 100,
    hashtags: { min: 2, max: 5 },
    firstComment: false,
    guide: 'Descrizione brevissima e colloquiale, hashtag di nicchia. Il video deve agganciare nei primi 2 secondi.',
  },
  youtube_shorts: {
    label: 'YouTube Shorts',
    format: '9:16',
    maxSeconds: 60,
    titleMax: 100,
    textMax: 5000,
    hashtags: { min: 1, max: 3 },
    firstComment: false,
    guide: 'Titolo SEO chiaro (≤ 100 caratteri). Descrizione con le parole chiave e #Shorts.',
  },
  facebook: {
    label: 'Facebook',
    format: '9:16',
    maxSeconds: 90,
    textMax: 5000,
    foldAt: 250,
    hashtags: { min: 0, max: 3 },
    firstComment: false,
    guide: 'Testo discorsivo e caldo, una chiamata all’azione chiara.',
  },
  x: {
    label: 'X',
    format: '16:9',
    maxSeconds: 140,
    textMax: 280,
    hashtags: { min: 0, max: 2 },
    firstComment: false,
    guide: 'Messaggio ultra-sintetico: tutto il post, hashtag compresi, entro 280 caratteri.',
  },
};

/** Formati da rendere per un insieme di canali (uno per formato, non uno per canale). */
export function formatsForChannels(channels: SocialChannel[]): SocialFormat[] {
  return [...new Set(channels.map((c) => SOCIAL_CHANNELS[c].format))];
}

/**
 * Format dell'uscita: «classic» (voce che spiega a scene rapide) o «jingle», il tormentone: a ogni problema di chi
 * guarda risponde lo stesso urlo del brand, sempre più forte, con il logo a tutto schermo.
 */
export const SocialStyle = z.enum(['classic', 'jingle']);
export type SocialStyle = z.infer<typeof SocialStyle>;

/** Massimo di battute di un tormentone (problemi, urli e risposta); il classico ne usa al massimo 8. */
export const SOCIAL_MAX_SCENES = 12;
export const SOCIAL_CLASSIC_MAX_SCENES = 8;

/** Una scena del master: cosa dice la voce e cosa mostra l'illustrazione. */
export const SocialScene = z.object({
  id: z.string().min(1),
  /** Testo parlato (e sottotitolo). */
  text: z.string().trim().min(1).max(600),
  /** Cosa mostra l'immagine della scena, in una frase (lingua dell'uscita). */
  visual: z.string().trim().max(400).default(''),
  /** Frase forte a schermo (2-5 parole), diversa dal parlato: un numero, un «NO», la parola chiave. */
  onScreen: z.string().trim().max(60).default(''),
  /** Parole del parlato da colorare nei sottotitoli. */
  emphasis: z.array(z.string().trim().min(1).max(40)).max(4).default([]),
  /** Immagine della battuta: spezzone video reale (se disponibile) o illustrazione. */
  media: z.enum(['stock', 'illustration']).default('illustration'),
  /** Ricerca in inglese per lo spezzone video (2-5 parole concrete), se `media` è «stock». */
  stockQuery: z.string().trim().max(80).default(''),
  /** Solo tormentone: battuta «urlo» (dice l'urlo del brand, mostra il logo). Il testo è quello dell'urlo. */
  shout: z.boolean().default(false),
  /** Solo urli: intensità da 1 (sicuro) a 4 (urlato). */
  intensity: z.number().int().min(1).max(4).default(1),
});
export type SocialScene = z.infer<typeof SocialScene>;

/** Urlo del tormentone: come si scrive (sottotitoli e testi) e come lo pronuncia la voce (es. «Kei Coach»). */
export const SocialShout = z.object({
  text: z.string().trim().min(1).max(40),
  spoken: z.string().trim().max(60).default(''),
});
export type SocialShout = z.infer<typeof SocialShout>;

/** Master dell'uscita: la fonte unica di video e testi. */
export const SocialMaster = z.object({
  /** Gancio: la prima frase, quella che ferma lo scorrimento (detta nella prima scena). */
  hook: z.string().trim().min(1).max(200),
  scenes: z.array(SocialScene).min(2).max(SOCIAL_MAX_SCENES),
  /** Chiusura con l'invito all'azione. */
  cta: z.string().trim().max(200).default(''),
  /** Solo tormentone: l'urlo ripetuto. */
  shout: SocialShout.optional(),
  /** Solo tormentone: testo del pulsante nella chiusura (es. «Crea il tuo corso →»). */
  ctaButton: z.string().trim().max(40).default(''),
  /** Solo tormentone: indirizzo mostrato sotto il pulsante (il video non è cliccabile). */
  ctaUrl: z.string().trim().max(120).default(''),
});
export type SocialMaster = z.infer<typeof SocialMaster>;

/** Testi di un canale. */
export const SocialCopy = z.object({
  title: z.string().max(200).default(''),
  text: z.string().max(5000).default(''),
  hashtags: z.array(z.string().trim().min(1).max(60)).max(10).default([]),
  firstComment: z.string().max(1250).default(''),
});
export type SocialCopy = z.infer<typeof SocialCopy>;

/** Avvisi sui testi di un canale (lunghezze, hashtag). Funzione pura: la usano web e API. */
export function copyWarnings(channel: SocialChannel, copy: SocialCopy): string[] {
  const r = SOCIAL_CHANNELS[channel];
  const out: string[] = [];
  const tags = copy.hashtags.map((h) => (h.startsWith('#') ? h : `#${h}`)).join(' ');
  const full = [copy.text, tags].filter(Boolean).join('\n\n');
  if (!copy.text.trim()) out.push('Manca il testo del post.');
  if (full.length > r.textMax) out.push(`Testo troppo lungo: ${full.length} caratteri su ${r.textMax}.`);
  if (r.titleMax !== undefined) {
    if (!copy.title.trim()) out.push('Manca il titolo.');
    else if (copy.title.length > r.titleMax) out.push(`Titolo troppo lungo: ${copy.title.length} caratteri su ${r.titleMax}.`);
  }
  if (copy.hashtags.length < r.hashtags.min) out.push(`Pochi hashtag: almeno ${r.hashtags.min}.`);
  if (copy.hashtags.length > r.hashtags.max) out.push(`Troppi hashtag: al massimo ${r.hashtags.max}.`);
  if (r.foldAt && copy.text.split(/\n/)[0]!.length > r.foldAt) out.push(`La prima riga supera i ${r.foldAt} caratteri visibili prima di «…altro».`);
  return out;
}

export const SocialPostStatus = z.enum(['draft', 'approved', 'archived']);
export type SocialPostStatus = z.infer<typeof SocialPostStatus>;

/** Lavoro in corso su un'uscita (uno alla volta). */
export const SocialWork = z.enum(['idle', 'writing', 'voicing', 'rendering', 'packaging']);
export type SocialWork = z.infer<typeof SocialWork>;

/** Stato di un video in un formato. */
export const SocialVideoState = z.object({
  status: z.enum(['none', 'rendering', 'ready', 'failed']),
  url: z.string().nullable().default(null),
  durationSec: z.number().nullable().default(null),
  error: z.string().nullable().default(null),
  /** Il master è cambiato dopo il render: il video va rifatto. */
  stale: z.boolean().default(false),
});
export type SocialVideoState = z.infer<typeof SocialVideoState>;

/** Consegna di un canale. */
export const SocialDelivery = z.object({
  status: z.enum(['not_ready', 'ready', 'sent', 'published', 'failed']),
  at: z.string().nullable().default(null),
  /** Link al post pubblicato (segnato a mano). */
  url: z.string().nullable().default(null),
  error: z.string().nullable().default(null),
});
export type SocialDelivery = z.infer<typeof SocialDelivery>;

/** Voce dei video del filone: una voce HeyGen (naturale) o Polly (di riserva). */
export const SocialVoice = z.object({
  provider: z.enum(['heygen', 'polly']),
  id: z.string().min(1).max(80),
  name: z.string().max(80).default(''),
});
export type SocialVoice = z.infer<typeof SocialVoice>;

/** Una voce tra cui scegliere, con l'ascolto di prova. */
export const SocialVoiceOption = z.object({
  provider: z.enum(['heygen', 'polly']),
  id: z.string(),
  name: z.string(),
  gender: z.enum(['female', 'male', 'unknown']),
  previewUrl: z.string().nullable(),
  /** Voce propria dell'azienda (creata o clonata). */
  mine: z.boolean(),
  /** Non è madrelingua: può avere un accento. */
  accent: z.boolean(),
});
export type SocialVoiceOption = z.infer<typeof SocialVoiceOption>;

export const SocialSeriesView = z.object({
  id: z.string(),
  title: z.string(),
  objective: z.string(),
  audience: z.string(),
  tone: z.string(),
  language: z.string(),
  channels: z.array(SocialChannel),
  sourceCourseId: z.string().nullable(),
  sourceCourseTitle: z.string().nullable(),
  knowledgeDocIds: z.array(z.string()),
  brandId: z.string().nullable(),
  /** Logo piccolo del brand durante il video (se c'è un brand). */
  brandLogo: z.boolean().default(true),
  /** Scheda iniziale di brand prima del gancio (se c'è un brand). */
  brandIntro: z.boolean().default(true),
  /** Firma «Creato con K.Coach» nei tormentoni (chiusura del video e testi dei post). */
  madeWith: z.boolean().default(true),
  voice: SocialVoice.nullable(),
  postCount: z.number().int(),
  approvedCount: z.number().int(),
  /** Uscite già inviate o pubblicate su almeno un canale. */
  publishedCount: z.number().int().default(0),
  /** Anteprime per la card: fino a tre immagini delle uscite più recenti. */
  previewUrls: z.array(z.string()).default([]),
  /** Ultima modifica a un'uscita. */
  lastPostAt: z.string().nullable().default(null),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type SocialSeriesView = z.infer<typeof SocialSeriesView>;

export const SocialPostView = z.object({
  id: z.string(),
  seriesId: z.string(),
  title: z.string(),
  angle: z.string(),
  style: SocialStyle.default('classic'),
  /** Immagini Premium (modello migliore, costa di più). */
  premium: z.boolean().default(false),
  status: SocialPostStatus,
  work: SocialWork,
  workError: z.string().nullable(),
  master: SocialMaster.nullable(),
  copies: z.record(SocialChannel, SocialCopy),
  /** Voce generata: indirizzo dell'MP3 e durata. */
  audio: z.object({ url: z.string().nullable(), durationSec: z.number().nullable(), stale: z.boolean() }).nullable(),
  srtUrl: z.string().nullable(),
  videos: z.record(SocialFormat, SocialVideoState),
  /** Immagine (o spezzone) già pronta di ogni battuta, per id della scena: è quella che finirà nel video. */
  sceneMedia: z.record(z.string(), z.object({ kind: z.enum(['image', 'video']), url: z.string() })).default({}),
  covers: z.record(SocialChannel, z.object({ url: z.string().nullable() })),
  deliveries: z.record(SocialChannel, SocialDelivery),
  approvedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type SocialPostView = z.infer<typeof SocialPostView>;

export const CreateSocialSeries = z.object({
  title: z.string().trim().min(1).max(140),
  objective: z.string().trim().max(1000).default(''),
  audience: z.string().trim().max(400).default(''),
  tone: z.string().trim().max(200).default(''),
  language: z.string().min(2).max(10).default('it'),
  channels: z.array(SocialChannel).min(1),
  sourceCourseId: z.string().nullable().optional(),
  knowledgeDocIds: z.array(z.string()).max(20).default([]),
  brandId: z.string().nullable().optional(),
  brandLogo: z.boolean().default(true),
  brandIntro: z.boolean().default(true),
  madeWith: z.boolean().default(true),
  voice: SocialVoice.nullable().optional(),
});
export type CreateSocialSeries = z.infer<typeof CreateSocialSeries>;

export const UpdateSocialSeries = CreateSocialSeries.partial();
export type UpdateSocialSeries = z.infer<typeof UpdateSocialSeries>;

export const SocialIdea = z.object({ title: z.string(), angle: z.string() });
/** Idea salvata nel filone: resta finché l'utente non la cancella; se diventa un'uscita lo si segna. */
export const SavedSocialIdea = SocialIdea.extend({
  id: z.string(),
  createdAt: z.string(),
  /** Uscita nata da questa idea. */
  usedPostId: z.string().nullable().default(null),
});
export type SavedSocialIdea = z.infer<typeof SavedSocialIdea>;
export type SocialIdea = z.infer<typeof SocialIdea>;

export const CreateSocialPost = z.object({
  title: z.string().trim().min(1).max(140),
  angle: z.string().trim().max(1000).default(''),
  /** Idea salvata da cui nasce l'uscita (la si segna come usata). */
  ideaId: z.string().optional(),
  style: SocialStyle.default('classic'),
});
export type CreateSocialPost = z.infer<typeof CreateSocialPost>;

export const UpdateSocialPost = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  angle: z.string().trim().max(1000).optional(),
  style: SocialStyle.optional(),
  premium: z.boolean().optional(),
  master: SocialMaster.optional(),
  copies: z.record(SocialChannel, SocialCopy).optional(),
});
export type UpdateSocialPost = z.infer<typeof UpdateSocialPost>;

/** Configurazione dell'integrazione (webhook) dell'azienda, senza il segreto. */
export const SocialWebhookView = z.object({
  url: z.string().nullable(),
  active: z.boolean(),
  /** Ultime 4 cifre del segreto, per riconoscerlo. */
  secretHint: z.string().nullable(),
  lastStatus: z.string().nullable(),
  lastAt: z.string().nullable(),
});
export type SocialWebhookView = z.infer<typeof SocialWebhookView>;

export const UpdateSocialWebhook = z.object({
  url: z.string().trim().url().max(500).nullable(),
  active: z.boolean().default(true),
});
export type UpdateSocialWebhook = z.infer<typeof UpdateSocialWebhook>;
