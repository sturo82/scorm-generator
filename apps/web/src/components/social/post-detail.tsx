'use client';
import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Loader2, RotateCcw, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/app/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useConfirm } from '@/components/ui/use-confirm';
import { useToast } from '@/components/ui/toast';
import { errText } from '@/components/podcasts/podcast-labels';
import { useBrands, useSocialPost, useSocialPostActions, useSocialSeries } from '@/lib/api/hooks';
import { PostCopies } from './post-copies';
import { PostPreview } from './post-preview';
import { PostPublish } from './post-publish';
import { PostScript } from './post-script';
import { POST_STATUS, WORK_LABEL, plainError } from './social-labels';
import { ChannelChip, FlowSteps } from './social-ui';
import { SOCIAL_CHANNELS, type SocialChannel, type SocialPostView } from '@scorm/contracts';

const videosReady = (p: SocialPostView): boolean => {
  const v = Object.values(p.videos);
  return v.length > 0 && v.every((x) => x.status === 'ready' && !x.stale);
};
function videosHint(p: SocialPostView): string {
  const v = Object.values(p.videos);
  if (v.some((x) => x.status === 'rendering')) return 'In preparazione…';
  if (videosReady(p)) return `${v.length} ${v.length === 1 ? 'video pronto' : 'video pronti'}`;
  if (v.some((x) => x.stale)) return 'Da rifare: copione o brand cambiati';
  return `${v.length} ${v.length === 1 ? 'formato' : 'formati'} da generare`;
}

/** Cosa si ottiene da questa uscita, piattaforma per piattaforma. */
function OutputSummary({ post, channels, brand }: { post: SocialPostView; channels: SocialChannel[]; brand: { name: string; intro: boolean; logo: boolean } | null }) {
  return (
    <section aria-label="Cosa otterrai" className="rounded-xl border bg-card p-4">
      <p className="mb-3 text-sm font-semibold">Cosa otterrai da questa uscita</p>
      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {channels.map((c) => {
          const r = SOCIAL_CHANNELS[c];
          const v = post.videos[r.format];
          const copy = post.copies[c];
          return (
            <li key={c} className="flex items-start gap-2.5 rounded-lg border bg-background p-2.5">
              <ChannelChip channel={c} className="mt-0.5 h-6 min-w-6 text-[11px]" />
              <div className="min-w-0 text-xs">
                <p className="text-sm font-medium">{r.label}</p>
                <p className="text-muted-foreground">
                  Video {r.format}
                  {v?.durationSec ? ` · ${Math.round(v.durationSec)} s` : ''} · max {r.maxSeconds >= 120 ? `${Math.round(r.maxSeconds / 60)} min` : `${r.maxSeconds} s`}
                </p>
                <p className="text-muted-foreground">
                  {r.titleMax ? 'Titolo + ' : ''}testo {copy?.text ? `(${copy.text.length}/${r.textMax} car.)` : 'da scrivere'} · {r.hashtags.max ? `${r.hashtags.min}-${r.hashtags.max} hashtag` : 'niente hashtag'}
                  {r.firstComment ? ' · primo commento' : ''} · copertina
                </p>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">
        {brand
          ? `Brand «${brand.name}»: colori del brand${brand.intro ? ', scheda iniziale del brand' : ''}${brand.logo ? ', logo nel video e sulla copertina' : ', senza logo'}. Lo cambi dalle impostazioni del filone.`
          : 'Nessun brand: colori di base e niente logo. Puoi sceglierne uno dalle impostazioni del filone.'}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">Nel kit da scaricare trovi, per ogni piattaforma, una cartella con video, copertina, sottotitoli (.srt) e testo pronto da incollare.</p>
    </section>
  );
}

type Tab = 'content' | 'look' | 'preview' | 'publish';

/** Pagina di un'uscita: copione, testi per canale, anteprima e pubblicazione. L'id arriva dall'indirizzo (?id=…). */
export function PostDetail() {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [id, setId] = React.useState<string | null | undefined>(undefined);
  React.useEffect(() => setId(new URLSearchParams(window.location.search).get('id')), []);
  const post = useSocialPost(id ?? null);
  const series = useSocialSeries(post.data?.seriesId ?? null);
  const act = useSocialPostActions(id ?? '');
  const brands = useBrands();
  const [tab, setTab] = React.useState<Tab>('content');

  if (id === undefined || (id && (post.isLoading || (post.data && series.isLoading)))) return <Skeleton className="h-64" />;
  if (!id || post.isError || !post.data || !series.data) {
    return (
      <p className="text-sm text-destructive">
        Non trovo questa uscita. <Link href="/social" className="underline">Torna all&apos;elenco</Link>.
      </p>
    );
  }
  const p = post.data;
  const s = series.data;
  const busy = p.work !== 'idle';
  const st = POST_STATUS[p.status];
  const brandRow = s.brandId ? (brands.data ?? []).find((b) => b.id === s.brandId) : undefined;
  const brandInfo = brandRow ? { name: brandRow.name, intro: s.brandIntro, logo: s.brandLogo } : null;
  const missing = p.master ? s.channels.filter((c) => !p.copies[c]?.text.trim()) : s.channels;

  async function approve() {
    try {
      await act.approve.mutateAsync();
      toast.show('Uscita approvata', 'success');
      setTab('publish');
    } catch (e) {
      toast.show(plainError(errText(e)), 'error');
    }
  }
  async function reopen() {
    if (!(await confirm({ title: 'Riporta in bozza', message: 'L’uscita non sarà più inviabile finché non la approvi di nuovo.', confirmLabel: 'Riporta in bozza', destructive: false }))) return;
    try {
      await act.reopen.mutateAsync();
    } catch (e) {
      toast.show(errText(e), 'error');
    }
  }
  async function del() {
    if (!(await confirm({ title: 'Elimina l’uscita', message: `«${p.title}» con video, copertine e testi sarà eliminata.`, confirmLabel: 'Elimina' }))) return;
    try {
      await act.remove.mutateAsync();
      router.push(`/social/filone?id=${s.id}`);
    } catch (e) {
      toast.show(errText(e), 'error');
    }
  }
  const show = (t: Tab) => (tab === t ? undefined : true);

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumb={[{ label: 'Social', href: '/social' }, { label: s.title, href: `/social/filone?id=${s.id}` }, { label: p.title }]}
        title={p.title}
        actions={
          <>
            {p.style === 'jingle' && <Badge variant="secondary">Tormentone</Badge>}
            <Badge variant={st.variant}>{st.label}</Badge>
            {p.status === 'approved' ? (
              <Button variant="outline" onClick={reopen} disabled={busy}>
                <RotateCcw /> Riporta in bozza
              </Button>
            ) : (
              <Button onClick={approve} disabled={busy || !p.master || missing.length > 0 || act.approve.isPending} title={!p.master ? 'Scrivi prima il copione' : missing.length ? 'Mancano i testi di alcuni canali' : undefined}>
                {act.approve.isPending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} Approva
              </Button>
            )}
            <Button variant="ghost" size="icon" aria-label="Elimina l'uscita" onClick={del} disabled={busy}>
              <Trash2 />
            </Button>
          </>
        }
      />
      {busy && (
        <p role="status" className="flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
          <Loader2 className="size-4 animate-spin" /> {WORK_LABEL[p.work]} Puoi aspettare qui o tornare più tardi.
        </p>
      )}
      {!busy && p.workError && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">{p.workError}</p>}
      <OutputSummary post={p} channels={s.channels} brand={brandInfo} />
      <FlowSteps<Tab>
        current={tab}
        onGo={setTab}
        steps={[
          {
            id: 'content',
            title: p.style === 'jingle' ? 'Copione del tormentone' : 'Copione',
            hint: p.master ? `${p.master.scenes.length} battute pronte` : p.style === 'jingle' ? 'Problemi, urlo e chiusura' : 'Gancio, battute e chiusura',
            done: Boolean(p.master),
          },
          { id: 'look', title: 'Testi per piattaforma', hint: missing.length ? `Mancano ${missing.length} su ${s.channels.length}` : 'Un testo nativo per ognuna', done: Boolean(p.master) && missing.length === 0 },
          { id: 'preview', title: 'Video', hint: videosHint(p), done: videosReady(p) },
          { id: 'publish', title: 'Approva e pubblica', hint: p.status === 'approved' ? 'Approvata: scarica o invia' : 'Approvi tu, poi pubblichi', done: p.status === 'approved' },
        ]}
      />
      {/* Tutte le schede restano montate: cambiando scheda non si perdono le modifiche non salvate. */}
      <div role="tabpanel" hidden={show('content')}><PostScript post={p} busy={busy} /></div>
      <div role="tabpanel" hidden={show('look')}><PostCopies post={p} channels={s.channels} busy={busy} author={s.title} /></div>
      <div role="tabpanel" hidden={show('preview')}><PostPreview post={p} channels={s.channels} busy={busy} /></div>
      <div role="tabpanel" hidden={show('publish')}><PostPublish post={p} channels={s.channels} busy={busy} /></div>
    </div>
  );
}
