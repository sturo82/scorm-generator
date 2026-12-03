'use client';

import * as React from 'react';
import { Bold, Italic, Underline, List, Link2, Heading } from 'lucide-react';

/**
 * Campo rich-text minimale e senza dipendenze: area contenteditable con una
 * toolbar essenziale (grassetto, corsivo, sottolineato, elenco, link, titolo).
 * Emette HTML (string). La sanificazione avviene lato server all'export, come
 * per il resto dei contenuti. Pensato per l'editor dei block.
 */
export function RichTextField({
  value,
  onChange,
  placeholder,
  minHeight = 72,
  ariaLabel,
}: {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: number;
  ariaLabel?: string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);

  // Allinea il contenuto solo quando cambia dall'esterno (non a ogni keystroke:
  // riscrivere innerHTML sposterebbe il cursore).
  React.useEffect(() => {
    const el = ref.current;
    if (el && el.innerHTML !== value) el.innerHTML = value || '';
  }, [value]);

  function emit() {
    if (ref.current) onChange(ref.current.innerHTML);
  }

  function cmd(command: string, arg?: string) {
    ref.current?.focus();
    // execCommand è deprecato ma resta il modo più semplice e senza dipendenze
    // per un rich-text basilare; l'output HTML è sanificato lato server.
    document.execCommand(command, false, arg);
    emit();
  }

  // Il link si chiede in una riga sotto la barra (non con la finestra del browser): la selezione
  // si ricorda prima di spostare il cursore nel campo e si ripristina all'applicazione.
  const [linkOpen, setLinkOpen] = React.useState(false);
  const [linkUrl, setLinkUrl] = React.useState('');
  const savedRange = React.useRef<Range | null>(null);
  function addLink() {
    const sel = window.getSelection();
    savedRange.current = sel && sel.rangeCount > 0 && ref.current?.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null;
    setLinkUrl('');
    setLinkOpen(true);
  }
  function applyLink() {
    const raw = linkUrl.trim();
    if (!raw) return;
    const url = /^(https?:|mailto:)/i.test(raw) ? raw : `https://${raw}`;
    ref.current?.focus();
    const sel = window.getSelection();
    if (sel && savedRange.current) {
      sel.removeAllRanges();
      sel.addRange(savedRange.current);
    }
    cmd('createLink', url);
    setLinkOpen(false);
  }

  const btn =
    'grid size-7 place-items-center rounded hover:bg-accent/60 text-foreground/80';

  return (
    <div className="rounded-md border bg-background">
      <div className="flex items-center gap-0.5 border-b px-1 py-1" role="toolbar" aria-label="Formattazione">
        <button type="button" className={btn} title="Grassetto" aria-label="Grassetto" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd('bold')}>
          <Bold className="size-3.5" />
        </button>
        <button type="button" className={btn} title="Corsivo" aria-label="Corsivo" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd('italic')}>
          <Italic className="size-3.5" />
        </button>
        <button type="button" className={btn} title="Sottolineato" aria-label="Sottolineato" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd('underline')}>
          <Underline className="size-3.5" />
        </button>
        <span className="mx-0.5 h-4 w-px bg-border" aria-hidden />
        <button type="button" className={btn} title="Elenco puntato" aria-label="Elenco puntato" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd('insertUnorderedList')}>
          <List className="size-3.5" />
        </button>
        <button type="button" className={btn} title="Titolo" aria-label="Titolo" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd('formatBlock', 'H3')}>
          <Heading className="size-3.5" />
        </button>
        <button type="button" className={btn} title="Link" aria-label="Inserisci link" onMouseDown={(e) => e.preventDefault()} onClick={addLink}>
          <Link2 className="size-3.5" />
        </button>
      </div>
      {linkOpen && (
        <div className="flex flex-wrap items-center gap-2 border-b bg-muted/30 px-2 py-1.5">
          <label htmlFor="rt-link" className="text-xs font-medium">
            Indirizzo del link
          </label>
          <input
            id="rt-link"
            autoFocus
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                applyLink();
              }
              if (e.key === 'Escape') setLinkOpen(false);
            }}
            placeholder="https://esempio.it"
            className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm"
          />
          <button type="button" onClick={applyLink} disabled={!linkUrl.trim()} className="h-8 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground disabled:opacity-50">
            Applica
          </button>
          <button type="button" onClick={() => setLinkOpen(false)} className="h-8 rounded-md px-3 text-xs text-muted-foreground hover:bg-accent">
            Annulla
          </button>
        </div>
      )}
      <div
        ref={ref}
        role="textbox"
        aria-multiline="true"
        aria-label={ariaLabel}
        contentEditable
        suppressContentEditableWarning
        onInput={emit}
        onBlur={emit}
        data-placeholder={placeholder}
        className="rich-field px-3 py-2 text-sm outline-none [&_h3]:mb-1 [&_h3]:mt-2 [&_h3]:text-base [&_h3]:font-semibold [&_ul]:my-1 [&_ul]:list-disc [&_ul]:pl-5"
        style={{ minHeight }}
      />
    </div>
  );
}
