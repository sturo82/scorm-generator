'use client';
import * as React from 'react';
import { ArrowDown, ArrowUp, ImagePlus, Loader2, Megaphone, Plus, RefreshCw, Save, Sparkles, Trash2 } from 'lucide-react';
import { SOCIAL_CLASSIC_MAX_SCENES, SOCIAL_MAX_SCENES, type SocialMaster, type SocialPostView, type SocialStyle } from '@scorm/contracts';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { CreditCost } from '@/components/ui/credit-cost';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useConfirm } from '@/components/ui/use-confirm';
import { useSocialCapabilities, useSocialPostActions } from '@/lib/api/hooks';
import { errText } from '@/components/podcasts/podcast-labels';
import { useToast } from '@/components/ui/toast';
import { StepIntro } from './social-ui';

const MIN_SCENES = 2;
/** Durata indicativa di un urlo (clip ElevenLabs, colpo compreso). */
const SHOUT_SEC = 1.5;
const INTENSITY: Record<number, string> = { 1: '1 · sicuro', 2: '2 · carico', 3: '3 · esplosivo', 4: '4 · urlato' };
/** Parole al secondo di una voce social (ritmo veloce). */
const WORDS_PER_SEC = 2.9;

const wordCount = (t: string) => t.split(/\s+/).filter(Boolean).length;

/** Il copione: un gancio, 2-8 scene (voce + illustrazione) e l'invito finale. È la fonte di video e testi. */
export function PostScript({ post, busy }: { post: SocialPostView; busy: boolean }) {
  const toast = useToast();
  const confirm = useConfirm();
  const act = useSocialPostActions(post.id);
  const caps = useSocialCapabilities().data;
  const stockVideo = caps?.stockVideo === true;
  const serverKey = JSON.stringify(post.master);
  const [draft, setDraft] = React.useState<SocialMaster | null>(post.master);
  const [title, setTitle] = React.useState(post.title);
  const [angle, setAngle] = React.useState(post.angle);
  const [style, setStyle] = React.useState<SocialStyle>(post.style);
  React.useEffect(() => setDraft(post.master), [serverKey]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => {
    setTitle(post.title);
    setAngle(post.angle);
    setStyle(post.style);
  }, [post.title, post.angle, post.style]);
  const jingle = style === 'jingle';
  const maxScenes = jingle ? SOCIAL_MAX_SCENES : SOCIAL_CLASSIC_MAX_SCENES;
  const imageUnits = jingle && post.premium && caps?.premiumImages ? 3.5 : 1;
  // Il copione salvato è dell'altro format: va riscritto (l'AI scrive la struttura giusta).
  const wrongShape = Boolean(draft) && (jingle ? !draft!.shout || !draft!.scenes.some((x) => x.shout) : draft!.scenes.some((x) => x.shout) || draft!.scenes.length > SOCIAL_CLASSIC_MAX_SCENES);

  const dirty = serverKey !== JSON.stringify(draft) || title !== post.title || angle !== post.angle || style !== post.style;
  const words = draft ? draft.scenes.reduce((n, s) => n + (s.shout ? 0 : wordCount(s.text)), 0) : 0;
  const shouts = draft ? draft.scenes.filter((s) => s.shout).length : 0;
  const seconds = Math.round(words / WORDS_PER_SEC + shouts * SHOUT_SEC);

  async function run<T>(p: Promise<T>, ok?: string) {
    try {
      await p;
      if (ok) toast.show(ok, 'success');
    } catch (e) {
      toast.show(errText(e), 'error');
    }
  }
  async function write() {
    if (style !== post.style) {
      // Il format scelto va salvato prima: l'AI scrive il copione del format dell'uscita.
      try {
        await act.update.mutateAsync({ style });
      } catch (e) {
        return toast.show(errText(e), 'error');
      }
    }
    if (post.master && !(await confirm({ title: 'Riscrivi il copione', message: 'Il copione attuale sarà sostituito. I video già fatti andranno rifatti.', confirmLabel: 'Riscrivi', destructive: false }))) return;
    await run(act.master.mutateAsync(), 'Copione scritto');
  }
  function setScene(i: number, patch: Partial<SocialMaster['scenes'][number]>) {
    setDraft((d) => (d ? { ...d, scenes: d.scenes.map((s, k) => (k === i ? { ...s, ...patch } : s)) } : d));
  }
  /** Cambia il testo dell'urlo: tutte le battute urlo dicono lo stesso testo. */
  function setShout(patch: Partial<NonNullable<SocialMaster['shout']>>) {
    setDraft((d) => {
      if (!d) return d;
      const shout = { text: d.shout?.text ?? '', spoken: d.shout?.spoken ?? '', ...patch };
      return { ...d, shout, scenes: d.scenes.map((x) => (x.shout ? { ...x, text: shout.text || x.text } : x)) };
    });
  }
  function addScene(shout: boolean) {
    setDraft((d) => {
      if (!d) return d;
      const id = `s${Date.now().toString(36)}`;
      const scene = shout
        ? { id, text: d.shout?.text || 'Urlo!', visual: `impact ${d.scenes.length + 1}`, onScreen: '', emphasis: [], media: 'illustration' as const, stockQuery: '', shout: true, intensity: 4 }
        : { id, text: '', visual: '', onScreen: '', emphasis: [], media: 'illustration' as const, stockQuery: '', shout: false, intensity: 1 };
      return { ...d, scenes: [...d.scenes, scene] };
    });
  }
  function move(i: number, dir: -1 | 1) {
    setDraft((d) => {
      if (!d) return d;
      const j = i + dir;
      if (j < 0 || j >= d.scenes.length) return d;
      const scenes = [...d.scenes];
      [scenes[i], scenes[j]] = [scenes[j]!, scenes[i]!];
      return { ...d, scenes };
    });
  }
  const fileRef = React.useRef<HTMLInputElement>(null);
  const uploadFor = React.useRef<string | null>(null);
  const [imgBusy, setImgBusy] = React.useState<string | null>(null);
  async function regen(sceneId: string) {
    setImgBusy(sceneId);
    await run(act.sceneImage.mutateAsync(sceneId), 'Immagine rigenerata: rifai i video');
    setImgBusy(null);
  }
  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    const sceneId = uploadFor.current;
    e.target.value = '';
    if (!file || !sceneId) return;
    if (file.size > 10 * 1024 * 1024) return toast.show('L’immagine supera i 10 MB', 'error');
    setImgBusy(sceneId);
    await run(act.sceneUpload.mutateAsync({ sceneId, file }), 'Immagine caricata: rifai i video');
    setImgBusy(null);
  }
  async function save() {
    if (!draft) return;
    const reopens = post.status === 'approved';
    if (reopens && !(await confirm({ title: 'Modifica un’uscita approvata', message: 'Dopo la modifica l’uscita torna in bozza e va approvata di nuovo.', confirmLabel: 'Salva e riporta in bozza', destructive: false }))) return;
    const masterChanged = serverKey !== JSON.stringify(draft);
    await run(
      act.update.mutateAsync({ title: title.trim() || post.title, angle: angle.trim(), ...(style !== post.style ? { style } : {}), ...(masterChanged && !wrongShape ? { master: draft } : {}) }),
      'Salvato',
    );
  }

  const imagesLocked = busy || dirty;
  return (
    <div className="space-y-4">
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={onFile} aria-hidden tabIndex={-1} />
      <StepIntro title="1 · Scrivi il copione: è la base di tutto">
        {jingle ? (
          <>Tormentone: un problema di chi guarda, poi <strong>l&apos;urlo del brand</strong> con il logo a tutto schermo, sempre più forte. Alla fine una risposta, l&apos;ultimo urlo e la chiusura con il pulsante. Da qui nascono il video e i testi di ogni piattaforma.</>
        ) : (
          <>Gancio, battute e invito finale. Da qui nascono <strong>il video</strong> (voce, immagini e sottotitoli) e <strong>i testi di ogni piattaforma</strong>. Ogni battuta ha la sua immagine: puoi rigenerarla o caricare la tua.</>
        )}
      </StepIntro>
      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="po-title">Titolo di lavoro</Label>
            <Input id="po-title" value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)} disabled={busy} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="po-angle">Taglio</Label>
            <Textarea id="po-angle" rows={2} value={angle} onChange={(e) => setAngle(e.target.value)} disabled={busy} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="po-style">Format</Label>
            <Select id="po-style" value={style} onChange={(e) => setStyle(e.target.value as SocialStyle)} disabled={busy}>
              <option value="classic">Classico: voce che spiega a battute rapide</option>
              <option value="jingle">Tormentone: problema → urlo del brand</option>
            </Select>
            {wrongShape && <p className="text-xs text-amber-700 dark:text-amber-300">Il copione è dell&apos;altro format: premi «Riscrivi con l&apos;AI» per scriverlo da capo in questo format.</p>}
          </div>
        </CardContent>
      </Card>

      {!draft ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
            <Sparkles className="size-7 text-primary" aria-hidden />
            <p className="font-medium">Il copione non c&apos;è ancora</p>
            <p className="max-w-md text-sm text-muted-foreground">
              {jingle
                ? 'L’AI scrive un tormentone di 15-25 secondi: 3 problemi di chi guarda, ognuno seguito dall’urlo del brand, una risposta e l’urlo finale. Poi lo correggi tu. Costa quanto un testo breve.'
                : 'L’AI scrive un video verticale di 20-40 secondi: un gancio forte, 5-8 battute rapide con la frase a schermo e l’immagine, e un invito finale. Poi lo correggi tu. Costa quanto un testo breve.'}
            </p>
            <Button onClick={write} disabled={busy || act.master.isPending}>
              {act.master.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />} Scrivi il copione<CreditCost items={[{ feature: 'text_standard', units: 1 }]} />
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardContent className="space-y-2 p-4">
              <Label htmlFor="po-hook">Gancio (la prima frase: deve fermare lo scorrimento in 2 secondi)</Label>
              <Input id="po-hook" value={draft.hook} maxLength={200} onChange={(e) => setDraft({ ...draft, hook: e.target.value })} disabled={busy} />
            </CardContent>
          </Card>
          {jingle && (
            <Card>
              <CardContent className="grid gap-3 p-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="po-shout"><Megaphone className="mr-1 inline size-3.5 text-primary" aria-hidden />L&apos;urlo (come si scrive)</Label>
                  <Input id="po-shout" value={draft.shout?.text ?? ''} maxLength={40} placeholder="es. K.Coach!" onChange={(e) => setShout({ text: e.target.value })} disabled={busy} />
                  <p className="text-xs text-muted-foreground">Va nei sottotitoli e nei testi. Nel video, al posto della scritta, compare il logo del brand.</p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="po-spoken">Come lo pronuncia la voce</Label>
                  <Input id="po-spoken" value={draft.shout?.spoken ?? ''} maxLength={60} placeholder="es. Kei Coach" onChange={(e) => setShout({ spoken: e.target.value })} disabled={busy} />
                  <p className="text-xs text-muted-foreground">Scrivilo come si legge (es. «K.Coach» → «Kei Coach»). Vuoto = come si scrive.</p>
                </div>
              </CardContent>
            </Card>
          )}
          <ol className="space-y-3" aria-label="Scene">
            {draft.scenes.map((s, i) =>
              s.shout ? (
                <li key={s.id}>
                  <Card className="border-primary/40 bg-primary/5">
                    <CardContent className="flex flex-wrap items-center gap-4 p-3">
                      <div className="relative aspect-[9/16] w-20 shrink-0 overflow-hidden rounded-md border bg-neutral-900">
                        {post.sceneMedia[s.id]?.url ? (
                          // eslint-disable-next-line @next/next/no-img-element -- URL firmato dinamico
                          <img src={post.sceneMedia[s.id]!.url} alt={`Sfondo dell'urlo ${i + 1}`} className="size-full object-cover" />
                        ) : (
                          <div className="grid size-full place-items-center p-1 text-center text-[9px] text-white/70">Sfondo d&apos;impatto: si crea con i video</div>
                        )}
                        <span className="absolute inset-x-1 top-1/2 -translate-y-1/2 truncate text-center text-[9px] font-black uppercase text-white">Logo</span>
                        {imgBusy === s.id && <span className="absolute inset-0 grid place-items-center bg-black/50"><Loader2 className="size-5 animate-spin text-white" /></span>}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <p className="flex items-center gap-1.5 text-sm font-semibold"><Megaphone className="size-4 text-primary" aria-hidden /> Urlo: «{draft.shout?.text || s.text}»</p>
                        <div className="flex flex-wrap items-center gap-2">
                          <Label htmlFor={`sc-i-${i}`} className="text-xs">Intensità</Label>
                          <Select id={`sc-i-${i}`} value={String(s.intensity)} onChange={(e) => setScene(i, { intensity: Number(e.target.value) })} disabled={busy} className="h-8 w-40">
                            {[1, 2, 3, 4].map((n) => (
                              <option key={n} value={n}>{INTENSITY[n]}</option>
                            ))}
                          </Select>
                          <Button size="xs" variant="outline" disabled={imagesLocked || imgBusy !== null} title={dirty ? 'Salva prima le modifiche' : undefined} onClick={() => regen(s.id)}>
                            <RefreshCw /> Nuovo sfondo<CreditCost items={[{ feature: 'image_generation', units: imageUnits }]} />
                          </Button>
                          <Button size="xs" variant="outline" disabled={imagesLocked || imgBusy !== null} title={dirty ? 'Salva prima le modifiche' : undefined} onClick={() => { uploadFor.current = s.id; fileRef.current?.click(); }}>
                            <ImagePlus /> Carica
                          </Button>
                        </div>
                        <p className="text-xs text-muted-foreground">Logo del brand a tutto schermo, colpo e scossa: più forti con l&apos;intensità. Di solito cresce fino all&apos;ultimo urlo.</p>
                      </div>
                      <div className="flex gap-1">
                        <Button size="icon" variant="ghost" aria-label={`Sposta su l'urlo ${i + 1}`} disabled={i === 0 || busy} onClick={() => move(i, -1)}><ArrowUp /></Button>
                        <Button size="icon" variant="ghost" aria-label={`Sposta giù l'urlo ${i + 1}`} disabled={i === draft.scenes.length - 1 || busy} onClick={() => move(i, 1)}><ArrowDown /></Button>
                        <Button size="icon" variant="ghost" aria-label={`Elimina l'urlo ${i + 1}`} disabled={draft.scenes.length <= MIN_SCENES || busy} onClick={() => setDraft({ ...draft, scenes: draft.scenes.filter((_, k) => k !== i) })}><Trash2 /></Button>
                      </div>
                    </CardContent>
                  </Card>
                </li>
              ) : (
              <li key={s.id}>
                <Card>
                  <CardContent className="space-y-3 p-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold">Scena {i + 1}</h3>
                      <div className="flex gap-1">
                        <Button size="icon" variant="ghost" aria-label={`Sposta su la scena ${i + 1}`} disabled={i === 0 || busy} onClick={() => move(i, -1)}><ArrowUp /></Button>
                        <Button size="icon" variant="ghost" aria-label={`Sposta giù la scena ${i + 1}`} disabled={i === draft.scenes.length - 1 || busy} onClick={() => move(i, 1)}><ArrowDown /></Button>
                        <Button size="icon" variant="ghost" aria-label={`Elimina la scena ${i + 1}`} disabled={draft.scenes.length <= MIN_SCENES || busy} onClick={() => setDraft({ ...draft, scenes: draft.scenes.filter((_, k) => k !== i) })}><Trash2 /></Button>
                      </div>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-[9rem_1fr]">
                      <div className="space-y-2">
                        <div className="relative mx-auto aspect-[9/16] w-36 overflow-hidden rounded-lg border bg-neutral-900 sm:mx-0">
                          {post.sceneMedia[s.id]?.url ? (
                            // eslint-disable-next-line @next/next/no-img-element -- URL firmato dinamico
                            <img src={post.sceneMedia[s.id]!.url} alt={`Immagine della scena ${i + 1}`} className="size-full object-cover" />
                          ) : (
                            <div className="grid size-full place-items-center p-2 text-center text-[11px] text-white/70">Immagine non ancora creata: si genera con «Genera i video»</div>
                          )}
                          {s.onScreen && <span className="absolute inset-x-1.5 top-2 rounded bg-yellow-300 px-1.5 py-0.5 text-center text-[10px] font-extrabold leading-tight text-black">{s.onScreen}</span>}
                          {imgBusy === s.id && <span className="absolute inset-0 grid place-items-center bg-black/50"><Loader2 className="size-6 animate-spin text-white" /></span>}
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <Button size="sm" variant="outline" disabled={imagesLocked || imgBusy !== null} title={dirty ? 'Salva prima le modifiche' : undefined} onClick={() => regen(s.id)}>
                            <RefreshCw /> Rigenera<CreditCost items={[{ feature: 'image_generation', units: imageUnits }]} />
                          </Button>
                          <Button size="sm" variant="outline" disabled={imagesLocked || imgBusy !== null} title={dirty ? 'Salva prima le modifiche' : undefined} onClick={() => { uploadFor.current = s.id; fileRef.current?.click(); }}>
                            <ImagePlus /> Carica la tua
                          </Button>
                        </div>
                      </div>
                      <div className="space-y-3">
                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor={`sc-t-${i}`}>Cosa dice la voce</Label>
                        <Textarea id={`sc-t-${i}`} rows={3} maxLength={600} value={s.text} onChange={(e) => setScene(i, { text: e.target.value })} disabled={busy} />
                        <p className="text-xs text-muted-foreground">{wordCount(s.text)} parole</p>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`sc-v-${i}`}>Cosa si vede</Label>
                        <Textarea id={`sc-v-${i}`} rows={3} maxLength={400} value={s.visual} onChange={(e) => setScene(i, { visual: e.target.value })} disabled={busy} />
                        <p className="text-xs text-muted-foreground">Senza testi scritti: i sottotitoli li aggiunge il video.</p>
                      </div>
                    </div>
                    <div className={stockVideo ? "grid gap-3 md:grid-cols-3" : "grid gap-3 md:grid-cols-2"}>
                      <div className="space-y-1.5">
                        <Label htmlFor={`sc-o-${i}`}>Frase a schermo</Label>
                        <Input id={`sc-o-${i}`} maxLength={60} value={s.onScreen} placeholder="es. ZERO URGENZA" onChange={(e) => setScene(i, { onScreen: e.target.value.toUpperCase() })} disabled={busy} />
                        <p className="text-xs text-muted-foreground">2-5 parole nel cartello giallo in alto.</p>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`sc-e-${i}`}>Parole da evidenziare</Label>
                        <Input
                          id={`sc-e-${i}`}
                          value={s.emphasis.join(', ')}
                          placeholder="es. urgenza"
                          onChange={(e) => setScene(i, { emphasis: e.target.value.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 4) })}
                          disabled={busy}
                        />
                        <p className="text-xs text-muted-foreground">Separate da virgola, prese dal parlato.</p>
                      </div>
                      {stockVideo && <div className="space-y-1.5">
                        <Label htmlFor={`sc-m-${i}`}>Immagine</Label>
                        <Select id={`sc-m-${i}`} value={s.media} onChange={(e) => setScene(i, { media: e.target.value as 'stock' | 'illustration' })} disabled={busy}>
                          <option value="illustration">Illustrazione AI</option>
                          <option value="stock">Spezzone video reale</option>
                        </Select>
                        {s.media === 'stock' && (
                          <Input aria-label={`Ricerca dello spezzone della scena ${i + 1} (in inglese)`} maxLength={80} value={s.stockQuery} placeholder="ricerca in inglese, es. team meeting" onChange={(e) => setScene(i, { stockQuery: e.target.value })} disabled={busy} />
                        )}
                      </div>}
                    </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </li>
              ),
            )}
          </ol>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" disabled={draft.scenes.length >= maxScenes || busy} onClick={() => addScene(false)}>
              <Plus /> Aggiungi {jingle ? 'battuta' : 'scena'}
            </Button>
            {jingle && (
              <Button variant="outline" size="sm" disabled={draft.scenes.length >= maxScenes || busy} onClick={() => addScene(true)}>
                <Megaphone /> Aggiungi urlo
              </Button>
            )}
            <span className="text-xs text-muted-foreground">
              {draft.scenes.length} {jingle ? `battute (${shouts} urli)` : 'scene'} · {words} parole · circa {seconds} secondi
              {jingle ? seconds > 30 && ' (un tormentone funziona sotto i 30 s: accorcia)' : seconds > 45 && ' (sopra i 45 s il video perde ritmo: accorcia)'}
            </span>
          </div>
          <Card>
            <CardContent className="space-y-2 p-4">
              <Label htmlFor="po-cta">{jingle ? 'Frase della chiusura (sopra il pulsante)' : <>Invito finale (è già detto nell&apos;ultima scena)</>}</Label>
              <Input id="po-cta" value={draft.cta} maxLength={200} onChange={(e) => setDraft({ ...draft, cta: e.target.value })} disabled={busy} />
              {jingle && (
                <div className="grid gap-3 pt-1 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="po-btn">Testo del pulsante</Label>
                    <Input id="po-btn" value={draft.ctaButton} maxLength={40} placeholder="es. Provalo ora →" onChange={(e) => setDraft({ ...draft, ctaButton: e.target.value })} disabled={busy} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="po-url">Indirizzo mostrato sotto</Label>
                    <Input id="po-url" value={draft.ctaUrl} maxLength={120} placeholder="es. www.tuosito.it" onChange={(e) => setDraft({ ...draft, ctaUrl: e.target.value })} disabled={busy} />
                  </div>
                  <p className="text-xs text-muted-foreground sm:col-span-2">Un video non ha link cliccabili: il pulsante è grafico. Il clic lo dai con il link in bio, lo sticker link delle storie, il link nel post o il pulsante delle inserzioni.</p>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {(draft || dirty) && (
        <div className="sticky bottom-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3 shadow-float">
          <span className="text-sm text-muted-foreground">{dirty ? 'Modifiche non salvate.' : 'Tutto salvato.'}</span>
          <div className="flex gap-2">
            {draft && (
              <Button variant="outline" onClick={write} disabled={busy || act.master.isPending}>
                {act.master.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />} Riscrivi con l&apos;AI<CreditCost items={[{ feature: 'text_standard', units: 1 }]} />
              </Button>
            )}
            <Button onClick={save} disabled={!dirty || busy || act.update.isPending || (draft ? draft.scenes.some((s) => !s.text.trim()) || !draft.hook.trim() || (jingle && !wrongShape && !draft.shout?.text.trim()) : false)}>
              {act.update.isPending ? <Loader2 className="animate-spin" /> : <Save />} Salva
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
