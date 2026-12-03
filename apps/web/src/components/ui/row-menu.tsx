'use client';
import * as React from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { MoreVertical, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface RowMenuItem {
  label: string;
  icon?: LucideIcon;
  onSelect?: () => void;
  /** Collegamento (si apre come link, anche in una nuova scheda con il tasto centrale). */
  href?: string;
  destructive?: boolean;
  disabled?: boolean;
}

/**
 * Menu «⋮» di una riga o di una card: sempre visibile (anche su touch), apribile da tastiera,
 * con le azioni in un elenco. Sostituisce i pulsanti che comparivano solo al passaggio del mouse.
 */
export function RowMenu({ label, items, className }: { label: string; items: RowMenuItem[]; className?: string }) {
  const regular = items.filter((i) => !i.destructive);
  const danger = items.filter((i) => i.destructive);
  const render = (it: RowMenuItem) => {
    const body = (
      <>
        {it.icon && <it.icon className="size-4 shrink-0" aria-hidden />}
        <span className="min-w-0 flex-1 truncate">{it.label}</span>
      </>
    );
    const cls = cn(
      'flex cursor-pointer select-none items-center gap-2 rounded-md px-2.5 py-2 text-sm outline-none transition-colors data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-accent',
      it.destructive ? 'text-destructive data-[highlighted]:bg-destructive/10' : 'text-foreground',
    );
    return it.href ? (
      <DropdownMenu.Item key={it.label} asChild disabled={it.disabled}>
        <a href={it.href} className={cls}>
          {body}
        </a>
      </DropdownMenu.Item>
    ) : (
      <DropdownMenu.Item key={it.label} className={cls} disabled={it.disabled} onSelect={() => it.onSelect?.()}>
        {body}
      </DropdownMenu.Item>
    );
  };
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={label}
          title={label}
          className={cn(
            'grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-accent data-[state=open]:text-foreground',
            className,
          )}
        >
          <MoreVertical className="size-4" aria-hidden />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          className="z-50 min-w-48 max-w-xs rounded-lg border bg-card p-1 text-card-foreground shadow-float"
        >
          {regular.map(render)}
          {regular.length > 0 && danger.length > 0 && <DropdownMenu.Separator className="my-1 h-px bg-border" />}
          {danger.map(render)}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
