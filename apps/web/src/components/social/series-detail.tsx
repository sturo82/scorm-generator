'use client';
import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Lightbulb, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { SOCIAL_CHANNELS, type CreateSocialSeries, type SocialIdea } from '@scorm/contracts';
import { PageHeader } from '@/components/app/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { CreditCost } from '@/components/ui/credit-cost';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useConfirm } from '@/components/ui/use-confirm';
import { useToast } from '@/components/ui/toast';
import { errText } from '@/components/podcasts/podcast-labels';
import { useCreateSocialPost, useDeleteSocialSeries, useSocialIdeas, useSocialPosts, useSocialSeries, useUpdateSocialSeries } from '@/lib/api/hooks';
import { POST_STATUS, WORK_LABEL, videosSummary } from './social-labels';
import { SeriesDialog } from './series-dialog';

/** Pagina di un filone: le sue uscite, le idee proposte dall'AI e le impostazioni. */
export function SeriesDetail() {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [id, setId] = React.useState<string | null | undefined>(undefined);
  React.useEffect(() => setId(new URLSearchParams(window.location.search).get('id')), []);
  const series = useSocialSeries(id ?? null);
  const posts = useSocialPosts(id ?? null);
  const update = useUpdateSocialSeries(id ?? '');
  const remove = useDeleteSocialSeries();
  const create = useCreateSocialPost(id ?? '');
  const ideasMut = useSocialIdeas(id ?? '');
  const [editing, setEditing] = React.useState(false);
  const [title, setTitle] = React.useState('');
  const [angle, setAngle] = React.useState('');
  const [focus, setFocus] = React.useState('');
  const [ideas, setIdeas] = React.useState<SocialIdea[]>([]);

  if (id === undefined || (id && series.isLoading)) return <Skeleton className="h-64" />;
  if (!id || series.isError || !series.data) {
    return (
      <p className="text-sm text-destructive">
        Non trovo questo filone. <Link href="/social" className="underline">Torna all&apos;elenco</Link>.
      </p>
    );
  }
  const s = series.data;
  const list = posts.data ?? [];

  async function open(input: { title: string; angle: string }) {
    try {
      const p = await create.mutateAsync(input);
      router.push(`/social/uscita?id=${p.id}`);
    } catch (e) {
      toast.show(errText(e), 'error');
    }
  }
  async function suggest() {
    try {
      setIdeas(await ideasMut.mutateAsync(focus.trim() || undefined));
    } catch (e) {
      toast.show(errText(e), 'error');
    }
  }
  async function del() {
    if (!(await confirm({ title: 'Elimina il filone', message: `«${s.title}» e le sue ${s.postCount} uscite (video e testi compresi) saranno eliminati.`, confirmLabel: 'Elimina' }))) return;
    try {
      await remove.mutateAsync(s.id);
      router.push('/social');
    } catch (e) {
      toast.show(errText(e), 'error');
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={[{ label: 'Social', href: '/social' }, { label: s.title }]}
        title={s.title}
        description={s.objective || undefined}
        actions={
          <>
            <Button variant="outline" onClick={() => setEditing(true)}>
              <Pencil /> Impostazioni
            </Button>
            <Button variant="ghost" size="icon" aria-label="Elimina il filone" onClick={del}>
              <Trash2 />
            </Button>
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-1.5">
        {s.channels.map((c) => (
          <Badge key={c} variant="secondary">{SOCIAL_CHANNELS[c].label}</Badge>
        ))}
        {s.audience && <span className="text-xs text-muted-foreground">Per: {s.audience}</span>}
        {s.sourceCourseTitle && <span className="text-xs text-muted-foreground">· Dal corso «{s.sourceCourseTitle}»</span>}
      </div>

      <Card>
        <CardContent className="space-y-3 p-4">
          <h2 className="flex items-center gap-1.5 font-semibold"><Plus className="size-4 text-primary" /> Nuova uscita</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="np-title">Titolo di lavoro</Label>
              <Input id="np-title" value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)} placeholder="es. Perché nessuno finisce il tuo corso" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="np-angle">Taglio (facoltativo)</Label>
              <Textarea id="np-angle" rows={1} value={angle} onChange={(e) => setAngle(e.target.value)} placeholder="Gancio e cosa impara chi guarda" />
            </div>
          </div>
          <Button disabled={!title.trim() || create.isPending} onClick={() => open({ title: title.trim(), angle: angle.trim() })}>
            {create.isPending && <Loader2 className="animate-spin" />} Crea uscita
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3 p-4">
          <div>
            <h2 className="flex items-center gap-1.5 font-semibold"><Lightbulb className="size-4 text-primary" /> Idee per le prossime uscite</h2>
            <p className="text-xs text-muted-foreground">L&apos;AI propone sei spunti diversi dalle uscite che hai già. Non crea nulla da sola: scegli tu. Costa quanto un testo breve.</p>
          </div>
          <div className="flex gap-2">
            <Input aria-label="Spunto (facoltativo)" value={focus} onChange={(e) => setFocus(e.target.value)} placeholder="Spunto (facoltativo), es. onboarding" />
            <Button variant="outline" onClick={suggest} disabled={ideasMut.isPending}>
              {ideasMut.isPending ? <Loader2 className="animate-spin" /> : <Lightbulb />} Proponi idee<CreditCost items={[{ feature: 'text_standard', units: 1 }]} />
            </Button>
          </div>
          {ideas.length > 0 && (
            <ul className="divide-y rounded-md border">
              {ideas.map((i, k) => (
                <li key={k} className="flex items-start justify-between gap-3 p-3">
                  <div>
                    <p className="text-sm font-medium">{i.title}</p>
                    <p className="text-xs text-muted-foreground">{i.angle}</p>
                  </div>
                  <Button size="xs" variant="outline" onClick={() => open({ title: i.title, angle: i.angle })}>Usa</Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <section aria-label="Uscite" className="space-y-2">
        <h2 className="font-semibold">Uscite ({list.length})</h2>
        {posts.isLoading ? (
          <Skeleton className="h-24" />
        ) : list.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nessuna uscita: creane una qui sopra o parti da un&apos;idea.</p>
        ) : (
          <ul className="space-y-2">
            {list.map((p) => {
              const st = POST_STATUS[p.status];
              const vs = videosSummary(p);
              return (
                <li key={p.id}>
                  <Link href={`/social/uscita?id=${p.id}`} className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <Card className="transition-shadow hover:shadow-elevate">
                      <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                        <div className="min-w-0">
                          <p className="truncate font-medium">{p.title}</p>
                          {p.work !== 'idle' && <p className="text-xs text-amber-700 dark:text-amber-300">{WORK_LABEL[p.work]}</p>}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <Badge variant={st.variant}>{st.label}</Badge>
                          <Badge variant={vs.variant}>{vs.label}</Badge>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <SeriesDialog open={editing} onClose={() => setEditing(false)} series={s} onSave={(input: CreateSocialSeries) => update.mutateAsync(input)} />
    </div>
  );
}
