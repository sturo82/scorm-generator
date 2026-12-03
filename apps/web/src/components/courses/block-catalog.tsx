'use client';
import * as React from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import {
  ArrowDownUp,
  Clapperboard,
  Columns2,
  Footprints,
  GitBranch,
  History,
  Layers,
  ListTree,
  MousePointerClick,
  Plus,
  ScanSearch,
  Shapes,
  Type,
  type LucideIcon,
} from 'lucide-react';
import { Block, type Block as BlockType } from '@scorm/contracts';
import { Button } from '@/components/ui/button';

/** Gruppo del menu «Aggiungi contenuto». */
type BlockGroup = 'Testo' | 'Interazioni' | 'Esercizi' | 'Video e scenari';

interface BlockKind {
  label: string;
  icon: LucideIcon;
  /** Una riga: a cosa serve, mostrata nel menu. */
  hint: string;
  group?: BlockGroup;
  /** Payload iniziale valido (assente: il tipo non si crea da zero, es. serve un'immagine). */
  make?: () => Record<string, unknown>;
}

const uid = (): string => crypto.randomUUID();
const rt = (html = ''): { format: 'html'; html: string } => ({ format: 'html', html });

/** Catalogo dei tipi di blocco: nome, icona e contenuto iniziale per crearli dall'editor. */
export const BLOCK_KINDS: Record<string, BlockKind> = {
  rich_text: { label: 'Testo', icon: Type, group: 'Testo', hint: 'Paragrafi, elenchi e titoli', make: () => ({ content: rt('<p></p>'), media: [] }) },
  image_hotspot: { label: 'Immagine interattiva', icon: ScanSearch, hint: 'Punti cliccabili su un’immagine' },
  accordion_tabs: {
    label: 'Accordion / Tab',
    icon: ListTree,
    group: 'Interazioni',
    hint: 'Contenuti da aprire uno alla volta',
    make: () => ({ variant: 'accordion', panels: [{ id: uid(), title: '', content: rt() }] }),
  },
  flashcard: { label: 'Flashcard', icon: Layers, group: 'Interazioni', hint: 'Carte da girare: domanda e risposta', make: () => ({ cards: [{ id: uid(), front: rt(), back: rt() }] }) },
  timeline: { label: 'Timeline', icon: History, group: 'Interazioni', hint: 'Tappe in ordine di tempo', make: () => ({ events: [{ id: uid(), date: '', title: '', content: rt() }] }) },
  carousel_steps: { label: 'Passi', icon: Footprints, group: 'Interazioni', hint: 'Una procedura passo per passo', make: () => ({ steps: [{ id: uid(), title: '', content: rt() }] }) },
  click_reveal: { label: 'Click & reveal', icon: MousePointerClick, group: 'Interazioni', hint: 'Si clicca per scoprire', make: () => ({ items: [{ id: uid(), trigger: '', content: rt() }] }) },
  dragdrop_match: {
    label: 'Abbinamento',
    icon: Columns2,
    group: 'Esercizi',
    hint: 'Collega ogni voce alla sua coppia',
    make: () => ({ prompt: '', points: 1, pairs: [{ id: uid(), left: '', right: '' }, { id: uid(), left: '', right: '' }] }),
  },
  dragdrop_order: {
    label: 'Ordinamento',
    icon: ArrowDownUp,
    group: 'Esercizi',
    hint: 'Metti gli elementi nella sequenza giusta',
    make: () => ({ prompt: '', points: 1, items: [{ id: uid(), label: '', correctPosition: 1 }, { id: uid(), label: '', correctPosition: 2 }] }),
  },
  sorting_categories: {
    label: 'Classificazione',
    icon: Shapes,
    group: 'Esercizi',
    hint: 'Assegna ogni elemento alla sua categoria',
    make: () => {
      const a = uid();
      const b = uid();
      return { prompt: '', points: 1, categories: [{ id: a, label: '' }, { id: b, label: '' }], items: [{ id: uid(), label: '', categoryId: a }, { id: uid(), label: '', categoryId: b }] };
    },
  },
  video_checkpoint: {
    label: 'Video',
    icon: Clapperboard,
    group: 'Video e scenari',
    hint: 'File caricato, dalla libreria, YouTube o Vimeo',
    make: () => ({ video: { kind: 'video', alt: '', source: 'upload' }, checkpoints: [], transcript: [], transcriptStatus: 'none', sections: [] }),
  },
  branching_scenario: {
    label: 'Scenario',
    icon: GitBranch,
    group: 'Video e scenari',
    hint: 'Una situazione con scelte e conseguenze',
    make: () => {
      const start = uid();
      return { startNodeId: start, scored: true, nodes: [{ id: start, content: rt(), choices: [] }] };
    },
  },
};

export function blockKind(type: string): BlockKind {
  return BLOCK_KINDS[type] ?? { label: type, icon: Type, hint: '' };
}

/** Crea un blocco nuovo e valido del tipo dato. */
export function newBlock(type: string): BlockType | null {
  const kind = BLOCK_KINDS[type];
  if (!kind?.make) return null;
  const parsed = Block.safeParse({ id: uid(), type, payload: kind.make() });
  return parsed.success ? parsed.data : null;
}

/** Copia di un blocco con id nuovi (il blocco e le sue parti), da inserire subito dopo. */
export function duplicateBlock(block: BlockType): BlockType {
  const json = JSON.stringify(block);
  // Rinomina tutti gli id interni in modo coerente (anche i riferimenti: nextNodeId, categoryId…).
  const ids = new Set<string>();
  JSON.parse(json, (key, value) => {
    if (key === 'id' && typeof value === 'string') ids.add(value);
    return value;
  });
  const map = new Map([...ids].map((id) => [id, uid()]));
  const REF_KEYS = new Set(['id', 'nextNodeId', 'startNodeId', 'categoryId']);
  const copy = JSON.parse(json, (key, value) => (REF_KEYS.has(key) && typeof value === 'string' && map.has(value) ? map.get(value) : value)) as BlockType;
  return copy;
}

const GROUPS: BlockGroup[] = ['Testo', 'Interazioni', 'Esercizi', 'Video e scenari'];

/** Pulsante «Aggiungi contenuto» con i tipi di blocco divisi per gruppo. */
export function AddBlockMenu({ onPick, disabled }: { onPick: (type: string) => void; disabled?: boolean }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button type="button" variant="outline" size="sm" className="w-full border-dashed" disabled={disabled}>
          <Plus className="size-4" /> Aggiungi contenuto
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={6}
          className="z-50 max-h-[70vh] w-80 overflow-y-auto rounded-lg border bg-popover p-1.5 text-popover-foreground shadow-float animate-fade-in"
        >
          {GROUPS.map((g, gi) => (
            <React.Fragment key={g}>
              {gi > 0 && <DropdownMenu.Separator className="my-1 h-px bg-border" />}
              <DropdownMenu.Label className="px-2.5 pb-1 pt-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{g}</DropdownMenu.Label>
              {Object.entries(BLOCK_KINDS)
                .filter(([, k]) => k.group === g && k.make)
                .map(([type, k]) => (
                  <DropdownMenu.Item
                    key={type}
                    onSelect={() => onPick(type)}
                    className="flex cursor-pointer select-none items-start gap-2.5 rounded-md px-2.5 py-2 text-sm outline-none data-[highlighted]:bg-accent"
                  >
                    <k.icon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                    <span className="min-w-0">
                      <span className="block font-medium">{k.label}</span>
                      <span className="block text-xs text-muted-foreground">{k.hint}</span>
                    </span>
                  </DropdownMenu.Item>
                ))}
            </React.Fragment>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
