'use client';
import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Clapperboard, Pencil, Plus, Search, Send, Share2, Trash2, X } from 'lucide-react';
import { SOCIAL_CHANNELS, type CreateSocialSeries, type SocialChannel, type SocialSeriesView } from '@scorm/contracts';
import { PageHeader } from '@/components/app/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { RowMenu } from '@/components/ui/row-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { useConfirm } from '@/components/ui/use-confirm';
import { useToast } from '@/components/ui/toast';
import { SeriesDialog } from '@/components/social/series-dialog';
import { apiErrorText } from '@/lib/api/error-message';
import { formatDate } from '@/lib/format';
import { useCreateSocialSeries, useDeleteSocialSeries, useSocialSeriesList, useUpdateSocialSeries } from '@/lib/api/hooks';
import { cn } from '@/lib/cn';

/** Sigla e colore di ogni canale, per le piccole etichette delle card. */
const CHANNEL_CHIP: Record<SocialChannel, { short: string; className: string }> = {
  linkedin: { short: 'in', className: 'bg-[#0a66c2] text-white' },
  instagram: { short: 'IG', className: 'bg-gradient-to-br from-[#f58529] via-[#dd2a7b] to-[#8134af] text-white' },
  tiktok: { short: 'TT', className: 'bg-black text-white' },
  youtube_shorts: { short: 'YT', className: 'bg-[#ff0000] text-white' },
  facebook: { short: 'f', className: 'bg-[#1877f2] text-white' },
  x: { short: 'X', className: 'bg-neutral-900 text-white' },
};

export default function SocialPage() {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const list = useSocialSeriesList();
  const create = useCreateSocialSeries();
  const remove = useDeleteSocialSeries();
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<SocialSeriesView | null>(null);
  const [search, setSearch] = React.useState('');
  const all = list.data ?? [];
  const q = search.trim().toLowerCase();
  const items = q ? all.filter((s) => `${s.title} ${s.objective} ${s.audience}`.toLowerCase().includes(q)) : all;
  const totals = all.reduce((t, s) => ({ posts: t.posts + s.postCount, published: t.published + s.publishedCount }), { posts: 0, published: 0 });

  async function del(s: SocialSeriesView) {
    if (!(await confirm({ title: 'Elimina il filone', message: `«${s.title}» e le sue ${s.postCount} uscite (video e testi compresi) saranno eliminati.`, confirmLabel: 'Elimina' }))) return;
    try {
      await remove.mutateAsync(s.id);
      toast.show('Filone eliminato', 'success');
    } catch (e) {
      toast.show(apiErrorText(e, 'Eliminazione non riuscita'), 'error');
    }
  }

  return (
    <div>
      <PageHeader
        title="Social"
        description="Filoni editoriali per Reels, TikTok, Shorts e LinkedIn: un copione, un video verticale per formato e i testi di ogni piattaforma. Approvi tu, sempre."
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus /> Nuovo filone
          </Button>
        }
      />

      {all.length > 0 && (
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            {all.length} {all.length === 1 ? 'filone' : 'filoni'} · {totals.posts} {totals.posts === 1 ? 'uscita' : 'uscite'} · {totals.published} pubblicate
          </p>
          <div className="relative sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cerca filoni…" className="pl-9 pr-9" aria-label="Cerca filoni" />
            {search && (
              <button type="button" aria-label="Cancella ricerca" onClick={() => setSearch('')} className="absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded text-muted-foreground hover:text-foreground">
                <X className="size-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {list.isError && !list.data ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="text-sm text-muted-foreground">Non riesco a leggere i filoni in questo momento.</p>
            <Button variant="outline" onClick={() => void list.refetch()}>Riprova</Button>
          </CardContent>
        </Card>
      ) : list.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Card key={i} className="overflow-hidden">
              <Skeleton className="aspect-[3/1] w-full" />
              <div className="space-y-2 p-3">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </Card>
          ))}
        </div>
      ) : all.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
            <Share2 className="size-8 text-muted-foreground" aria-hidden />
            <p className="font-medium">Ancora nessun filone</p>
            <p className="max-w-md text-sm text-muted-foreground">Un filone è un tema ricorrente (es. «Formazione che funziona») con il suo pubblico, il suo tono, la sua voce e i canali su cui esce. Da lì nascono le singole uscite.</p>
            <Button onClick={() => setOpen(true)}>
              <Plus /> Crea il primo filone
            </Button>
          </CardContent>
        </Card>
      ) : items.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-14 text-center text-muted-foreground">Nessun filone corrisponde alla ricerca.</CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((s) => (
            <Card key={s.id} className="group relative flex h-full flex-col overflow-hidden transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-elevate">
              <Link href={`/social/filone?id=${s.id}`} className="block">
                <SeriesCover series={s} />
                <div className="space-y-1.5 p-3">
                  <p className="text-sm font-semibold leading-snug [overflow-wrap:anywhere]" title={s.title}>{s.title}</p>
                  <div className="flex flex-wrap items-center gap-1">
                    {s.channels.map((c) => (
                      <span key={c} title={SOCIAL_CHANNELS[c].label} className={cn('grid h-5 min-w-5 place-items-center rounded px-1 text-[10px] font-bold leading-none', CHANNEL_CHIP[c].className)}>
                        {CHANNEL_CHIP[c].short}
                      </span>
                    ))}
                  </div>
                  <p className="line-clamp-1 text-xs text-muted-foreground">{s.objective || s.audience || 'Nessun obiettivo indicato'}</p>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 pt-0.5 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1"><Clapperboard className="size-3.5" aria-hidden /> {s.postCount} {s.postCount === 1 ? 'uscita' : 'uscite'}</span>
                    <span className="inline-flex items-center gap-1"><CheckCircle2 className="size-3.5" aria-hidden /> {s.approvedCount} approvate</span>
                    <span className="inline-flex items-center gap-1"><Send className="size-3.5" aria-hidden /> {s.publishedCount} pubblicate</span>
                  </div>
                </div>
              </Link>
              <div className="mt-auto flex items-center justify-between px-3 pb-2.5">
                <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                  <span className="uppercase tracking-wide">{s.language}</span>
                  {s.voice?.name && <span className="truncate">· voce {s.voice.name.replace(/\s*\(.*\)$/, '')}</span>}
                  <span className="truncate">· {formatDate(s.lastPostAt ?? s.updatedAt)}</span>
                </div>
                <RowMenu
                  label={`Azioni per «${s.title}»`}
                  items={[
                    { label: 'Apri', icon: Share2, href: `/social/filone/?id=${s.id}` },
                    { label: 'Impostazioni', icon: Pencil, onSelect: () => setEditing(s) },
                    { label: 'Elimina il filone', icon: Trash2, destructive: true, onSelect: () => void del(s) },
                  ]}
                />
              </div>
            </Card>
          ))}
        </div>
      )}
      <SeriesDialog open={open} onClose={() => setOpen(false)} onSave={async (input) => router.push(`/social/filone?id=${(await create.mutateAsync(input)).id}`)} />
      {editing && <EditSeries series={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

/** Copertina della card: le immagini delle uscite più recenti, affiancate come fotogrammi verticali. */
function SeriesCover({ series }: { series: SocialSeriesView }) {
  const urls = series.previewUrls;
  if (urls.length === 0) {
    return (
      <div className="relative flex aspect-[3/1] items-center justify-center overflow-hidden bg-gradient-to-br from-primary/15 via-accent/60 to-primary/5">
        <Share2 className="size-6 text-primary/40" aria-hidden />
        <span className="absolute bottom-2 right-2 rounded bg-background/80 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">Nessun video ancora</span>
      </div>
    );
  }
  return (
    <div className="grid aspect-[3/1] overflow-hidden bg-neutral-900" style={{ gridTemplateColumns: `repeat(${urls.length}, minmax(0, 1fr))` }}>
      {urls.map((u, i) => (
        // eslint-disable-next-line @next/next/no-img-element -- URL firmato dinamico (no next/image)
        <img key={i} src={u} alt="" className={cn('h-full w-full object-cover transition-transform duration-300 group-hover:scale-105', i > 0 && 'border-l border-black/40')} />
      ))}
    </div>
  );
}

function EditSeries({ series, onClose }: { series: SocialSeriesView; onClose: () => void }) {
  const update = useUpdateSocialSeries(series.id);
  return <SeriesDialog open onClose={onClose} series={series} onSave={(input: CreateSocialSeries) => update.mutateAsync(input)} />;
}
