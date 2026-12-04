import { BadRequestException, ConflictException, Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import JSZip from 'jszip';
import type { ObjectStorage } from '@scorm/domain';
import {
  SOCIAL_CHANNELS,
  copyWarnings,
  type SocialChannel,
  type SocialCopy,
  type SocialDelivery,
  type SocialPostView,
  type SocialWebhookView,
  type UpdateSocialWebhook,
} from '@scorm/contracts';
import type { AuthContext } from '../auth/auth-context.js';
import type { AppConfig } from '../config/configuration.js';
import { AuditService } from '../observability/audit.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { OBJECT_STORAGE } from '../providers/provider.constants.js';
import { SocialService, channelsOf, videoHash } from './social.service.js';

interface StoredVideo {
  status?: string;
  key?: string;
  durationSec?: number;
  of?: string;
}
const TIMEOUT_MS = 10_000;
const folderOf = (c: SocialChannel): string => c.replace(/_/g, '-');

/** Indirizzi che un'integrazione non deve poter raggiungere (rete interna, metadata del cloud). */
export function isPrivateAddress(ip: string): boolean {
  const v = ip.toLowerCase();
  if (v.startsWith('::ffff:')) return isPrivateAddress(v.slice(7));
  if (isIP(v) === 6) return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe8') || v.startsWith('fe9') || v.startsWith('fea') || v.startsWith('feb');
  const p = v.split('.').map(Number);
  if (p.length !== 4 || p.some((n) => Number.isNaN(n))) return true;
  const [a, b] = p as [number, number, number, number];
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

/** Controlla l'indirizzo di destinazione: https, nome pubblico, nessun indirizzo interno. */
export async function assertPublicHttps(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new BadRequestException('Indirizzo non valido.');
  }
  if (url.protocol !== 'https:') throw new BadRequestException('L’indirizzo deve iniziare con https://');
  if (url.username || url.password) throw new BadRequestException('L’indirizzo non può contenere utente e password.');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal') || host.endsWith('.local')) throw new BadRequestException('L’indirizzo deve essere pubblico.');
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (addrs.length === 0) throw new BadRequestException('Indirizzo non raggiungibile: il nome non esiste.');
  if (addrs.some((a) => isPrivateAddress(a.address))) throw new BadRequestException('L’indirizzo deve essere pubblico.');
  return url;
}

/** Firma del messaggio: HMAC-SHA256 di «timestamp.corpo». */
export function signPayload(secret: string, timestamp: string, body: string): string {
  return `sha256=${createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')}`;
}

/** Kit da scaricare, integrazione (webhook) e consegne dell'uscita. */
@Injectable()
export class SocialPublishService {
  private readonly logger = new Logger(SocialPublishService.name);
  private key: Buffer | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly social: SocialService,
    private readonly audit: AuditService,
    private readonly config: ConfigService<AppConfig, true>,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
  ) {}

  // --- Kit ZIP --------------------------------------------------------------

  /** ZIP con una cartella per canale: video, copertina, sottotitoli e testo pronti da caricare. */
  async kit(ctx: AuthContext, postId: string): Promise<{ url: string; files: number }> {
    const tenantId = ctx.tenant.tenantId;
    const post = await this.social.requirePost(tenantId, postId);
    const series = await this.social.requireSeries(tenantId, post.seriesId);
    const hash = post.master ? videoHash(post.master, series, post) : null;
    const videos = (post.videos ?? {}) as Record<string, StoredVideo>;
    const covers = (post.covers ?? {}) as Record<string, { key?: string }>;
    const copies = this.social.copiesOf(post);
    const zip = new JSZip();
    let files = 0;
    for (const c of channelsOf(series)) {
      const rule = SOCIAL_CHANNELS[c];
      const dir = zip.folder(folderOf(c))!;
      const v = videos[rule.format];
      if (v?.status === 'ready' && v.key) {
        dir.file('video.mp4', await this.storage.getObject(v.key));
        files++;
      }
      const cover = covers[c]?.key;
      if (cover) {
        dir.file('cover.jpg', await this.storage.getObject(cover));
        files++;
      }
      if (post.srtKey) {
        dir.file('sottotitoli.srt', await this.storage.getObject(post.srtKey));
        files++;
      }
      const copy = copies[c];
      if (copy) {
        dir.file('testo.txt', copyText(copy));
        files++;
      }
    }
    if (files === 0) throw new BadRequestException('Niente da scaricare: genera prima il video.');
    if (hash && Object.values(videos).some((v) => v.status === 'ready' && v.of !== hash)) {
      zip.file('LEGGIMI.txt', 'Attenzione: il copione o il brand sono cambiati dopo la creazione di alcuni video. Rigenera i video prima di pubblicare.\n');
    }
    const key = `social/${tenantId}/${postId}/kit.zip`;
    await this.storage.putObject(key, await zip.generateAsync({ type: 'nodebuffer', compression: 'STORE' }), { contentType: 'application/zip' });
    const url = await this.social.sign(key, `${slug(post.title)}.zip`);
    if (!url) throw new BadRequestException('Kit non disponibile.');
    await this.audit.record(ctx, { action: 'SOCIAL_KIT_CREATED', resourceType: 'social_post', resourceId: postId, metadata: { files } });
    return { url, files };
  }

  // --- Integrazione ---------------------------------------------------------

  async getWebhook(tenantId: string): Promise<SocialWebhookView> {
    const w = await this.prisma.socialWebhook.findUnique({ where: { tenantId } });
    return viewOf(w);
  }

  async updateWebhook(ctx: AuthContext, input: UpdateSocialWebhook): Promise<SocialWebhookView & { secret?: string }> {
    const tenantId = ctx.tenant.tenantId;
    if (input.url) await assertPublicHttps(input.url);
    const cur = await this.prisma.socialWebhook.findUnique({ where: { tenantId } });
    let secret: string | undefined;
    let row;
    if (!cur) {
      secret = newSecret();
      row = await this.prisma.socialWebhook.create({ data: { tenantId, url: input.url, active: input.active, secretEnc: this.encrypt(secret), secretHint: secret.slice(-4) } });
    } else {
      row = await this.prisma.socialWebhook.update({ where: { tenantId }, data: { url: input.url, active: input.active } });
    }
    await this.audit.record(ctx, { action: 'SOCIAL_WEBHOOK_UPDATED', resourceType: 'social_webhook', resourceId: row.id, metadata: { host: input.url ? new URL(input.url).host : null, active: input.active } });
    return { ...viewOf(row), ...(secret ? { secret } : {}) };
  }

  /** Nuovo segreto: il vecchio smette di valere. Si mostra una volta sola. */
  async regenerateSecret(ctx: AuthContext): Promise<SocialWebhookView & { secret: string }> {
    const tenantId = ctx.tenant.tenantId;
    const secret = newSecret();
    const row = await this.prisma.socialWebhook.upsert({
      where: { tenantId },
      create: { tenantId, url: null, active: true, secretEnc: this.encrypt(secret), secretHint: secret.slice(-4) },
      update: { secretEnc: this.encrypt(secret), secretHint: secret.slice(-4) },
    });
    await this.audit.record(ctx, { action: 'SOCIAL_WEBHOOK_SECRET_ROTATED', resourceType: 'social_webhook', resourceId: row.id });
    return { ...viewOf(row), secret };
  }

  /** Invio di prova con un messaggio finto: serve a controllare l'indirizzo e la firma. */
  async test(ctx: AuthContext): Promise<SocialWebhookView> {
    const w = await this.requireConfigured(ctx.tenant.tenantId);
    const result = await this.deliver(w, { event: 'social.test', sentAt: new Date().toISOString(), message: 'Prova di K Coach: nessuna uscita inclusa.' });
    const row = await this.prisma.socialWebhook.update({ where: { tenantId: ctx.tenant.tenantId }, data: { lastStatus: result.summary, lastAt: new Date() } });
    await this.audit.record(ctx, { action: result.ok ? 'SOCIAL_WEBHOOK_TEST_SENT' : 'SOCIAL_WEBHOOK_TEST_FAILED', resourceType: 'social_webhook', resourceId: row.id, metadata: { status: result.summary } });
    return viewOf(row);
  }

  /**
   * Invia l'uscita approvata all'integrazione: avviene solo con un clic di una persona, mai da sola.
   * Prima si controlla tutto; se un canale non è pronto, non parte niente.
   */
  async send(ctx: AuthContext, postId: string, only?: SocialChannel[]): Promise<SocialPostView> {
    const tenantId = ctx.tenant.tenantId;
    const w = await this.requireConfigured(tenantId);
    const post = await this.social.requirePost(tenantId, postId);
    this.social.assertIdle(post);
    const series = await this.social.requireSeries(tenantId, post.seriesId);
    const view = await this.social.postView(post, series);
    const channels = (only?.length ? only : channelsOf(series)).filter((c) => channelsOf(series).includes(c));
    const problems = preflight(view, channels);
    if (problems.length) throw new BadRequestException(`Non è pronta per l’invio:\n- ${problems.join('\n- ')}`);
    const payload = {
      event: 'social.post.ready',
      sentAt: new Date().toISOString(),
      linksValidForHours: 6,
      post: { id: post.id, title: post.title, series: series.title, language: series.language, approvedAt: view.approvedAt },
      channels: channels.map((c) => {
        const rule = SOCIAL_CHANNELS[c];
        const v = view.videos[rule.format]!;
        const copy = view.copies[c]!;
        return {
          channel: c,
          label: rule.label,
          format: rule.format,
          title: copy.title,
          text: copy.text,
          hashtags: copy.hashtags.map((h) => (h.startsWith('#') ? h : `#${h}`)),
          firstComment: copy.firstComment,
          videoUrl: v.url,
          durationSec: v.durationSec,
          coverUrl: view.covers[c]?.url ?? null,
          subtitlesUrl: view.srtUrl,
        };
      }),
    };
    const result = await this.deliver(w, payload);
    const at = new Date().toISOString();
    const deliveries = { ...((post.deliveries ?? {}) as Record<string, SocialDelivery>) };
    for (const c of channels) {
      deliveries[c] = result.ok ? { status: 'sent', at, url: null, error: null } : { status: 'failed', at, url: null, error: result.summary };
    }
    const row = await this.prisma.socialPost.update({ where: { id: postId }, data: { deliveries: deliveries as object } });
    await this.prisma.socialWebhook.update({ where: { tenantId }, data: { lastStatus: result.summary, lastAt: new Date() } });
    await this.audit.record(ctx, {
      action: result.ok ? 'SOCIAL_POST_SENT' : 'SOCIAL_POST_SEND_FAILED',
      resourceType: 'social_post',
      resourceId: postId,
      metadata: { channels, status: result.summary },
    });
    if (!result.ok) throw new ConflictException(`L’integrazione non ha accettato l’invio (${result.summary}).`);
    return this.social.postView(row, series);
  }

  // --- Interni --------------------------------------------------------------

  private async requireConfigured(tenantId: string) {
    const w = await this.prisma.socialWebhook.findUnique({ where: { tenantId } });
    if (!w?.url) throw new BadRequestException('Configura prima l’integrazione in Impostazioni → Integrazioni.');
    if (!w.active) throw new BadRequestException('L’integrazione è disattivata.');
    return w as typeof w & { url: string };
  }

  private async deliver(w: { url: string; secretEnc: string }, payload: object): Promise<{ ok: boolean; summary: string }> {
    try {
      const url = await assertPublicHttps(w.url);
      const body = JSON.stringify(payload);
      const ts = String(Math.floor(Date.now() / 1000));
      const res = await fetch(url, {
        method: 'POST',
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { 'content-type': 'application/json', 'user-agent': 'KCoach-Social/1', 'x-kcoach-timestamp': ts, 'x-kcoach-signature': signPayload(this.decrypt(w.secretEnc), ts, body) },
        body,
      });
      return { ok: res.status >= 200 && res.status < 300, summary: `HTTP ${res.status}` };
    } catch (err) {
      this.logger.warn(`Invio all'integrazione fallito: ${err instanceof Error ? err.message : String(err)}`);
      const m = err instanceof BadRequestException ? err.message : err instanceof Error && err.name === 'TimeoutError' ? 'nessuna risposta entro 10 secondi' : 'indirizzo non raggiungibile';
      return { ok: false, summary: m };
    }
  }

  /** Chiave AES-256 derivata (HKDF) dal segreto del server: i segreti dei webhook non stanno in chiaro nel database. */
  private aesKey(): Buffer {
    this.key ??= Buffer.from(hkdfSync('sha256', this.config.get('auth', { infer: true }).jwtSecret, 'kcoach-social-webhook', 'secret-encryption-v1', 32));
    return this.key;
  }
  private encrypt(plain: string): string {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', this.aesKey(), iv);
    const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
    return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64');
  }
  private decrypt(token: string): string {
    const raw = Buffer.from(token, 'base64');
    const d = createDecipheriv('aes-256-gcm', this.aesKey(), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8');
  }
}

/** Motivi per cui un'uscita non può partire (vuoto se è tutto a posto). */
export function preflight(view: SocialPostView, channels: SocialChannel[]): string[] {
  const out: string[] = [];
  if (view.status !== 'approved') out.push('L’uscita non è approvata.');
  if (channels.length === 0) out.push('Nessun canale selezionato.');
  for (const c of channels) {
    const rule = SOCIAL_CHANNELS[c];
    const v = view.videos[rule.format];
    if (!v || v.status !== 'ready' || !v.url) out.push(`${rule.label}: il video ${rule.format} non è pronto.`);
    else if (v.stale) out.push(`${rule.label}: il video è di una versione precedente del copione.`);
    else if (v.durationSec !== null && v.durationSec > rule.maxSeconds) out.push(`${rule.label}: il video dura ${Math.round(v.durationSec)} s, il massimo è ${rule.maxSeconds} s.`);
    const copy = view.copies[c];
    if (!copy) out.push(`${rule.label}: mancano i testi.`);
    else for (const w of copyWarnings(c, copy)) out.push(`${rule.label}: ${w}`);
  }
  return out;
}

function viewOf(w: { url: string | null; active: boolean; secretHint: string | null; lastStatus: string | null; lastAt: Date | null } | null): SocialWebhookView {
  return { url: w?.url ?? null, active: w?.active ?? true, secretHint: w?.secretHint ?? null, lastStatus: w?.lastStatus ?? null, lastAt: w?.lastAt?.toISOString() ?? null };
}
const newSecret = (): string => `whsec_${randomBytes(24).toString('hex')}`;
const slug = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).toLowerCase() || 'uscita';

/** Testo pronto da incollare: titolo, post con hashtag, primo commento. */
export function copyText(c: SocialCopy): string {
  const tags = c.hashtags.map((h) => (h.startsWith('#') ? h : `#${h}`)).join(' ');
  return [c.title ? `TITOLO\n${c.title}` : '', `TESTO\n${[c.text, tags].filter(Boolean).join('\n\n')}`, c.firstComment ? `PRIMO COMMENTO\n${c.firstComment}` : ''].filter(Boolean).join('\n\n') + '\n';
}
