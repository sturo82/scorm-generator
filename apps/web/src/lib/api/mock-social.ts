import { SOCIAL_CHANNELS, formatsForChannels, type SocialChannel, type SocialCopy, type SocialFormat, type SocialPostView, type SocialSeriesView, type SocialVideoState, type SocialWebhookView } from '@scorm/contracts';

/** Dati d'esempio in memoria per la modalità mock dei social (nessun server). */
const wait = (ms = 400) => new Promise((r) => setTimeout(r, ms));
const now = () => new Date().toISOString();
let seq = 1;
const uid = (p: string) => `${p}_${seq++}`;

const SAMPLE_MASTER = {
  hook: 'Il tuo corso parte dall’indice, non dal problema.',
  scenes: [
    { id: 's1', text: 'Il tuo corso parte dall’indice, non dal problema.', visual: 'Mani che sfogliano un manuale spesso', onScreen: 'ERRORE COMUNE', emphasis: ['problema'], media: 'stock' as const, stockQuery: 'hands flipping manual pages' },
    { id: 's2', text: 'Non è pigrizia: il corso non risponde a nessuna loro urgenza.', visual: 'Dipendente annoiato davanti allo schermo', onScreen: 'ZERO URGENZA', emphasis: ['urgenza'], media: 'stock' as const, stockQuery: 'bored employee computer' },
    { id: 's3', text: 'Parti da un problema reale che hanno ogni giorno.', visual: 'Due colleghi davanti a una lavagna', onScreen: 'PROBLEMA REALE', emphasis: ['problema'], media: 'stock' as const, stockQuery: 'team whiteboard discussion' },
    { id: 's4', text: 'Il contenuto viene dopo: prima viene il perché gli serve.', visual: 'Freccia da un punto interrogativo a un libro', onScreen: 'PRIMA IL PERCHÉ', emphasis: ['perché'], media: 'illustration' as const, stockQuery: '' },
    { id: 's5', text: 'Salvalo prima di progettare il prossimo modulo.', visual: 'Una mano che salva un file', onScreen: 'SALVALO', emphasis: ['salvalo'], media: 'illustration' as const, stockQuery: '' },
  ],
  cta: 'Salvalo prima di progettare il prossimo modulo.',
};

const shoutScene = (id: string, intensity: number, n: number) => ({
  id, text: 'K.Coach!', visual: `impact ${n}`, onScreen: '', emphasis: [] as string[], media: 'illustration' as const, stockQuery: '', shout: true, intensity,
});
const lineScene = (id: string, text: string, onScreen: string, emphasis: string[], visual: string) => ({
  id, text, visual, onScreen, emphasis, media: 'illustration' as const, stockQuery: '', shout: false, intensity: 1,
});
const SAMPLE_JINGLE = {
  hook: 'Hai un PDF chiuso nel cassetto?!',
  scenes: [
    lineScene('s1', 'Hai un PDF chiuso nel cassetto?!', 'PDF NEL CASSETTO?', ['PDF'], 'Un cassetto pieno di fogli stampati'),
    shoutScene('s2', 1, 1),
    lineScene('s3', 'Devi creare un corso entro domani?!', 'CORSO PER DOMANI?', ['domani'], 'Una persona stressata davanti a un orologio'),
    shoutScene('s4', 2, 2),
    lineScene('s5', 'Ti servono lezioni, video e quiz senza impazzire?!', 'LEZIONI + VIDEO + QUIZ', ['quiz'], 'Schede luminose di lezioni e quiz'),
    shoutScene('s6', 3, 3),
    lineScene('s7', 'Carichi i file, l’AI costruisce tutto, esporti in SCORM!', 'CARICHI. GENERI. SCORM.', ['SCORM'], 'Documenti che diventano un corso'),
    shoutScene('s8', 4, 4),
  ],
  cta: 'Carichi. Clicchi. Fatto.',
  shout: { text: 'K.Coach!', spoken: 'Kei Coach' },
  ctaButton: 'Crea il tuo corso →',
  ctaUrl: 'architect.knowkube.com',
};

function sampleCopy(c: SocialChannel): SocialCopy {
  const r = SOCIAL_CHANNELS[c];
  const text =
    c === 'x'
      ? 'Nessuno finisce il tuo corso perché non vede a cosa serve. Parti da un problema reale, dai una cosa da fare subito.'
      : 'Il tuo corso lo finisce davvero qualcuno?\n\nQuasi mai. Non per pigrizia: perché non si vede a cosa serve.\n\nParti da un problema reale del lavoro di ogni giorno. Dai una sola cosa da fare subito.';
  const tags = ['formazione', 'elearning', 'hr', 'lavoro', 'apprendimento'].slice(0, Math.max(r.hashtags.min, Math.min(r.hashtags.max, 2)));
  return { title: r.titleMax ? 'Perché nessuno finisce il tuo corso' : '', text, hashtags: tags, firstComment: r.firstComment ? 'Approfondimento: https://example.com/corso' : '' };
}

export function createMockSocial() {
  const series: SocialSeriesView[] = [
    { id: 'ser_demo', title: 'Formazione che funziona', objective: 'Far capire perché i corsi non vengono finiti', audience: 'Responsabili HR', tone: 'Diretto, concreto', language: 'it', channels: ['linkedin', 'instagram', 'youtube_shorts'], sourceCourseId: null, sourceCourseTitle: null, knowledgeDocIds: [], brandId: null, brandLogo: true, brandIntro: true, madeWith: true, voice: null, postCount: 1, approvedCount: 0, publishedCount: 0, previewUrls: [], lastPostAt: null, createdAt: now(), updatedAt: now() },
  ];
  const posts: SocialPostView[] = [];
  const ideas: Array<{ id: string; title: string; angle: string; createdAt: string; usedPostId: string | null }> = [];
  let webhook: SocialWebhookView = { url: null, active: true, secretHint: null, lastStatus: null, lastAt: null };

  const fmts = (s: SocialSeriesView): Partial<Record<SocialFormat, SocialVideoState>> =>
    Object.fromEntries(formatsForChannels(s.channels).map((f) => [f, { status: 'none', url: null, durationSec: null, error: null, stale: false }]));
  const blank = (s: SocialSeriesView, title: string, angle: string, style: SocialPostView['style'] = 'classic'): SocialPostView => ({
    id: uid('post'), seriesId: s.id, title, angle, style, premium: false, status: 'draft', work: 'idle', workError: null, master: null, copies: {}, audio: null, srtUrl: null,
    videos: fmts(s) as SocialPostView['videos'], sceneMedia: {}, covers: {}, deliveries: {}, approvedAt: null, createdAt: now(), updatedAt: now(),
  });
  const refresh = (p: SocialPostView): SocialPostView => {
    const s = series.find((x) => x.id === p.seriesId)!;
    for (const c of s.channels) {
      const v = p.videos[SOCIAL_CHANNELS[c].format];
      const d = p.deliveries[c];
      if (d && (d.status === 'sent' || d.status === 'published' || d.status === 'failed')) continue;
      p.deliveries[c] = { status: p.status === 'approved' && v?.status === 'ready' && !v.stale && p.copies[c]?.text ? 'ready' : 'not_ready', at: null, url: null, error: null };
    }
    s.postCount = posts.filter((x) => x.seriesId === s.id).length;
    s.approvedCount = posts.filter((x) => x.seriesId === s.id && x.status === 'approved').length;
    p.updatedAt = now();
    return structuredClone(p);
  };
  const get = (id: string) => {
    const p = posts.find((x) => x.id === id);
    if (!p) throw new Error('Uscita non trovata');
    return p;
  };
  const seed = blank(series[0]!, 'Perché nessuno finisce il tuo corso', 'Errore comune: partire dall’indice.');
  posts.push(seed);
  const reopenIfApproved = (p: SocialPostView) => {
    if (p.status === 'approved') Object.assign(p, { status: 'draft', approvedAt: null });
    for (const v of Object.values(p.videos)) if (v.status === 'ready') v.stale = true;
  };

  return {
    async getSocialCapabilities() {
      return { stockVideo: false, premiumImages: true };
    },
    async listSocialVoices() {
      return [
        { provider: 'heygen' as const, id: 'oscar', name: 'Oscar engaging (ita)', gender: 'male' as const, previewUrl: null, mine: true, accent: false },
        { provider: 'heygen' as const, id: 'giulia', name: 'Giulia engaging (ita)', gender: 'female' as const, previewUrl: null, mine: true, accent: false },
        { provider: 'polly' as const, id: 'default', name: 'Voce standard (sintetica)', gender: 'female' as const, previewUrl: null, mine: false, accent: false },
      ];
    },
    async listSocialSeries() { await wait(150); series.forEach((s) => { s.postCount = posts.filter((x) => x.seriesId === s.id).length; }); return structuredClone(series); },
    async getSocialSeries(id: string) { const s = series.find((x) => x.id === id); if (!s) throw new Error('Filone non trovato'); return structuredClone(s); },
    async createSocialSeries(input: Omit<SocialSeriesView, 'id' | 'postCount' | 'approvedCount' | 'publishedCount' | 'previewUrls' | 'lastPostAt' | 'createdAt' | 'updatedAt' | 'sourceCourseTitle' | 'voice'> & { sourceCourseId?: string | null; brandId?: string | null; voice?: SocialSeriesView['voice'] }) {
      const s: SocialSeriesView = { ...input, sourceCourseId: input.sourceCourseId ?? null, sourceCourseTitle: null, brandId: input.brandId ?? null, brandLogo: input.brandLogo ?? true, brandIntro: input.brandIntro ?? true, madeWith: input.madeWith ?? true, voice: input.voice ?? null, id: uid('ser'), postCount: 0, approvedCount: 0, publishedCount: 0, previewUrls: [], lastPostAt: null, createdAt: now(), updatedAt: now() };
      series.unshift(s);
      return structuredClone(s);
    },
    async updateSocialSeries(id: string, input: Partial<SocialSeriesView>) { const s = series.find((x) => x.id === id)!; Object.assign(s, input, { updatedAt: now() }); return structuredClone(s); },
    async deleteSocialSeries(id: string) { const i = series.findIndex((x) => x.id === id); if (i >= 0) series.splice(i, 1); },
    async listSocialPosts(seriesId: string) { await wait(150); return posts.filter((p) => p.seriesId === seriesId).map(refresh); },
    async createSocialPost(seriesId: string, input: { title: string; angle: string; ideaId?: string; style?: SocialPostView['style'] }) {
      const p = blank(series.find((x) => x.id === seriesId)!, input.title, input.angle, input.style ?? 'classic');
      posts.unshift(p);
      const used = ideas.find((x) => x.id === input.ideaId);
      if (used) used.usedPostId = p.id;
      return refresh(p);
    },
    async socialIdeas() {
      await wait(900);
      const fresh = [
        { title: 'Il mito del «corso breve»', angle: 'Corto non vuol dire efficace: conta cosa si fa dopo.' },
        { title: 'Tre domande prima di fare un corso', angle: 'Chi lo fa, per cosa, cosa cambia il lunedì dopo.' },
        { title: 'Quiz o esercizio?', angle: 'Perché un caso concreto batte dieci domande a risposta multipla.' },
      ].map((i) => ({ ...i, id: uid('idea'), createdAt: now(), usedPostId: null as string | null }));
      ideas.unshift(...fresh);
      return structuredClone(ideas);
    },
    async listSocialIdeas() { return structuredClone(ideas); },
    async deleteSocialIdea(_s: string, ideaId: string) { const i = ideas.findIndex((x) => x.id === ideaId); if (i >= 0) ideas.splice(i, 1); return structuredClone(ideas); },
    async getSocialPost(id: string) { await wait(100); return refresh(get(id)); },
    async updateSocialPost(id: string, input: Partial<SocialPostView>) {
      const p = get(id);
      if (input.master || input.copies) reopenIfApproved(p);
      if (input.title !== undefined) p.title = input.title;
      if (input.angle !== undefined) p.angle = input.angle;
      if (input.master) p.master = input.master;
      if (input.style !== undefined) p.style = input.style;
      if (input.premium !== undefined) { p.premium = input.premium; for (const v of Object.values(p.videos)) if (v.status === 'ready') v.stale = true; }
      if (input.copies) p.copies = { ...p.copies, ...input.copies };
      return refresh(p);
    },
    async deleteSocialPost(id: string) { const i = posts.findIndex((x) => x.id === id); if (i >= 0) posts.splice(i, 1); },
    async writeSocialMaster(id: string) { await wait(1200); const p = get(id); reopenIfApproved(p); p.master = structuredClone(p.style === 'jingle' ? SAMPLE_JINGLE : { ...SAMPLE_MASTER, ctaButton: '', ctaUrl: '', scenes: SAMPLE_MASTER.scenes.map((x) => ({ ...x, shout: false, intensity: 1 })) }); return refresh(p); },
    async writeSocialCopies(id: string, channels?: SocialChannel[]) {
      await wait(1200);
      const p = get(id);
      const s = series.find((x) => x.id === p.seriesId)!;
      reopenIfApproved(p);
      for (const c of channels?.length ? channels : s.channels) p.copies[c] = sampleCopy(c);
      return refresh(p);
    },
    async approveSocialPost(id: string) {
      const p = get(id);
      const s = series.find((x) => x.id === p.seriesId)!;
      if (!p.master) throw new Error('Scrivi prima il copione (master) dell’uscita.');
      const missing = s.channels.filter((c) => !p.copies[c]?.text);
      if (missing.length) throw new Error(`Mancano i testi per: ${missing.map((c) => SOCIAL_CHANNELS[c].label).join(', ')}.`);
      Object.assign(p, { status: 'approved', approvedAt: now() });
      return refresh(p);
    },
    async reopenSocialPost(id: string) { const p = get(id); Object.assign(p, { status: 'draft', approvedAt: null }); return refresh(p); },
    async markSocialPublished(id: string, channel: SocialChannel, url: string | null) {
      const p = get(id);
      p.deliveries[channel] = { status: 'published', at: now(), url, error: null };
      return refresh(p);
    },
    async produceSocialPost(id: string, formats?: SocialFormat[]) {
      const p = get(id);
      if (!p.master) throw new Error('Scrivi prima il copione (master) dell’uscita.');
      const todo = (formats?.length ? formats : (Object.keys(p.videos) as SocialFormat[])).filter((f) => f in p.videos);
      p.work = 'rendering';
      for (const f of todo) p.videos[f] = { status: 'rendering', url: null, durationSec: null, error: null, stale: false };
      setTimeout(() => {
        for (const f of todo) p.videos[f] = { status: 'ready', url: '', durationSec: 38, error: null, stale: false };
        for (const c of series.find((x) => x.id === p.seriesId)!.channels) p.covers[c] = { url: `https://picsum.photos/seed/cover${p.id}/540/960` };
        for (const sc of p.master?.scenes ?? []) p.sceneMedia[sc.id] = { kind: 'image', url: `https://picsum.photos/seed/${sc.id}${p.id}/400/600` };
        p.srtUrl = '#';
        p.work = 'idle';
      }, 2500);
      return refresh(p);
    },
    async socialEstimate() { return { items: [{ feature: 'audio_narration', units: 0.6 }, { feature: 'image_generation', units: 4 }, { feature: 'video_cartoon', units: 1.4 }] }; },
    async regenerateSocialSceneImage(id: string, sceneId: string) {
      await wait(900);
      const p = get(id);
      p.sceneMedia = { ...p.sceneMedia, [sceneId]: { kind: 'image', url: `https://picsum.photos/seed/${sceneId}${Date.now()}/400/600` } };
      return refresh(p);
    },
    async uploadSocialSceneImage(id: string, sceneId: string, file: File) {
      const p = get(id);
      p.sceneMedia = { ...p.sceneMedia, [sceneId]: { kind: 'image', url: URL.createObjectURL(file) } };
      return refresh(p);
    },
    async socialKit() { await wait(600); return { url: '#', files: 12 }; },
    async sendSocialPost(id: string, channels?: SocialChannel[]) {
      await wait(600);
      const p = get(id);
      if (!webhook.url) throw new Error('Configura prima l’integrazione in Impostazioni → Integrazioni.');
      if (p.status !== 'approved') throw new Error('Non è pronta per l’invio:\n- L’uscita non è approvata.');
      for (const c of channels?.length ? channels : series.find((x) => x.id === p.seriesId)!.channels) p.deliveries[c] = { status: 'sent', at: now(), url: null, error: null };
      return refresh(p);
    },
    async getSocialWebhook() { await wait(100); return structuredClone(webhook); },
    async updateSocialWebhook(input: { url: string | null; active: boolean }) {
      const first = !webhook.secretHint;
      webhook = { ...webhook, url: input.url, active: input.active, secretHint: webhook.secretHint ?? 'a1b2' };
      return { ...structuredClone(webhook), ...(first ? { secret: 'whsec_demo0000000000000000000000000000000000a1b2' } : {}) };
    },
    async regenerateSocialWebhookSecret() { webhook = { ...webhook, secretHint: 'c3d4' }; return { ...structuredClone(webhook), secret: 'whsec_demo0000000000000000000000000000000000c3d4' }; },
    async testSocialWebhook() { await wait(500); webhook = { ...webhook, lastStatus: 'HTTP 200', lastAt: now() }; return structuredClone(webhook); },
  };
}
