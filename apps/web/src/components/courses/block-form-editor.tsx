'use client';

import * as React from 'react';
import { Plus, Trash2, ChevronUp, ChevronDown, ImagePlus } from 'lucide-react';
import type { Block as BlockType } from '@scorm/contracts';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { RichTextField } from '@/components/courses/rich-text-field';

/** Tipi di block con form visuale (l'immagine interattiva ha il suo editor). Il JSON resta in «Avanzato». */
export const FORM_EDITABLE_TYPES = [
  'rich_text',
  'flashcard',
  'accordion_tabs',
  'timeline',
  'carousel_steps',
  'click_reveal',
  'dragdrop_match',
  'dragdrop_order',
  'sorting_categories',
  'branching_scenario',
  'video_checkpoint',
] as const;

export function isFormEditable(type: string): boolean {
  return (FORM_EDITABLE_TYPES as readonly string[]).includes(type);
}

type Payload = Record<string, unknown>;
const rt = (html = ''): { format: 'html'; html: string } => ({ format: 'html', html });
const uid = (): string => crypto.randomUUID();

/** Sposta un elemento dell'array da `from` a `to` (ritorna nuovo array). */
function move<T>(arr: T[], from: number, to: number): T[] {
  if (to < 0 || to >= arr.length) return arr;
  const copy = arr.slice();
  const [it] = copy.splice(from, 1);
  copy.splice(to, 0, it!);
  return copy;
}

/**
 * Editor visuale per-tipo dei block (Fase 1). Lavora su una copia del payload e
 * notifica onChange a ogni modifica; il dialog valida con lo schema Zod e salva.
 */
export function BlockFormEditor({
  block,
  onChange,
}: {
  block: BlockType;
  onChange: (payload: Payload) => void;
}) {
  const [payload, setPayload] = React.useState<Payload>(() => structuredClone(block.payload as Payload));

  // Riallinea se cambia il block (apertura su un altro elemento).
  React.useEffect(() => {
    setPayload(structuredClone(block.payload as Payload));
  }, [block]);

  const update = React.useCallback(
    (next: Payload) => {
      setPayload(next);
      onChange(next);
    },
    [onChange],
  );

  switch (block.type) {
    case 'rich_text':
      return <RichTextForm payload={payload} update={update} />;
    case 'flashcard':
      return <FlashcardForm payload={payload} update={update} />;
    case 'accordion_tabs':
      return <AccordionTabsForm payload={payload} update={update} />;
    case 'timeline':
      return <TimelineForm payload={payload} update={update} />;
    case 'carousel_steps':
      return <CarouselForm payload={payload} update={update} />;
    case 'click_reveal':
      return <ClickRevealForm payload={payload} update={update} />;
    case 'dragdrop_match':
      return <MatchForm payload={payload} update={update} />;
    case 'dragdrop_order':
      return <OrderForm payload={payload} update={update} />;
    case 'sorting_categories':
      return <SortingForm payload={payload} update={update} />;
    case 'branching_scenario':
      return <ScenarioForm payload={payload} update={update} />;
    case 'video_checkpoint':
      return <VideoForm payload={payload} update={update} />;
    default:
      return null;
  }
}

/** Campo "consegna" (prompt) comune ai block valutabili. */
function PromptField({ payload, update }: { payload: Payload; update: (p: Payload) => void }) {
  return (
    <div className="space-y-1">
      <Label>Consegna</Label>
      <Input
        value={(payload.prompt as string) ?? ''}
        placeholder="Istruzione per lo studente (es. «Abbina ogni voce…»)"
        onChange={(e) => update({ ...payload, prompt: e.target.value })}
      />
    </div>
  );
}

/* --- Riquadro riusabile di un elemento di lista (header + frecce + elimina) -- */
function ItemCard({
  title,
  index,
  total,
  onUp,
  onDown,
  onRemove,
  children,
}: {
  title: string;
  index: number;
  total: number;
  onUp: () => void;
  onDown: () => void;
  onRemove: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border bg-muted/20 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</span>
        <div className="flex items-center gap-0.5">
          <Button size="icon" variant="ghost" aria-label="Sposta su" disabled={index === 0} onClick={onUp}>
            <ChevronUp className="size-4" />
          </Button>
          <Button size="icon" variant="ghost" aria-label="Sposta giù" disabled={index === total - 1} onClick={onDown}>
            <ChevronDown className="size-4" />
          </Button>
          <Button size="icon" variant="ghost" aria-label="Elimina" onClick={onRemove}>
            <Trash2 className="size-4 text-destructive" />
          </Button>
        </div>
      </div>
      {children}
    </div>
  );
}

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button type="button" variant="outline" size="sm" className="w-full border-dashed" onClick={onClick}>
      <Plus className="size-4" /> {label}
    </Button>
  );
}

/* ------------------------------ immagini ---------------------------------- */
interface MediaLike { kind?: string; storageKey?: string; alt?: string; placeholderPrompt?: string; source?: string; attribution?: unknown }

/**
 * Immagine di un blocco o di una sua parte: anteprima, descrizione (alt) e cosa deve mostrare
 * (usato da «Genera immagini»). Il file arriva da «Genera immagini» o «Immagini stock» della
 * lezione; qui si cura il testo o si toglie l'immagine.
 */
function MediaField({ value, onChange, label = 'Immagine' }: { value?: MediaLike; onChange: (v?: MediaLike) => void; label?: string }) {
  if (!value) {
    return (
      <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" onClick={() => onChange({ kind: 'image', alt: '', placeholderPrompt: '', source: 'upload' })}>
        <ImagePlus className="size-4" /> Aggiungi {label.toLowerCase()}
      </Button>
    );
  }
  return (
    <div className="flex gap-3 rounded-md border bg-background p-2">
      <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded bg-muted text-center text-xs leading-tight text-muted-foreground">
        {value.storageKey ? (
          // eslint-disable-next-line @next/next/no-img-element -- URL firmato
          <img src={value.storageKey} alt="" className="size-full object-cover" />
        ) : (
          <span className="px-1">Da generare</span>
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-1.5">
        <Input className="h-8 text-sm" aria-label={`${label}: descrizione`} value={value.alt ?? ''} placeholder="Descrizione per chi non vede l'immagine" onChange={(e) => onChange({ ...value, alt: e.target.value })} />
        {!value.storageKey && (
          <Input className="h-8 text-sm" aria-label={`${label}: cosa deve mostrare`} value={value.placeholderPrompt ?? ''} placeholder="Cosa deve mostrare (per «Genera immagini»)" onChange={(e) => onChange({ ...value, placeholderPrompt: e.target.value })} />
        )}
        <p className="text-xs text-muted-foreground">
          {value.storageKey ? 'Per sostituirla usa l’icona immagine sulla riga del blocco: libreria, foto stock o file dal PC.' : 'Si crea con «Genera immagini», oppure si sceglie dalla libreria con l’icona immagine sulla riga del blocco.'}
        </p>
      </div>
      <Button type="button" size="icon" variant="ghost" aria-label={`Togli ${label.toLowerCase()}`} onClick={() => onChange(undefined)}>
        <Trash2 className="size-4 text-destructive" />
      </Button>
    </div>
  );
}

/* ----------------------------- rich_text ---------------------------------- */
function RichTextForm({ payload, update }: { payload: Payload; update: (p: Payload) => void }) {
  const content = (payload.content as { html?: string }) ?? {};
  return (
    <div className="space-y-2">
      <Label>Testo</Label>
      <RichTextField
        value={content.html ?? ''}
        ariaLabel="Contenuto testo"
        minHeight={160}
        onChange={(html) => update({ ...payload, content: rt(html) })}
      />
      <div className="space-y-2 pt-2">
        <p className="text-sm font-medium">Immagini del testo</p>
        {((payload.media as MediaLike[]) ?? []).map((m, i, all) => (
          <MediaField
            key={i}
            label={`Immagine ${i + 1}`}
            value={m}
            onChange={(v) => update({ ...payload, media: v ? all.map((x, j) => (j === i ? v : x)) : all.filter((_, j) => j !== i) })}
          />
        ))}
        <MediaField label="Immagine" value={undefined} onChange={(v) => v && update({ ...payload, media: [...((payload.media as MediaLike[]) ?? []), v] })} />
      </div>
    </div>
  );
}

/* ------------------------------ flashcard --------------------------------- */
interface Card { id: string; front: { html: string }; back: { html: string } }
function FlashcardForm({ payload, update }: { payload: Payload; update: (p: Payload) => void }) {
  const cards = (payload.cards as Card[]) ?? [];
  const set = (next: Card[]) => update({ ...payload, cards: next });
  return (
    <div className="space-y-3">
      {cards.map((c, i) => (
        <ItemCard
          key={c.id}
          title={`Carta ${i + 1}`}
          index={i}
          total={cards.length}
          onUp={() => set(move(cards, i, i - 1))}
          onDown={() => set(move(cards, i, i + 1))}
          onRemove={() => set(cards.filter((_, j) => j !== i))}
        >
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Fronte (domanda)</Label>
              <RichTextField value={c.front?.html ?? ''} ariaLabel={`Fronte carta ${i + 1}`} onChange={(html) => set(cards.map((x, j) => (j === i ? { ...x, front: rt(html) } : x)))} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Retro (risposta)</Label>
              <RichTextField value={c.back?.html ?? ''} ariaLabel={`Retro carta ${i + 1}`} onChange={(html) => set(cards.map((x, j) => (j === i ? { ...x, back: rt(html) } : x)))} />
            </div>
          </div>
        </ItemCard>
      ))}
      <AddButton label="Aggiungi carta" onClick={() => set([...cards, { id: uid(), front: rt(), back: rt() }])} />
    </div>
  );
}

/* --------------------------- accordion_tabs ------------------------------- */
interface Panel { id: string; title: string; content: { html: string } }
function AccordionTabsForm({ payload, update }: { payload: Payload; update: (p: Payload) => void }) {
  const panels = (payload.panels as Panel[]) ?? [];
  const variant = (payload.variant as string) === 'tabs' ? 'tabs' : 'accordion';
  const set = (next: Panel[]) => update({ ...payload, panels: next });
  return (
    <div className="space-y-3">
      <label className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">Tipo:</span>
        <select
          value={variant}
          onChange={(e) => update({ ...payload, variant: e.target.value })}
          className="h-9 rounded-md border bg-background px-2 text-sm"
        >
          <option value="accordion">Accordion</option>
          <option value="tabs">Tab</option>
        </select>
      </label>
      {panels.map((p, i) => (
        <ItemCard
          key={p.id}
          title={`Pannello ${i + 1}`}
          index={i}
          total={panels.length}
          onUp={() => set(move(panels, i, i - 1))}
          onDown={() => set(move(panels, i, i + 1))}
          onRemove={() => set(panels.filter((_, j) => j !== i))}
        >
          <div className="space-y-2">
            <Input value={p.title} placeholder="Titolo del pannello" onChange={(e) => set(panels.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
            <RichTextField value={p.content?.html ?? ''} ariaLabel={`Contenuto pannello ${i + 1}`} onChange={(html) => set(panels.map((x, j) => (j === i ? { ...x, content: rt(html) } : x)))} />
          </div>
        </ItemCard>
      ))}
      <AddButton label="Aggiungi pannello" onClick={() => set([...panels, { id: uid(), title: '', content: rt() }])} />
    </div>
  );
}

/* ------------------------------- timeline --------------------------------- */
interface Ev { id: string; date: string; title: string; content: { html: string }; media?: MediaLike }
function TimelineForm({ payload, update }: { payload: Payload; update: (p: Payload) => void }) {
  const events = (payload.events as Ev[]) ?? [];
  const set = (next: Ev[]) => update({ ...payload, events: next });
  return (
    <div className="space-y-3">
      {events.map((ev, i) => (
        <ItemCard
          key={ev.id}
          title={`Tappa ${i + 1}`}
          index={i}
          total={events.length}
          onUp={() => set(move(events, i, i - 1))}
          onDown={() => set(move(events, i, i + 1))}
          onRemove={() => set(events.filter((_, j) => j !== i))}
        >
          <div className="space-y-2">
            <div className="grid gap-2 sm:grid-cols-[140px_1fr]">
              <Input value={ev.date} placeholder="Data / periodo" onChange={(e) => set(events.map((x, j) => (j === i ? { ...x, date: e.target.value } : x)))} />
              <Input value={ev.title} placeholder="Titolo della tappa" onChange={(e) => set(events.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
            </div>
            <RichTextField value={ev.content?.html ?? ''} ariaLabel={`Contenuto tappa ${i + 1}`} onChange={(html) => set(events.map((x, j) => (j === i ? { ...x, content: rt(html) } : x)))} />
            <MediaField value={ev.media} onChange={(v) => set(events.map((x, j) => (j === i ? { ...x, media: v } : x)))} />
          </div>
        </ItemCard>
      ))}
      <AddButton label="Aggiungi tappa" onClick={() => set([...events, { id: uid(), date: '', title: '', content: rt() }])} />
    </div>
  );
}

/* --------------------------- carousel_steps ------------------------------- */
interface Step { id: string; title: string; content: { html: string }; media?: MediaLike }
function CarouselForm({ payload, update }: { payload: Payload; update: (p: Payload) => void }) {
  const steps = (payload.steps as Step[]) ?? [];
  const set = (next: Step[]) => update({ ...payload, steps: next });
  return (
    <div className="space-y-3">
      {steps.map((s, i) => (
        <ItemCard
          key={s.id}
          title={`Passo ${i + 1}`}
          index={i}
          total={steps.length}
          onUp={() => set(move(steps, i, i - 1))}
          onDown={() => set(move(steps, i, i + 1))}
          onRemove={() => set(steps.filter((_, j) => j !== i))}
        >
          <div className="space-y-2">
            <Input value={s.title} placeholder="Titolo del passo" onChange={(e) => set(steps.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
            <RichTextField value={s.content?.html ?? ''} ariaLabel={`Contenuto passo ${i + 1}`} onChange={(html) => set(steps.map((x, j) => (j === i ? { ...x, content: rt(html) } : x)))} />
            <MediaField value={s.media} onChange={(v) => set(steps.map((x, j) => (j === i ? { ...x, media: v } : x)))} />
          </div>
        </ItemCard>
      ))}
      <AddButton label="Aggiungi passo" onClick={() => set([...steps, { id: uid(), title: '', content: rt() }])} />
    </div>
  );
}

/* ---------------------------- click_reveal -------------------------------- */
interface Reveal { id: string; trigger: string; content: { html: string } }
function ClickRevealForm({ payload, update }: { payload: Payload; update: (p: Payload) => void }) {
  const items = (payload.items as Reveal[]) ?? [];
  const set = (next: Reveal[]) => update({ ...payload, items: next });
  return (
    <div className="space-y-3">
      {items.map((it, i) => (
        <ItemCard
          key={it.id}
          title={`Elemento ${i + 1}`}
          index={i}
          total={items.length}
          onUp={() => set(move(items, i, i - 1))}
          onDown={() => set(move(items, i, i + 1))}
          onRemove={() => set(items.filter((_, j) => j !== i))}
        >
          <div className="space-y-2">
            <Input value={it.trigger} placeholder="Testo del trigger (ciò che si clicca)" onChange={(e) => set(items.map((x, j) => (j === i ? { ...x, trigger: e.target.value } : x)))} />
            <RichTextField value={it.content?.html ?? ''} ariaLabel={`Contenuto rivelato ${i + 1}`} onChange={(html) => set(items.map((x, j) => (j === i ? { ...x, content: rt(html) } : x)))} />
          </div>
        </ItemCard>
      ))}
      <AddButton label="Aggiungi elemento" onClick={() => set([...items, { id: uid(), trigger: '', content: rt() }])} />
    </div>
  );
}

/* --------------------------- dragdrop_match ------------------------------- */
interface Pair { id: string; left: string; right: string }
function MatchForm({ payload, update }: { payload: Payload; update: (p: Payload) => void }) {
  const pairs = (payload.pairs as Pair[]) ?? [];
  const set = (next: Pair[]) => update({ ...payload, pairs: next });
  return (
    <div className="space-y-3">
      <PromptField payload={payload} update={update} />
      <Label className="pt-1">Coppie da abbinare</Label>
      {pairs.map((p, i) => (
        <ItemCard
          key={p.id}
          title={`Coppia ${i + 1}`}
          index={i}
          total={pairs.length}
          onUp={() => set(move(pairs, i, i - 1))}
          onDown={() => set(move(pairs, i, i + 1))}
          onRemove={() => set(pairs.filter((_, j) => j !== i))}
        >
          <div className="grid gap-2 sm:grid-cols-2">
            <Input value={p.left} placeholder="Voce (sinistra)" onChange={(e) => set(pairs.map((x, j) => (j === i ? { ...x, left: e.target.value } : x)))} />
            <Input value={p.right} placeholder="Corrispondenza (destra)" onChange={(e) => set(pairs.map((x, j) => (j === i ? { ...x, right: e.target.value } : x)))} />
          </div>
        </ItemCard>
      ))}
      <AddButton label="Aggiungi coppia" onClick={() => set([...pairs, { id: uid(), left: '', right: '' }])} />
      <p className="text-xs text-muted-foreground">Servono almeno 2 coppie.</p>
      <ScoringFields payload={payload} update={update} />
    </div>
  );
}

/* --------------------------- dragdrop_order ------------------------------- */
interface OrderItem { id: string; label: string; correctPosition: number }
function OrderForm({ payload, update }: { payload: Payload; update: (p: Payload) => void }) {
  const items = (payload.items as OrderItem[]) ?? [];
  // L'ordine corretto è l'ordine in cui compaiono: correctPosition = indice+1.
  const set = (next: OrderItem[]) =>
    update({ ...payload, items: next.map((it, i) => ({ ...it, correctPosition: i + 1 })) });
  return (
    <div className="space-y-3">
      <PromptField payload={payload} update={update} />
      <Label className="pt-1">Elementi (nell&apos;ordine CORRETTO)</Label>
      <p className="text-xs text-muted-foreground">
        Disponi gli elementi nella sequenza giusta con le frecce: il player li mescola allo studente.
      </p>
      {items.map((it, i) => (
        <ItemCard
          key={it.id}
          title={`Posizione ${i + 1}`}
          index={i}
          total={items.length}
          onUp={() => set(move(items, i, i - 1))}
          onDown={() => set(move(items, i, i + 1))}
          onRemove={() => set(items.filter((_, j) => j !== i))}
        >
          <Input value={it.label} placeholder="Testo dell'elemento" onChange={(e) => set(items.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
        </ItemCard>
      ))}
      <AddButton label="Aggiungi elemento" onClick={() => set([...items, { id: uid(), label: '', correctPosition: items.length + 1 }])} />
      <p className="text-xs text-muted-foreground">Servono almeno 2 elementi.</p>
      <ScoringFields payload={payload} update={update} />
    </div>
  );
}

/* -------------------------- sorting_categories ---------------------------- */
interface SCat { id: string; label: string }
interface SItem { id: string; label: string; categoryId: string }
function SortingForm({ payload, update }: { payload: Payload; update: (p: Payload) => void }) {
  const categories = (payload.categories as SCat[]) ?? [];
  const items = (payload.items as SItem[]) ?? [];
  const setCats = (next: SCat[]) => update({ ...payload, categories: next });
  const setItems = (next: SItem[]) => update({ ...payload, items: next });
  return (
    <div className="space-y-4">
      <PromptField payload={payload} update={update} />

      <div className="space-y-2">
        <Label>Categorie</Label>
        {categories.map((c, i) => (
          <div key={c.id} className="flex items-center gap-2">
            <Input value={c.label} placeholder={`Categoria ${i + 1}`} onChange={(e) => setCats(categories.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
            <Button size="icon" variant="ghost" aria-label="Elimina categoria" onClick={() => setCats(categories.filter((_, j) => j !== i))}>
              <Trash2 className="size-4 text-destructive" />
            </Button>
          </div>
        ))}
        <AddButton label="Aggiungi categoria" onClick={() => setCats([...categories, { id: uid(), label: '' }])} />
        <p className="text-xs text-muted-foreground">Servono almeno 2 categorie.</p>
      </div>

      <div className="space-y-2">
        <Label>Elementi da classificare</Label>
        {items.map((it, i) => (
          <ItemCard
            key={it.id}
            title={`Elemento ${i + 1}`}
            index={i}
            total={items.length}
            onUp={() => setItems(move(items, i, i - 1))}
            onDown={() => setItems(move(items, i, i + 1))}
            onRemove={() => setItems(items.filter((_, j) => j !== i))}
          >
            <div className="grid gap-2 sm:grid-cols-[1fr_180px]">
              <Input value={it.label} placeholder="Testo dell'elemento" onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
              <select
                value={it.categoryId}
                onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, categoryId: e.target.value } : x)))}
                className="h-9 rounded-md border bg-background px-2 text-sm"
              >
                <option value="">— categoria —</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.label || 'senza nome'}</option>
                ))}
              </select>
            </div>
          </ItemCard>
        ))}
        <AddButton label="Aggiungi elemento" onClick={() => setItems([...items, { id: uid(), label: '', categoryId: categories[0]?.id ?? '' }])} />
        <p className="text-xs text-muted-foreground">Servono almeno 2 elementi, ciascuno assegnato a una categoria.</p>
      </div>
      <ScoringFields payload={payload} update={update} />
    </div>
  );
}

/* -------------------------- branching_scenario ---------------------------- */
interface Choice {
  id: string;
  label: string;
  nextNodeId?: string;
  feedback?: string;
  score?: number;
  sets?: string[];
  requires?: string[];
  forbids?: string[];
}
interface Node {
  id: string;
  content: { html: string };
  choices: Choice[];
  title?: string;
  situation?: string;
  question?: string;
  narration?: string;
  outcome?: 'positive' | 'partial' | 'negative';
  role?: 'teach' | 'quiz';
  media?: { kind?: string; storageKey?: string; videoGenStatus?: string; placeholderPrompt?: string; alt?: string };
}
const stripHtml = (html: string): string => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const escapeHtml = (t: string): string => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const listOf = (v: string): string[] | undefined => {
  const out = v.split(',').map((x) => x.trim()).filter(Boolean);
  return out.length > 0 ? out : undefined;
};

/** Campo per i «segni» della memoria delle scelte (slug separati da virgola). */
function FlagsInput({ label, hint, value, onChange }: { label: string; hint: string; value?: string[]; onChange: (v?: string[]) => void }) {
  const [draft, setDraft] = React.useState((value ?? []).join(', '));
  React.useEffect(() => setDraft((value ?? []).join(', ')), [value]);
  return (
    <label className="block space-y-0.5 text-xs text-muted-foreground" title={hint}>
      <span>{label}</span>
      <Input className="h-8 text-sm" value={draft} placeholder="es. verificato" onChange={(e) => setDraft(e.target.value)} onBlur={() => onChange(listOf(draft))} />
    </label>
  );
}

/**
 * Libro-game: ogni scena ha titolo, situazione, domanda, copione della voce e (nei finali)
 * l'esito; ogni scelta porta a una scena, ha un punteggio, la sua conseguenza e i segni della
 * memoria delle scelte. Una scena aperta alla volta.
 */
function ScenarioForm({ payload, update }: { payload: Payload; update: (p: Payload) => void }) {
  const nodes = (payload.nodes as Node[]) ?? [];
  const startNodeId = (payload.startNodeId as string) ?? nodes[0]?.id ?? '';
  const [openId, setOpenId] = React.useState<string | null>(startNodeId || null);
  const setNodes = (next: Node[]) => update({ ...payload, nodes: next });
  const patchNode = (i: number, patch: Partial<Node>) => setNodes(nodes.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const patchChoice = (i: number, ci: number, patch: Partial<Choice>) =>
    setNodes(nodes.map((x, j) => (j === i ? { ...x, choices: x.choices.map((y, k) => (k === ci ? { ...y, ...patch } : y)) } : x)));
  const situationOf = (n: Node): string => n.situation ?? stripHtml(n.content?.html ?? '');
  const nodeLabel = (n: Node, i: number): string => {
    const name = n.title || situationOf(n).slice(0, 32);
    return `Scena ${i + 1}${name ? ` · ${name}` : ''}`;
  };
  const kindOf = (n: Node): string => ((n.choices ?? []).length === 0 ? 'Finale' : (n.choices ?? []).length === 1 ? 'Racconto' : 'Decisione');

  return (
    <div className="space-y-3">
      <label className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">Scena iniziale:</span>
        <select value={startNodeId} onChange={(e) => update({ ...payload, startNodeId: e.target.value })} className="h-9 flex-1 rounded-md border bg-background px-2 text-sm">
          {nodes.map((n, i) => (
            <option key={n.id} value={n.id}>{nodeLabel(n, i)}</option>
          ))}
        </select>
      </label>

      {nodes.map((n, i) => {
        const open = openId === n.id;
        const kind = kindOf(n);
        const clip = n.media?.kind === 'video' ? (n.media.storageKey ? 'Clip pronta' : n.media.videoGenStatus === 'processing' ? 'Clip in lavorazione' : 'Clip da generare') : null;
        const words = (n.narration ?? '').trim() ? (n.narration ?? '').trim().split(/\s+/).length : 0;
        return (
          <div key={n.id} className="rounded-lg border bg-muted/20">
            <div className="flex items-center gap-2 px-3 py-2">
              <button type="button" onClick={() => setOpenId(open ? null : n.id)} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                <ChevronDown className={`size-4 shrink-0 text-muted-foreground transition-transform ${open ? '' : '-rotate-90'}`} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{nodeLabel(n, i)}</span>
                  <span className="block text-xs text-muted-foreground">
                    {kind}
                    {n.id === startNodeId ? ' · iniziale' : ''}
                    {kind === 'Finale' && n.outcome ? ` · ${n.outcome === 'positive' ? 'risolta' : n.outcome === 'partial' ? 'in parte' : 'compromessa'}` : ''}
                    {clip ? ` · ${clip}` : ''}
                  </span>
                </span>
              </button>
              <Button size="icon" variant="ghost" aria-label={`Elimina scena ${i + 1}`} onClick={() => setNodes(nodes.filter((_, j) => j !== i))}>
                <Trash2 className="size-4 text-destructive" />
              </Button>
            </div>
            {open && (
              <div className="space-y-3 border-t p-3">
                <div className="grid gap-2 sm:grid-cols-[1fr_200px]">
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Titolo della scena</Label>
                    <Input value={n.title ?? ''} placeholder="es. La telefonata" onChange={(e) => patchNode(i, { title: e.target.value || undefined })} />
                  </div>
                  {kind === 'Finale' && (
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">Esito</Label>
                      <select value={n.outcome ?? ''} onChange={(e) => patchNode(i, { outcome: (e.target.value || undefined) as Node['outcome'] })} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
                        <option value="">Dal punteggio</option>
                        <option value="positive">Situazione risolta</option>
                        <option value="partial">Risolta in parte</option>
                        <option value="negative">Compromessa</option>
                      </select>
                    </div>
                  )}
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">{kind === 'Finale' ? 'Com\u2019è andata e perché' : 'Situazione'} (sempre visibile sotto il video)</Label>
                  <textarea
                    value={situationOf(n)}
                    rows={2}
                    onChange={(e) => patchNode(i, { situation: e.target.value, content: rt(e.target.value ? `<p>${escapeHtml(e.target.value)}</p>` : '') })}
                    className="w-full resize-y rounded-md border bg-background px-2 py-1.5 text-sm"
                  />
                </div>
                {kind === 'Decisione' && (
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Domanda della decisione</Label>
                    <Input value={n.question ?? ''} placeholder="es. Il cliente minaccia di andarsene. Cosa fai?" onChange={(e) => patchNode(i, { question: e.target.value || undefined })} />
                  </div>
                )}
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Copione della voce ({words} parole)</Label>
                  <textarea
                    value={n.narration ?? ''}
                    rows={3}
                    placeholder="Cosa dice la voce nella clip: la conseguenza della scelta, la situazione, la domanda."
                    onChange={(e) => patchNode(i, { narration: e.target.value || undefined })}
                    className="w-full resize-y rounded-md border bg-background px-2 py-1.5 text-sm"
                  />
                  {n.media?.storageKey && <p className="text-xs text-muted-foreground">La clip è già pronta: per sentire il nuovo copione va rigenerata.</p>}
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">Scelte</p>
                  {(n.choices ?? []).map((ch, ci) => (
                    <div key={ch.id} className="space-y-2 rounded-md border bg-background p-2">
                      <div className="flex items-center gap-2">
                        <Input value={ch.label} placeholder={`Scelta ${ci + 1} (un\u2019azione in prima persona)`} onChange={(e) => patchChoice(i, ci, { label: e.target.value })} />
                        <Button size="icon" variant="ghost" aria-label="Elimina scelta" onClick={() => setNodes(nodes.map((x, j) => (j === i ? { ...x, choices: x.choices.filter((_, k) => k !== ci) } : x)))}>
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-[1fr_150px]">
                        <label className="block space-y-0.5 text-xs text-muted-foreground">
                          <span>Porta a</span>
                          <select value={ch.nextNodeId ?? ''} onChange={(e) => patchChoice(i, ci, { nextNodeId: e.target.value || undefined })} className="h-8 w-full rounded-md border bg-background px-2 text-sm">
                            <option value="">Fine (chiude il percorso)</option>
                            {nodes.map((nn, ni) => (
                              <option key={nn.id} value={nn.id}>{nodeLabel(nn, ni)}</option>
                            ))}
                          </select>
                        </label>
                        <label className="block space-y-0.5 text-xs text-muted-foreground">
                          <span>Valutazione</span>
                          <select value={String(ch.score ?? '')} onChange={(e) => patchChoice(i, ci, { score: e.target.value === '' ? undefined : Number(e.target.value) })} className="h-8 w-full rounded-md border bg-background px-2 text-sm">
                            <option value="">Nessuna</option>
                            <option value="10">Migliore (10)</option>
                            <option value="5">Parziale (5)</option>
                            <option value="0">Sbagliata (0)</option>
                          </select>
                        </label>
                      </div>
                      <label className="block space-y-0.5 text-xs text-muted-foreground">
                        <span>Conseguenza (una frase)</span>
                        <Input className="h-8 text-sm" value={ch.feedback ?? ''} placeholder="Che cosa provoca questa scelta" onChange={(e) => patchChoice(i, ci, { feedback: e.target.value || undefined })} />
                      </label>
                      <details className="text-xs">
                        <summary className="cursor-pointer text-muted-foreground">Memoria delle scelte</summary>
                        <div className="mt-2 grid gap-2 sm:grid-cols-3">
                          <FlagsInput label="Lascia il segno" hint="Segni che questa scelta lascia, per le scelte successive" value={ch.sets} onChange={(v) => patchChoice(i, ci, { sets: v })} />
                          <FlagsInput label="Compare solo se" hint="La scelta compare solo se tutti questi segni ci sono" value={ch.requires} onChange={(v) => patchChoice(i, ci, { requires: v })} />
                          <FlagsInput label="Non compare se" hint="La scelta sparisce se anche uno di questi segni c'è" value={ch.forbids} onChange={(v) => patchChoice(i, ci, { forbids: v })} />
                        </div>
                      </details>
                    </div>
                  ))}
                  <Button type="button" variant="outline" size="sm" onClick={() => setNodes(nodes.map((x, j) => (j === i ? { ...x, choices: [...(x.choices ?? []), { id: uid(), label: '' }] } : x)))}>
                    <Plus className="size-4" /> Scelta
                  </Button>
                </div>
              </div>
            )}
          </div>
        );
      })}
      <AddButton
        label="Aggiungi scena"
        onClick={() => {
          const id = uid();
          setNodes([...nodes, { id, content: rt(), choices: [], media: { kind: 'video', alt: '' } }]);
          setOpenId(id);
        }}
      />
    </div>
  );
}

/** Punteggio e feedback comuni agli esercizi valutati. */
function ScoringFields({ payload, update }: { payload: Payload; update: (p: Payload) => void }) {
  return (
    <details className="rounded-lg border bg-muted/20 p-3">
      <summary className="cursor-pointer text-sm font-medium">Punteggio e feedback</summary>
      <div className="mt-3 space-y-2">
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Punti</span>
          <Input
            type="number"
            min={0}
            className="h-9 w-24"
            value={String((payload.points as number | undefined) ?? 1)}
            onChange={(e) => update({ ...payload, points: Math.max(0, Number(e.target.value) || 0) })}
          />
        </label>
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">Messaggio se è tutto giusto</Label>
          <Input value={(payload.feedbackCorrect as string) ?? ''} placeholder="es. Ottimo, hai collegato tutto correttamente." onChange={(e) => update({ ...payload, feedbackCorrect: e.target.value || undefined })} />
        </div>
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">Messaggio se c&apos;è qualche errore</Label>
          <Input value={(payload.feedbackIncorrect as string) ?? ''} placeholder="es. Rivedi le definizioni e riprova." onChange={(e) => update({ ...payload, feedbackIncorrect: e.target.value || undefined })} />
        </div>
      </div>
    </details>
  );
}

/* --------------------------- video_checkpoint ----------------------------- */
interface VSection { id: string; title: string; content: { html: string } }
interface VCheckpoint { id: string; atSeconds: number; question: string; questionId?: string }
interface VCue { id: string; start: number; end?: number; speaker?: string; text: string }
type VSource = 'upload' | 'youtube' | 'vimeo' | 'twitch';

/** Secondi → «m:ss». */
function toClock(s: number): string {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, '0')}`;
}
/** «m:ss», «h:mm:ss» o secondi → secondi (NaN se non valido). */
function fromClock(v: string): number {
  const parts = v.trim().split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return NaN;
  return parts.reduce((acc, n) => acc * 60 + n, 0);
}

/** Campo tempo «m:ss»: si conferma all'uscita dal campo, così si può scrivere liberamente. */
function ClockInput({ value, onChange, label }: { value: number; onChange: (sec: number) => void; label: string }) {
  const [draft, setDraft] = React.useState(toClock(value));
  React.useEffect(() => setDraft(toClock(value)), [value]);
  const bad = !Number.isFinite(fromClock(draft));
  return (
    <Input
      aria-label={label}
      value={draft}
      placeholder="m:ss"
      className={`h-9 w-24 font-mono tabular-nums ${bad ? 'border-destructive' : ''}`}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        const s = fromClock(draft);
        if (Number.isFinite(s)) onChange(s);
        else setDraft(toClock(value));
      }}
    />
  );
}

/** Scheda del form video: un titolo, una frase che spiega e il contenuto. */
function VideoTabs({ tabs, value, onChange }: { tabs: Array<{ id: string; label: string; count?: number }>; value: string; onChange: (id: string) => void }) {
  return (
    <div role="tablist" aria-label="Parti del video" className="flex gap-1 overflow-x-auto rounded-lg border bg-muted/30 p-1">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
            value === t.id ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          {t.label}
          {t.count ? <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums">{t.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

/**
 * Video: sorgente e didascalia, sezioni di approfondimento, trascrizione e checkpoint. Il file
 * si carica (o si sceglie dalla libreria, o si genera con l'avatar) dal menu ⋮ della riga del
 * blocco; qui si sceglie un video esterno e si curano i testi.
 */
function VideoForm({ payload, update }: { payload: Payload; update: (p: Payload) => void }) {
  const [tab, setTab] = React.useState('source');
  const video = (payload.video as Record<string, unknown>) ?? { kind: 'video', alt: '', source: 'upload' };
  const source = ((video.source as string) || 'upload') as VSource;
  const sections = (payload.sections as VSection[]) ?? [];
  const checkpoints = (payload.checkpoints as VCheckpoint[]) ?? [];
  const transcript = (payload.transcript as VCue[]) ?? [];
  const status = (payload.transcriptStatus as string) ?? 'none';
  const setVideo = (patch: Record<string, unknown>) => update({ ...payload, video: { ...video, ...patch } });
  const setSections = (next: VSection[]) => update({ ...payload, sections: next });
  const setCheckpoints = (next: VCheckpoint[]) => update({ ...payload, checkpoints: next });
  const setTranscript = (next: VCue[]) => update({ ...payload, transcript: next });
  const hasFile = Boolean(video.storageKey);
  const genStatus = payload.videoGenStatus as string | undefined;

  return (
    <div className="space-y-4">
      <VideoTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'source', label: 'Video' },
          { id: 'sections', label: 'Approfondimenti', count: sections.length },
          { id: 'transcript', label: 'Trascrizione', count: transcript.length },
          { id: 'checkpoints', label: 'Domande', count: checkpoints.length },
        ]}
      />

      {tab === 'source' && (
        <div className="space-y-4">
          <div className="space-y-1">
            <Label>Da dove arriva il video</Label>
            <div className="grid gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Sorgente del video">
              {(
                [
                  ['upload', 'File caricato'],
                  ['youtube', 'YouTube'],
                  ['vimeo', 'Vimeo'],
                  ['twitch', 'Twitch'],
                ] as Array<[VSource, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={source === id}
                  onClick={() => setVideo({ source: id })}
                  className={`rounded-md border px-3 py-2 text-sm transition-colors ${source === id ? 'border-primary bg-primary/10 font-medium text-primary' : 'hover:bg-accent/50'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {source === 'upload' ? (
            <p className="rounded-md border bg-muted/30 p-3 text-sm text-muted-foreground">
              {genStatus === 'processing'
                ? 'Il video con avatar è in generazione: comparirà qui appena pronto.'
                : hasFile
                  ? 'Il file video è caricato. Per sostituirlo usa il menu ⋮ della riga del blocco: «Carica video», «Dalla libreria» o «Genera video avatar».'
                  : 'Nessun file ancora. Dal menu ⋮ della riga del blocco puoi caricarlo, sceglierlo dalla libreria o generarlo con un avatar.'}
            </p>
          ) : (
            <div className="space-y-1">
              <Label htmlFor="video-external-url">Indirizzo del video</Label>
              <Input
                id="video-external-url"
                value={(video.externalUrl as string) ?? ''}
                placeholder={source === 'youtube' ? 'https://www.youtube.com/watch?v=…' : source === 'vimeo' ? 'https://vimeo.com/…' : 'https://www.twitch.tv/videos/…'}
                onChange={(e) => setVideo({ externalUrl: e.target.value.trim(), externalId: undefined })}
              />
              <p className="text-xs text-muted-foreground">
                Il video esterno si vede solo con la connessione a internet (anche nel pacchetto SCORM) e non ha la trascrizione automatica.
              </p>
            </div>
          )}
          <div className="space-y-1">
            <Label htmlFor="video-alt">Descrizione del video</Label>
            <Input
              id="video-alt"
              value={(video.alt as string) ?? ''}
              placeholder="Cosa mostra il video, in una frase (per chi usa un lettore di schermo)"
              onChange={(e) => setVideo({ alt: e.target.value })}
            />
          </div>
        </div>
      )}

      {tab === 'sections' && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">Schede di testo accanto al video, ad esempio «Punti chiave» o «Risorse».</p>
          {sections.map((s, i) => (
            <ItemCard
              key={s.id}
              title={`Scheda ${i + 1}`}
              index={i}
              total={sections.length}
              onUp={() => setSections(move(sections, i, i - 1))}
              onDown={() => setSections(move(sections, i, i + 1))}
              onRemove={() => setSections(sections.filter((_, j) => j !== i))}
            >
              <div className="space-y-2">
                <Input value={s.title} placeholder="Titolo della scheda" onChange={(e) => setSections(sections.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
                <RichTextField value={s.content?.html ?? ''} ariaLabel={`Contenuto scheda ${i + 1}`} onChange={(html) => setSections(sections.map((x, j) => (j === i ? { ...x, content: rt(html) } : x)))} />
              </div>
            </ItemCard>
          ))}
          <AddButton label="Aggiungi scheda" onClick={() => setSections([...sections, { id: uid(), title: '', content: rt() }])} />
        </div>
      )}

      {tab === 'transcript' && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {status === 'processing'
              ? 'Trascrizione automatica in corso: le righe compaiono appena pronte.'
              : status === 'failed'
                ? `Trascrizione automatica non riuscita${payload.transcriptError ? `: ${String(payload.transcriptError)}` : ''}. Puoi riavviarla dal menu ⋮ della riga del blocco o scrivere le righe qui.`
                : 'Le righe della trascrizione scorrono evidenziate sotto il video. Correggi il testo o l\u2019istante di inizio di ogni riga.'}
          </p>
          {transcript.length > 0 && (
            <ul className="space-y-2">
              {transcript.map((c, i) => (
                <li key={c.id} className="flex items-start gap-2">
                  <ClockInput label={`Inizio riga ${i + 1}`} value={c.start} onChange={(sec) => setTranscript(transcript.map((x, j) => (j === i ? { ...x, start: sec } : x)))} />
                  <textarea
                    aria-label={`Testo riga ${i + 1}`}
                    value={c.text}
                    rows={Math.min(4, Math.max(1, Math.ceil(c.text.length / 70)))}
                    onChange={(e) => setTranscript(transcript.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
                    className="min-w-0 flex-1 resize-y rounded-md border bg-background px-2 py-1.5 text-sm"
                  />
                  <Button size="icon" variant="ghost" aria-label={`Elimina riga ${i + 1}`} onClick={() => setTranscript(transcript.filter((_, j) => j !== i))}>
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <AddButton
            label="Aggiungi riga"
            onClick={() => {
              const last = transcript[transcript.length - 1];
              setTranscript([...transcript, { id: uid(), start: last ? (last.end ?? last.start + 5) : 0, text: '' }]);
            }}
          />
        </div>
      )}

      {tab === 'checkpoints' && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">Domande che fermano il video in un istante preciso, per far riflettere chi guarda.</p>
          {[...checkpoints]
            .map((c, i) => ({ c, i }))
            .sort((a, b) => a.c.atSeconds - b.c.atSeconds)
            .map(({ c, i }) => (
              <div key={c.id} className="flex items-start gap-2 rounded-lg border bg-muted/20 p-2">
                <ClockInput label={`Istante domanda ${i + 1}`} value={c.atSeconds} onChange={(sec) => setCheckpoints(checkpoints.map((x, j) => (j === i ? { ...x, atSeconds: sec } : x)))} />
                <Input
                  aria-label={`Domanda ${i + 1}`}
                  value={c.question}
                  placeholder="La domanda da porre in quel momento"
                  onChange={(e) => setCheckpoints(checkpoints.map((x, j) => (j === i ? { ...x, question: e.target.value } : x)))}
                />
                <Button size="icon" variant="ghost" aria-label={`Elimina domanda ${i + 1}`} onClick={() => setCheckpoints(checkpoints.filter((_, j) => j !== i))}>
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </div>
            ))}
          <AddButton
            label="Aggiungi domanda"
            onClick={() => {
              const last = checkpoints.reduce((m, c) => Math.max(m, c.atSeconds), 0);
              setCheckpoints([...checkpoints, { id: uid(), atSeconds: checkpoints.length ? last + 30 : 30, question: '' }]);
            }}
          />
        </div>
      )}
    </div>
  );
}
