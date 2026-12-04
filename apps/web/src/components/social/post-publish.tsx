'use client';
import * as React from 'react';
import Link from 'next/link';
import { Archive, Check, Copy, Download, Loader2, Send } from 'lucide-react';
import { SOCIAL_CHANNELS, type SocialChannel, type SocialPostView } from '@scorm/contracts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { useConfirm } from '@/components/ui/use-confirm';
import { errText } from '@/components/podcasts/podcast-labels';
import { useSocialPostActions } from '@/lib/api/hooks';
import { plainError, type BadgeVariant } from './social-labels';
import { StepIntro } from './social-ui';

const DELIVERY: Record<string, { label: string; variant: BadgeVariant }> = {
  not_ready: { label: 'Non pronto', variant: 'secondary' },
  ready: { label: 'Pronto', variant: 'default' },
  sent: { label: 'Inviato', variant: 'success' },
  published: { label: 'Pubblicato', variant: 'success' },
  failed: { label: 'Invio non riuscito', variant: 'destructive' },
};

/** Cosa fare per portare fuori l'uscita: kit da scaricare, testi da copiare, invio all'integrazione, segno di pubblicazione. */
export function PostPublish({ post, channels, busy }: { post: SocialPostView; channels: SocialChannel[]; busy: boolean }) {
  const toast = useToast();
  const confirm = useConfirm();
  const act = useSocialPostActions(post.id);
  const [links, setLinks] = React.useState<Partial<Record<SocialChannel, string>>>({});
  const approved = post.status === 'approved';
  const sendable = channels.filter((c) => post.deliveries[c]?.status === 'ready' || post.deliveries[c]?.status === 'failed');

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.show(`${what} copiato`, 'success');
    } catch {
      toast.show('Copia non riuscita: seleziona il testo a mano', 'error');
    }
  }
  async function kit() {
    try {
      const k = await act.kit.mutateAsync();
      window.location.assign(k.url);
    } catch (e) {
      toast.show(plainError(errText(e)), 'error');
    }
  }
  async function send() {
    const names = sendable.map((c) => SOCIAL_CHANNELS[c].label).join(', ');
    if (!(await confirm({ title: 'Invia all’integrazione', message: `L’uscita sarà inviata ora a Make/Zapier/n8n per: ${names}. Da lì potrebbe essere pubblicata. Procedi solo se hai riletto tutto.`, confirmLabel: 'Invia', destructive: false }))) return;
    try {
      await act.send.mutateAsync(sendable);
      toast.show('Inviata all’integrazione', 'success');
    } catch (e) {
      toast.show(plainError(errText(e)), 'error');
    }
  }
  async function published(c: SocialChannel) {
    try {
      await act.published.mutateAsync({ channel: c, url: links[c]?.trim() || null });
      toast.show(`${SOCIAL_CHANNELS[c].label}: segnato come pubblicato`, 'success');
    } catch (e) {
      toast.show(plainError(errText(e)), 'error');
    }
  }

  if (!approved) {
    return (
      <Card>
        <CardContent className="space-y-1 p-6 text-sm">
          <p className="font-medium">Prima l&apos;approvazione</p>
          <p className="text-muted-foreground">Rileggi copione, testi e video e poi premi «Approva» in alto. Solo un&apos;uscita approvata si può inviare o segnare come pubblicata. Il kit si può scaricare anche prima, per controllare.</p>
          <Button variant="outline" size="sm" className="mt-2" onClick={kit} disabled={act.kit.isPending}>
            {act.kit.isPending ? <Loader2 className="animate-spin" /> : <Archive />} Scarica il kit di prova
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <StepIntro title="4 · Approva e porta fuori l'uscita">
        Dopo l&apos;approvazione scarichi il <strong>kit</strong> (per ogni piattaforma: video, copertina, sottotitoli e testo da incollare) oppure lo mandi alla tua integrazione (Make, Zapier, n8n). Qui segni anche cosa hai già pubblicato.
      </StepIntro>
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="text-sm">
            <p className="font-medium">Invio all&apos;integrazione</p>
            <p className="text-muted-foreground">Parte solo se premi tu. Manda i testi e i link ai file (validi 6 ore). <Link href="/settings/integrations" className="underline">Impostazioni → Integrazioni</Link></p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={kit} disabled={act.kit.isPending}>
              {act.kit.isPending ? <Loader2 className="animate-spin" /> : <Archive />} Scarica il kit (ZIP)
            </Button>
            <Button onClick={send} disabled={busy || sendable.length === 0 || act.send.isPending}>
              {act.send.isPending ? <Loader2 className="animate-spin" /> : <Send />} Invia ({sendable.length})
            </Button>
          </div>
        </CardContent>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        {channels.map((c) => {
          const rule = SOCIAL_CHANNELS[c];
          const copyOf = post.copies[c];
          const d = post.deliveries[c] ?? { status: 'not_ready', at: null, url: null, error: null };
          const tags = copyOf?.hashtags.map((h) => (h.startsWith('#') ? h : `#${h}`)).join(' ') ?? '';
          const video = post.videos[rule.format];
          const cover = post.covers[c]?.url;
          return (
            <Card key={c}>
              <CardContent className="space-y-3 p-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold">{rule.label}</h3>
                  <Badge variant={DELIVERY[d.status]!.variant}>{DELIVERY[d.status]!.label}</Badge>
                </div>
                {d.error && <p className="text-xs text-destructive">{d.error}</p>}
                {d.url && <a href={d.url} target="_blank" rel="noreferrer" className="block truncate text-xs text-primary underline">{d.url}</a>}
                <div className="flex flex-wrap gap-1.5">
                  {copyOf?.title && <Button size="xs" variant="outline" onClick={() => copy(copyOf.title, 'Titolo')}><Copy /> Titolo</Button>}
                  {copyOf && <Button size="xs" variant="outline" onClick={() => copy([copyOf.text, tags].filter(Boolean).join('\n\n'), 'Testo')}><Copy /> Testo con hashtag</Button>}
                  {copyOf?.firstComment && <Button size="xs" variant="outline" onClick={() => copy(copyOf.firstComment, 'Primo commento')}><Copy /> Primo commento</Button>}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {video?.url && <a className="inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs hover:bg-accent" href={video.url} download><Download className="size-4" /> Video {rule.format}</a>}
                  {cover && <a className="inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs hover:bg-accent" href={cover} download><Download className="size-4" /> Copertina</a>}
                </div>
                {d.status !== 'published' && (
                  <div className="flex gap-2">
                    <Input aria-label={`Link del post su ${rule.label}`} placeholder="https://… (link del post, facoltativo)" value={links[c] ?? ''} onChange={(e) => setLinks((l) => ({ ...l, [c]: e.target.value }))} />
                    <Button size="sm" variant="outline" onClick={() => published(c)} disabled={act.published.isPending}>
                      <Check /> Pubblicato
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
