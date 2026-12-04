'use client';
import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check, Clapperboard, Lightbulb, Loader2, Megaphone, Pencil, Plus, Trash2, X } from 'lucide-react';
import { SOCIAL_CHANNELS, type CreateSocialSeries, type SocialStyle } from '@scorm/contracts';
import { cn } from '@/lib/cn';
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
import { useCreateSocialPost, useDeleteSocialIdea, useDeleteSocialSeries, useSocialIdeas, useSocialIdeasList, useSocialPosts, useSocialSeries, useUpdateSocialSeries } from '@/lib/api/hooks';
import { POST_STATUS, WORK_LABEL, videosSummary } from './social-labels';
import { SeriesDialog } from './series-dialog';

const STYLES: Array<{ id: SocialStyle; label: string; hint: string; icon: typeof Clapperboard }> = [
  { id: 'classic', label: 'Classico', hint: 'Una voce che spiega a battute rapide, 20-40 secondi.', icon: Clapperboard },
  { id: 'jingle', label: 'Tormentone', hint: 'Problema, poi il nome del brand urlato con il logo a tutto schermo, sempre più forte. 15-25 secondi.', icon: Megaphone },
];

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
  const [style, setStyle] = React.useState<SocialStyle>('classic');
  const [focus, setFocus] = React.useState('');
  const ideasList = useSocialIdeasList(id ?? null);
  const ideas = ideasList.data ?? [];
  const delIdea = useDeleteSocialIdea(id ?? '');
  const [showUsed, setShowUsed] = React.useState(false);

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

  async function open(input: { title: string; angle: string; ideaId?: string }) {
    try {
      const p = await create.mutateAsync({ ...input, style });
      router.push(`/social/uscita?id=${p.id}`);
    } catch (e) {
      toast.show(errText(e), 'error');
    }
  }
  async function suggest() {
    try {
      await ideasMut.mutateAsync(focus.trim() || undefined);
      toast.show('Idee salvate nel filone', 'success');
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
          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium">Format</legend>
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Format dell'uscita">
              {STYLES.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  role="radio"
                  aria-checked={style === o.id}
                  onClick={() => setStyle(o.id)}
                  className={cn('flex items-start gap-2.5 rounded-lg border bg-background p-3 text-left transition', style === o.id ? 'border-primary ring-1 ring-primary' : 'hover:bg-accent/30')}
                >
                  <o.icon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{o.label}</span>
                    <span className="block text-xs text-muted-foreground">{o.hint}</span>
                  </span>
                  {style === o.id && <Check className="ml-auto size-3.5 shrink-0 text-primary" aria-hidden />}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">Vale anche per le idee che usi qui sotto. Puoi cambiarlo dopo dal copione.</p>
          </fieldset>
          <Button disabled={!title.trim() || create.isPending} onClick={() => open({ title: title.trim(), angle: angle.trim() })}>
            {create.isPending && <Loader2 className="animate-spin" />} Crea uscita
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3 p-4">
          <div>
            <h2 className="flex items-center gap-1.5 font-semibold"><Lightbulb className="size-4 text-primary" /> Idee per le prossime uscite</h2>
            <p className="text-xs text-muted-foreground">L&apos;AI propone sei spunti diversi dalle uscite e dalle idee che hai già. Le idee restano salvate qui finché non le cancelli tu; «Usa» crea l&apos;uscita. Costa quanto un testo breve.</p>
          </div>
          <div className="flex gap-2">
            <Input aria-label="Spunto (facoltativo)" value={focus} onChange={(e) => setFocus(e.target.value)} placeholder="Spunto (facoltativo), es. onboarding" />
            <Button variant="outline" onClick={suggest} disabled={ideasMut.isPending}>
              {ideasMut.isPending ? <Loader2 className="animate-spin" /> : <Lightbulb />} Proponi idee<CreditCost items={[{ feature: 'text_standard', units: 1 }]} />
            </Button>
          </div>
          {(() => {
            const open_ = ideas.filter((i) => !i.usedPostId);
            const used = ideas.filter((i) => i.usedPostId);
            return (
              <>
                {open_.length > 0 ? (
                  <ul className="grid gap-2 md:grid-cols-2">
                    {open_.map((i) => (
                      <li key={i.id} className="flex items-start gap-3 rounded-lg border bg-background p-3">
                        <Lightbulb className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium">{i.title}</p>
                          <p className="text-xs text-muted-foreground">{i.angle}</p>
                        </div>
                        <div className="flex shrink-0 flex-col gap-1">
                          <Button size="xs" onClick={() => open({ title: i.title, angle: i.angle, ideaId: i.id })} disabled={create.isPending}>
                            Usa <ArrowRight />
                          </Button>
                          <Button
                            size="xs"
                            variant="ghost"
                            aria-label={`Elimina l'idea «${i.title}»`}
                            onClick={async () => {
                              if (await confirm({ title: 'Elimina l’idea', message: `«${i.title}» sarà tolta dalle idee salvate.`, confirmLabel: 'Elimina' })) delIdea.mutate(i.id);
                            }}
                          >
                            <X /> Elimina
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  !ideasList.isLoading && <p className="text-xs text-muted-foreground">Nessuna idea da usare. Premi «Proponi idee» per farne arrivare di nuove.</p>
                )}
                {used.length > 0 && (
                  <div>
                    <button type="button" className="text-xs font-medium text-muted-foreground hover:text-foreground" onClick={() => setShowUsed((v) => !v)} aria-expanded={showUsed}>
                      {showUsed ? 'Nascondi' : 'Mostra'} le idee già usate ({used.length})
                    </button>
                    {showUsed && (
                      <ul className="mt-2 space-y-1">
                        {used.map((i) => (
                          <li key={i.id} className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Check className="size-3.5 text-emerald-600" aria-hidden />
                            <Link href={`/social/uscita?id=${i.usedPostId}`} className="truncate hover:underline">{i.title}</Link>
                            <button type="button" className="ml-auto shrink-0 hover:text-destructive" aria-label={`Elimina l'idea «${i.title}»`} onClick={() => delIdea.mutate(i.id)}>
                              <Trash2 className="size-3.5" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </>
            );
          })()}
        </CardContent>
      </Card>

      <section aria-label="Uscite" className="space-y-2">
        <h2 className="font-semibold">Uscite ({list.length})</h2>
        {posts.isLoading ? (
          <Skeleton className="h-64" />
        ) : list.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nessuna uscita: creane una qui sopra o parti da un&apos;idea.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {list.map((p) => {
              const st = POST_STATUS[p.status];
              const vs = videosSummary(p);
              const cover = Object.values(p.covers).find((c) => c?.url)?.url ?? null;
              const seconds = Object.values(p.videos).find((v) => v.durationSec)?.durationSec ?? null;
              const published = Object.values(p.deliveries).filter((d) => d.status === 'published' || d.status === 'sent').length;
              return (
                <li key={p.id}>
                  <Link href={`/social/uscita?id=${p.id}`} className="group block h-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <Card className="flex h-full flex-col overflow-hidden transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-elevate">
                      <div className="relative aspect-[4/5] overflow-hidden bg-gradient-to-br from-primary/20 via-accent/50 to-primary/5">
                        {cover ? (
                          // eslint-disable-next-line @next/next/no-img-element -- URL firmato dinamico (no next/image)
                          <img src={cover} alt={`Copertina: ${p.title}`} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                        ) : (
                          <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center">
                            <Clapperboard className="size-6 text-primary/40" aria-hidden />
                            <span className="text-xs text-muted-foreground">{p.master ? 'Video da generare' : 'Copione da scrivere'}</span>
                          </div>
                        )}
                        <div className="absolute left-2 top-2 flex flex-wrap gap-1">
                          <Badge variant={st.variant} className="shadow-sm">{st.label}</Badge>
                          {p.style === 'jingle' && <Badge variant="secondary" className="shadow-sm">Tormentone</Badge>}
                        </div>
                        {seconds !== null && (
                          <span className="absolute bottom-2 right-2 rounded bg-black/70 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-white">{Math.round(seconds)} s</span>
                        )}
                        {p.work !== 'idle' && (
                          <div className="absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-amber-500/90 px-2 py-1 text-[11px] font-medium text-amber-950">
                            <Loader2 className="size-3 animate-spin" aria-hidden /> {WORK_LABEL[p.work]}
                          </div>
                        )}
                      </div>
                      <CardContent className="flex flex-1 flex-col gap-1.5 p-3">
                        <p className="line-clamp-2 text-sm font-semibold leading-snug">{p.title}</p>
                        {p.angle && <p className="line-clamp-2 text-xs text-muted-foreground">{p.angle}</p>}
                        <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
                          <Badge variant={vs.variant}>{vs.label}</Badge>
                          {published > 0 && <Badge variant="success">Pubblicata su {published}</Badge>}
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
