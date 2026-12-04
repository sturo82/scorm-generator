'use client';
import * as React from 'react';
import { Download, Film, Loader2, RefreshCw } from 'lucide-react';
import { SOCIAL_CHANNELS, type SocialChannel, type SocialFormat, type SocialPostView } from '@scorm/contracts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/components/ui/toast';
import { errText } from '@/components/podcasts/podcast-labels';
import { CreditCost } from '@/components/ui/credit-cost';
import { useSocialCapabilities, useSocialEstimate, useSocialPostActions } from '@/lib/api/hooks';
import { WORK_LABEL } from './social-labels';
import { ChannelChip, StepIntro } from './social-ui';

const RATIO: Record<SocialFormat, { css: string; width: string }> = {
  '9:16': { css: '9 / 16', width: 'w-56' },
  '4:5': { css: '4 / 5', width: 'w-72' },
  '1:1': { css: '1 / 1', width: 'w-72' },
  '16:9': { css: '16 / 9', width: 'w-96' },
};

/** Anteprima dei video per formato, con le zone coperte dall'interfaccia delle piattaforme e gli avvisi di durata. */
export function PostPreview({ post, channels, busy }: { post: SocialPostView; channels: SocialChannel[]; busy: boolean }) {
  const toast = useToast();
  const act = useSocialPostActions(post.id);
  const caps = useSocialCapabilities().data;
  const [zones, setZones] = React.useState(true);
  async function setPremium(on: boolean) {
    try {
      await act.update.mutateAsync({ premium: on });
    } catch (e) {
      toast.show(errText(e), 'error');
    }
  }
  const formats = Object.keys(post.videos) as SocialFormat[];
  const version = `${post.updatedAt}|${formats.map((f) => post.videos[f]?.status).join(',')}`;
  const est = useSocialEstimate(post.id, version);
  const anyStale = formats.some((f) => post.videos[f]?.stale);
  const allNone = formats.every((f) => post.videos[f]?.status === 'none');

  async function produce(only?: SocialFormat[]) {
    try {
      await act.produce.mutateAsync(only);
      toast.show('Preparo i video: ci vuole qualche minuto', 'success');
    } catch (e) {
      toast.show(errText(e), 'error');
    }
  }

  return (
    <div className="space-y-4">
      <StepIntro title="3 · Il video, nel formato giusto per ogni piattaforma">
        Si crea un video per formato (verticale, quadrato, orizzontale) e lo stesso video serve a tutte le piattaforme che lo usano. Ogni anteprima dice <strong>per quali piattaforme vale</strong>. Se cambi copione o immagini, i video vanno rifatti.
      </StepIntro>
      {!post.master ? (
        <p className="text-sm text-muted-foreground">Scrivi prima il copione: i video nascono da lì.</p>
      ) : (
        <>
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0 text-sm">
                {post.work !== 'idle' ? (
                  <p className="flex items-center gap-2 font-medium text-amber-700 dark:text-amber-300"><Loader2 className="size-4 animate-spin" /> {WORK_LABEL[post.work]}</p>
                ) : (
                  <p className="text-muted-foreground">
                    {allNone ? 'Voce, illustrazioni e un video per ogni formato. Costa in crediti la voce, le immagini e i minuti di video.' : anyStale ? 'Il copione o il brand sono cambiati: rifai i video prima di pubblicare.' : 'Video aggiornati a copione e brand.'}
                  </p>
                )}
                {post.workError && post.work === 'idle' && <p className="mt-1 text-destructive">{post.workError}</p>}
              </div>
              <Button onClick={() => produce()} disabled={busy || act.produce.isPending || (!allNone && !anyStale && !formats.some((f) => post.videos[f]?.status === 'failed'))}>
                {act.produce.isPending ? <Loader2 className="animate-spin" /> : <Film />} {allNone ? 'Genera i video' : anyStale ? 'Rifai i video' : formats.some((f) => post.videos[f]?.status === 'failed') ? 'Riprova i mancanti' : 'Video aggiornati'}
                <CreditCost items={post.work === 'idle' ? (est.data?.items ?? []) : []} prefix=" · fino a " />
              </Button>
            </CardContent>
          </Card>
          {post.style === 'jingle' && caps?.premiumImages && (
            <Card>
              <CardContent className="space-y-1.5 p-4">
                <Checkbox checked={post.premium} onChange={setPremium} disabled={busy || act.update.isPending} label="Immagini Premium (Stable Image Ultra)" />
                <p className="text-xs text-muted-foreground">
                  Immagini più fotografiche e pulite, soprattutto negli sfondi degli urli. Ogni immagine Premium costa 3,5 immagini normali
                  <CreditCost items={[{ feature: 'image_generation', units: 3.5 }]} prefix=" (" suffix=" l'una)" />. Vale per le immagini ancora da fare: quelle già pronte restano finché non le rigeneri. Se il modello Premium non risponde si usa quello normale, al prezzo normale.
                </p>
              </CardContent>
            </Card>
          )}
          <Checkbox checked={zones} onChange={setZones} label="Mostra le zone coperte dall'interfaccia (in rosso)" />
          <div className="flex flex-wrap items-start gap-6">
            {formats.map((f) => {
              const v = post.videos[f]!;
              const users = channels.filter((c) => SOCIAL_CHANNELS[c].format === f);
              const tooLong = v.durationSec !== null ? users.filter((c) => v.durationSec! > SOCIAL_CHANNELS[c].maxSeconds) : [];
              return (
                <figure key={f} className="space-y-2">
                  <div className={`relative overflow-hidden rounded-lg border bg-black ${RATIO[f].width}`} style={{ aspectRatio: RATIO[f].css }}>
                    {v.status === 'ready' && v.url ? (
                      <video src={v.url} controls playsInline preload="metadata" className="size-full object-contain" aria-label={`Video ${f}`} />
                    ) : (
                      <div className="grid size-full place-items-center p-3 text-center text-xs text-white/80">
                        {v.status === 'rendering' ? <span className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" /> In corso…</span> : v.status === 'failed' ? <span>Non riuscito</span> : v.status === 'ready' ? <span>Video pronto</span> : <span>Non ancora fatto</span>}
                      </div>
                    )}
                    {zones && <Zones format={f} />}
                  </div>
                  <figcaption className="space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="secondary">{f}</Badge>
                      {v.durationSec !== null && <Badge variant="outline">{Math.round(v.durationSec)} s</Badge>}
                      {v.stale && <Badge variant="warning">Da rifare</Badge>}
                      {v.status === 'failed' && <Badge variant="destructive">Errore</Badge>}
                    </div>
                    <p className="flex flex-wrap items-center gap-1.5 text-muted-foreground">Per: {users.map((c) => <span key={c} className="inline-flex items-center gap-1"><ChannelChip channel={c} />{SOCIAL_CHANNELS[c].label}</span>)}</p>
                    {v.error && <p className="max-w-[16rem] text-destructive">{v.error}</p>}
                    {tooLong.length > 0 && (
                      <p className="max-w-[16rem] text-amber-700 dark:text-amber-300">Troppo lungo per {tooLong.map((c) => `${SOCIAL_CHANNELS[c].label} (max ${SOCIAL_CHANNELS[c].maxSeconds} s)`).join(', ')}: accorcia il copione.</p>
                    )}
                    {(v.status === 'ready' || v.status === 'failed') && (
                      <Button size="xs" variant="outline" onClick={() => produce([f])} disabled={busy || act.produce.isPending}>
                        <RefreshCw /> Rifai questo formato
                        <FormatCost id={post.id} version={version} format={f} />
                      </Button>
                    )}
                  </figcaption>
                </figure>
              );
            })}
          </div>
          {(post.srtUrl || post.audio?.url) && (
            <div className="flex flex-wrap gap-2 text-sm">
              {post.srtUrl && (
                <a className="inline-flex items-center gap-1.5 text-primary underline" href={post.srtUrl} download="sottotitoli.srt"><Download className="size-4" /> Sottotitoli (.srt)</a>
              )}
              {post.audio?.url && <audio controls src={post.audio.url} className="h-8" aria-label="Voce" />}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Zone in cui l'interfaccia della piattaforma copre il video (titolo e profilo in alto, testo e pulsanti ai lati e in basso). */
function Zones({ format }: { format: SocialFormat }) {
  const red = 'absolute bg-red-500/35 border-red-400/70 border-dashed';
  if (format === '9:16') {
    return (
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className={`${red} inset-x-0 top-0 h-[10%] border-b`} />
        <div className={`${red} inset-x-0 bottom-0 h-[24%] border-t`} />
        <div className={`${red} bottom-[24%] right-0 top-[10%] w-[14%] border-l`} />
      </div>
    );
  }
  return <div className="pointer-events-none absolute inset-[5%] rounded border border-dashed border-red-400/80" aria-hidden />;
}

/** Preventivo per rifare un solo formato (la voce e le immagini già fatte non si pagano due volte). */
function FormatCost({ id, version, format }: { id: string; version: string; format: SocialFormat }) {
  const est = useSocialEstimate(id, version, [format]);
  return <CreditCost items={est.data?.items ?? []} prefix=" · fino a " />;
}
