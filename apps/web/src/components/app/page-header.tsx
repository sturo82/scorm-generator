import * as React from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';

export interface Crumb {
  label: string;
  href?: string;
}

/** Intestazione di pagina: percorso (breadcrumb) opzionale, titolo, descrizione e azioni a destra. */
export function PageHeader({
  title,
  description,
  actions,
  breadcrumb,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  /** Percorso fino alla pagina corrente, per le pagine di dettaglio. */
  breadcrumb?: Crumb[];
}) {
  return (
    <div className="mb-6 space-y-2">
      {breadcrumb && breadcrumb.length > 0 && (
        <nav aria-label="Percorso" className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
          {breadcrumb.map((c, i) => (
            <React.Fragment key={`${c.label}-${i}`}>
              {i > 0 && <ChevronRight className="size-3.5 shrink-0" aria-hidden />}
              {c.href ? (
                <Link href={c.href} className="rounded hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {c.label}
                </Link>
              ) : (
                <span aria-current="page" className="max-w-[16rem] truncate text-foreground">{c.label}</span>
              )}
            </React.Fragment>
          ))}
        </nav>
      )}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h1 className="text-balance break-words text-xl font-bold leading-tight tracking-tight text-foreground sm:text-2xl md:text-3xl [overflow-wrap:anywhere]">
            {title}
          </h1>
          {description && <p className="text-muted-foreground [overflow-wrap:anywhere]">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}
