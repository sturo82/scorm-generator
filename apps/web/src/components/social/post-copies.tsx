'use client';
import * as React from 'react';
import { Loader2, RefreshCw, Save, Sparkles } from 'lucide-react';
import { SOCIAL_CHANNELS, copyWarnings, type SocialChannel, type SocialCopy, type SocialPostView } from '@scorm/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { CreditCost } from '@/components/ui/credit-cost';
import { Input, Label, Textarea } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { useConfirm } from '@/components/ui/use-confirm';
import { errText } from '@/components/podcasts/podcast-labels';
import { useSocialPostActions } from '@/lib/api/hooks';
import { cn } from '@/lib/cn';
import { PlatformMock } from './platform-mock';
import { ChannelChip, StepIntro } from './social-ui';

const EMPTY: SocialCopy = { title: '', text: '', hashtags: [], firstComment: '' };
const tagsToText = (t: string[]) => t.map((h) => (h.startsWith('#') ? h : `#${h}`)).join(' ');
const textToTags = (t: string) => t.split(/[\s,]+/).map((h) => h.replace(/^#+/, '')).filter(Boolean);

/** Testi nativi per canale: ognuno con le regole della sua piattaforma, contatori e anteprima del taglio «…altro». */
export function PostCopies({ post, channels, busy, author }: { post: SocialPostView; channels: SocialChannel[]; busy: boolean; author: string }) {
  const toast = useToast();
  const confirm = useConfirm();
  const act = useSocialPostActions(post.id);
  const [current, setCurrent] = React.useState<SocialChannel>(channels[0]!);
  const [drafts, setDrafts] = React.useState<Partial<Record<SocialChannel, SocialCopy>>>(post.copies);
  const serverKey = JSON.stringify(post.copies);
  React.useEffect(() => setDrafts(post.copies), [serverKey]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => {
    if (!channels.includes(current)) setCurrent(channels[0]!);
  }, [channels, current]);

  const rule = SOCIAL_CHANNELS[current];
  const saved = post.copies[current];
  const draft = drafts[current];
  const dirty = JSON.stringify(saved ?? null) !== JSON.stringify(draft ?? null);
  const warnings = draft ? copyWarnings(current, draft) : [];
  const tags = draft ? tagsToText(draft.hashtags) : '';
  const full = draft ? [draft.text, tags].filter(Boolean).join('\n\n') : '';
  const set = (patch: Partial<SocialCopy>) => setDrafts((d) => ({ ...d, [current]: { ...EMPTY, ...d[current], ...patch } }));
  const noMaster = !post.master;

  async function run<T>(p: Promise<T>, ok?: string) {
    try {
      await p;
      if (ok) toast.show(ok, 'success');
    } catch (e) {
      toast.show(errText(e), 'error');
    }
  }
  async function save() {
    if (!draft) return;
    if (post.status === 'approved' && !(await confirm({ title: 'Modifica un’uscita approvata', message: 'Dopo la modifica l’uscita torna in bozza e va approvata di nuovo.', confirmLabel: 'Salva e riporta in bozza', destructive: false }))) return;
    await run(act.update.mutateAsync({ copies: { [current]: draft } }), 'Testo salvato');
  }
  async function rewrite(only?: SocialChannel[]) {
    if (dirty && only && !(await confirm({ title: 'Rigenera il testo', message: 'Le tue modifiche non salvate di questo canale andranno perse.', confirmLabel: 'Rigenera', destructive: false }))) return;
    await run(act.copies.mutateAsync(only), only ? `Testo ${SOCIAL_CHANNELS[current].label} rigenerato` : 'Testi scritti');
  }
  const any = channels.some((c) => post.copies[c]);

  return (
    <div className="space-y-4">
      <StepIntro title="2 · Un testo su misura per ogni piattaforma">
        Ogni social ha le sue regole (lunghezza, hashtag, link nel primo commento). Scegli la piattaforma, correggi il testo e guarda a destra <strong>come apparirà il post</strong>. Le modifiche valgono solo per quella piattaforma.
      </StepIntro>
      <div role="tablist" aria-label="Canali" className="flex flex-wrap gap-1">
        {channels.map((c) => {
          const w = post.copies[c] ? copyWarnings(c, post.copies[c]!).length : 0;
          return (
            <button
              key={c}
              role="tab"
              aria-selected={c === current}
              onClick={() => setCurrent(c)}
              className={cn('rounded-md border px-3 py-1.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', c === current ? 'border-primary bg-primary/10 text-primary' : 'text-muted-foreground hover:text-foreground')}
            >
              <ChannelChip channel={c} className="mr-1.5 inline-grid align-middle" />{SOCIAL_CHANNELS[c].label}
              {!post.copies[c] ? <span className="ml-1.5 text-xs text-muted-foreground">· da scrivere</span> : w > 0 ? <span className="ml-1.5 rounded-full bg-amber-500 px-1.5 text-xs text-white">{w}</span> : null}
            </button>
          );
        })}
      </div>

      {noMaster ? (
        <p className="text-sm text-muted-foreground">Scrivi prima il copione: i testi dei canali nascono da lì.</p>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">{rule.guide}</p>
          {!draft ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
                <p className="font-medium">Il testo per {rule.label} non c&apos;è ancora</p>
                <div className="flex flex-wrap justify-center gap-2">
                  <Button onClick={() => rewrite([current])} disabled={busy || act.copies.isPending}>
                    {act.copies.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />} Scrivi per {rule.label}<CreditCost items={[{ feature: 'text_standard', units: 1 }]} />
                  </Button>
                  {!any && (
                    <Button variant="outline" onClick={() => rewrite(undefined)} disabled={busy || act.copies.isPending}>
                      Scrivi per tutti i canali<CreditCost items={[{ feature: 'text_standard', units: 1 }]} />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <Card>
              <CardContent className="space-y-4 p-4">
                {rule.titleMax !== undefined && (
                  <div className="space-y-1.5">
                    <Label htmlFor="cp-title">Titolo</Label>
                    <Input id="cp-title" value={draft.title} onChange={(e) => set({ title: e.target.value })} disabled={busy} />
                    <Counter n={draft.title.length} max={rule.titleMax} />
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="cp-text">Testo del post</Label>
                  <Textarea id="cp-text" rows={9} value={draft.text} onChange={(e) => set({ text: e.target.value })} disabled={busy} />
                  <Counter n={full.length} max={rule.textMax} label="con hashtag" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cp-tags">Hashtag ({rule.hashtags.min === rule.hashtags.max ? rule.hashtags.max : `${rule.hashtags.min}-${rule.hashtags.max}`})</Label>
                  <Input id="cp-tags" value={tags} onChange={(e) => set({ hashtags: textToTags(e.target.value) })} disabled={busy} placeholder="#formazione #hr" />
                </div>
                {rule.firstComment && (
                  <div className="space-y-1.5">
                    <Label htmlFor="cp-fc">Primo commento (il link va qui, non nel post)</Label>
                    <Textarea id="cp-fc" rows={2} value={draft.firstComment} onChange={(e) => set({ firstComment: e.target.value })} disabled={busy} />
                  </div>
                )}
                {rule.foldAt && (
                  <div className="rounded-md border bg-muted/30 p-3" aria-label="Anteprima del taglio">
                    <p className="mb-1 text-xs font-medium text-muted-foreground">Cosa si vede prima di «…altro» ({rule.foldAt} caratteri)</p>
                    <p className="whitespace-pre-wrap text-sm">
                      {draft.text.length > rule.foldAt ? `${draft.text.slice(0, rule.foldAt).trimEnd()}… ` : draft.text}
                      {draft.text.length > rule.foldAt && <span className="text-muted-foreground">altro</span>}
                    </p>
                  </div>
                )}
                {warnings.length > 0 && (
                  <ul className="space-y-1 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200" aria-label="Avvisi">
                    {warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button variant="outline" onClick={() => rewrite([current])} disabled={busy || act.copies.isPending}>
                    {act.copies.isPending ? <Loader2 className="animate-spin" /> : <RefreshCw />} Rigenera solo per {rule.label}<CreditCost items={[{ feature: 'text_standard', units: 1 }]} />
                  </Button>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">{dirty ? 'Modifiche non salvate.' : 'Salvato.'}</span>
                    <Button onClick={save} disabled={!dirty || busy || act.update.isPending}>
                      {act.update.isPending ? <Loader2 className="animate-spin" /> : <Save />} Salva
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
            <aside aria-label={`Anteprima ${rule.label}`} className="space-y-2 lg:sticky lg:top-4 lg:self-start">
              <p className="text-xs font-medium text-muted-foreground">Anteprima su {rule.label} (con le tue modifiche)</p>
              <PlatformMock channel={current} copy={draft} mediaUrl={post.covers[current]?.url ?? Object.values(post.sceneMedia).find((m) => m.kind === 'image')?.url ?? null} author={author} />
            </aside>
            </div>
          )}
          {any && channels.some((c) => !post.copies[c]) && (
            <Button variant="ghost" size="sm" onClick={() => rewrite(channels.filter((c) => !post.copies[c]))} disabled={busy || act.copies.isPending}>
              Scrivi i canali mancanti<CreditCost items={[{ feature: 'text_standard', units: 1 }]} />
            </Button>
          )}
        </>
      )}
    </div>
  );
}

function Counter({ n, max, label }: { n: number; max: number; label?: string }) {
  return (
    <p className={cn('text-xs tabular-nums', n > max ? 'font-medium text-destructive' : 'text-muted-foreground')}>
      {n} / {max} caratteri{label ? ` ${label}` : ''}
    </p>
  );
}
