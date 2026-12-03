'use client';

import * as React from 'react';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import { Node, mergeAttributes } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import Underline from '@tiptap/extension-underline';
import Placeholder from '@tiptap/extension-placeholder';
import {
  Bold,
  Heading2,
  Heading3,
  Italic,
  Lightbulb,
  Link2,
  List,
  ListOrdered,
  Quote,
  Redo2,
  RemoveFormatting,
  TriangleAlert,
  BookOpen,
  Underline as UnderlineIcon,
  Undo2,
} from 'lucide-react';
import { cn } from '@/lib/cn';

/** Box evidenziato del player: <div class="callout callout-tip|callout-warning|callout-def">. */
type CalloutKind = 'tip' | 'warning' | 'def';
const Callout = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,
  addAttributes() {
    return {
      kind: {
        default: 'tip' as CalloutKind,
        parseHTML: (el: HTMLElement) => (el.classList.contains('callout-warning') ? 'warning' : el.classList.contains('callout-def') ? 'def' : 'tip'),
        renderHTML: (attrs: { kind?: CalloutKind }) => ({ class: `callout callout-${attrs.kind ?? 'tip'}` }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'div.callout' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes), 0];
  },
});

/** Un box: se il cursore è già in un box dello stesso tipo lo toglie, altrimenti lo crea attorno al blocco. */
function toggleCallout(editor: Editor, kind: CalloutKind) {
  if (editor.isActive('callout', { kind })) {
    editor.chain().focus().lift('callout').run();
  } else if (editor.isActive('callout')) {
    editor.chain().focus().updateAttributes('callout', { kind }).run();
  } else {
    editor.chain().focus().wrapIn('callout', { kind }).run();
  }
}

/**
 * Campo di testo formattato (Tiptap): titoli H2/H3, grassetto, corsivo, sottolineato, elenchi
 * puntati e numerati, citazione, box «Consiglio / Attenzione / Definizione», link, annulla e
 * ripeti, rimuovi formattazione. Il testo incollato da Word o Google Docs perde gli stili
 * inline: resta solo la struttura (Tiptap tiene solo ciò che lo schema conosce). Emette HTML,
 * sanificato comunque lato server all'export.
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
  const onChangeRef = React.useRef(onChange);
  onChangeRef.current = onChange;
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] }, codeBlock: false, horizontalRule: false }),
      Underline,
      Link.configure({ openOnClick: false, autolink: true, HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' } }),
      Placeholder.configure({ placeholder: placeholder ?? 'Scrivi qui…' }),
      Callout,
    ],
    content: value || '',
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        ...(ariaLabel ? { 'aria-label': ariaLabel } : {}),
        class: 'rich-field px-3 py-2 text-sm outline-none',
        style: `min-height:${minHeight}px`,
      },
    },
    onUpdate: ({ editor: ed }) => onChangeRef.current(ed.isEmpty ? '' : ed.getHTML()),
  });

  // Allinea il contenuto solo quando cambia dall'esterno (non a ogni battuta: sposterebbe il cursore).
  React.useEffect(() => {
    if (!editor) return;
    const current = editor.isEmpty ? '' : editor.getHTML();
    if ((value || '') !== current) editor.commands.setContent(value || '', false);
  }, [value, editor]);

  const [linkOpen, setLinkOpen] = React.useState(false);
  const [linkUrl, setLinkUrl] = React.useState('');
  function openLink() {
    setLinkUrl((editor?.getAttributes('link').href as string | undefined) ?? '');
    setLinkOpen(true);
  }
  function applyLink() {
    if (!editor) return;
    const raw = linkUrl.trim();
    if (!raw) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
    } else {
      const url = /^(https?:|mailto:)/i.test(raw) ? raw : `https://${raw}`;
      editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
    }
    setLinkOpen(false);
  }

  const Btn = ({ label, active, disabled, onClick, children }: { label: string; active?: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) => (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled || !editor}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn('grid size-7 place-items-center rounded text-foreground/80 hover:bg-accent/60 disabled:opacity-40', active && 'bg-primary/10 text-primary')}
    >
      {children}
    </button>
  );
  const Sep = () => <span className="mx-0.5 h-4 w-px bg-border" aria-hidden />;
  const e = editor;

  return (
    <div className="rounded-md border bg-background">
      <div className="flex flex-wrap items-center gap-0.5 border-b px-1 py-1" role="toolbar" aria-label="Formattazione">
        <Btn label="Titolo" active={e?.isActive('heading', { level: 2 })} onClick={() => e?.chain().focus().toggleHeading({ level: 2 }).run()}>
          <Heading2 className="size-3.5" />
        </Btn>
        <Btn label="Sottotitolo" active={e?.isActive('heading', { level: 3 })} onClick={() => e?.chain().focus().toggleHeading({ level: 3 }).run()}>
          <Heading3 className="size-3.5" />
        </Btn>
        <Sep />
        <Btn label="Grassetto" active={e?.isActive('bold')} onClick={() => e?.chain().focus().toggleBold().run()}>
          <Bold className="size-3.5" />
        </Btn>
        <Btn label="Corsivo" active={e?.isActive('italic')} onClick={() => e?.chain().focus().toggleItalic().run()}>
          <Italic className="size-3.5" />
        </Btn>
        <Btn label="Sottolineato" active={e?.isActive('underline')} onClick={() => e?.chain().focus().toggleUnderline().run()}>
          <UnderlineIcon className="size-3.5" />
        </Btn>
        <Btn label="Link" active={e?.isActive('link')} onClick={openLink}>
          <Link2 className="size-3.5" />
        </Btn>
        <Sep />
        <Btn label="Elenco puntato" active={e?.isActive('bulletList')} onClick={() => e?.chain().focus().toggleBulletList().run()}>
          <List className="size-3.5" />
        </Btn>
        <Btn label="Elenco numerato" active={e?.isActive('orderedList')} onClick={() => e?.chain().focus().toggleOrderedList().run()}>
          <ListOrdered className="size-3.5" />
        </Btn>
        <Btn label="Citazione" active={e?.isActive('blockquote')} onClick={() => e?.chain().focus().toggleBlockquote().run()}>
          <Quote className="size-3.5" />
        </Btn>
        <Sep />
        <Btn label="Box Consiglio" active={e?.isActive('callout', { kind: 'tip' })} onClick={() => e && toggleCallout(e, 'tip')}>
          <Lightbulb className="size-3.5" />
        </Btn>
        <Btn label="Box Attenzione" active={e?.isActive('callout', { kind: 'warning' })} onClick={() => e && toggleCallout(e, 'warning')}>
          <TriangleAlert className="size-3.5" />
        </Btn>
        <Btn label="Box Definizione" active={e?.isActive('callout', { kind: 'def' })} onClick={() => e && toggleCallout(e, 'def')}>
          <BookOpen className="size-3.5" />
        </Btn>
        <Sep />
        <Btn label="Rimuovi formattazione" onClick={() => e?.chain().focus().unsetAllMarks().clearNodes().run()}>
          <RemoveFormatting className="size-3.5" />
        </Btn>
        <Btn label="Annulla" disabled={!e?.can().undo()} onClick={() => e?.chain().focus().undo().run()}>
          <Undo2 className="size-3.5" />
        </Btn>
        <Btn label="Ripeti" disabled={!e?.can().redo()} onClick={() => e?.chain().focus().redo().run()}>
          <Redo2 className="size-3.5" />
        </Btn>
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
            onChange={(ev) => setLinkUrl(ev.target.value)}
            onKeyDown={(ev) => {
              if (ev.key === 'Enter') {
                ev.preventDefault();
                applyLink();
              }
              if (ev.key === 'Escape') setLinkOpen(false);
            }}
            placeholder="https://esempio.it (vuoto per togliere il link)"
            className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm"
          />
          <button type="button" onClick={applyLink} className="h-8 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground">
            Applica
          </button>
          <button type="button" onClick={() => setLinkOpen(false)} className="h-8 rounded-md px-3 text-xs text-muted-foreground hover:bg-accent">
            Annulla
          </button>
        </div>
      )}
      <EditorContent
        editor={editor}
        className={cn(
          '[&_.ProseMirror]:outline-none [&_h2]:mb-1 [&_h2]:mt-3 [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:mb-1 [&_h3]:mt-2 [&_h3]:text-base [&_h3]:font-semibold',
          '[&_ul]:my-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-1 [&_a]:text-primary [&_a]:underline',
          '[&_blockquote]:my-2 [&_blockquote]:border-l-4 [&_blockquote]:border-primary/50 [&_blockquote]:pl-3 [&_blockquote]:italic',
          '[&_.callout]:my-2 [&_.callout]:rounded-md [&_.callout]:border-l-4 [&_.callout]:px-3 [&_.callout]:py-2',
          '[&_.callout-tip]:border-emerald-500 [&_.callout-tip]:bg-emerald-50 dark:[&_.callout-tip]:bg-emerald-400/10',
          '[&_.callout-warning]:border-amber-500 [&_.callout-warning]:bg-amber-50 dark:[&_.callout-warning]:bg-amber-400/10',
          '[&_.callout-def]:border-sky-500 [&_.callout-def]:bg-sky-50 dark:[&_.callout-def]:bg-sky-400/10',
          '[&_.is-editor-empty:first-child::before]:pointer-events-none [&_.is-editor-empty:first-child::before]:float-left [&_.is-editor-empty:first-child::before]:h-0 [&_.is-editor-empty:first-child::before]:text-muted-foreground [&_.is-editor-empty:first-child::before]:content-[attr(data-placeholder)]',
        )}
      />
    </div>
  );
}
