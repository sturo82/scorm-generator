import * as React from 'react';

/** Intestazione di pagina riusabile: titolo con accento brand, descrizione e
 *  azioni a destra. La barretta a gradiente e il titolo rinforzano la palette. */
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        {/* Barretta d'accento: gradiente brand visibile in testa a ogni pagina. */}
        <span
          aria-hidden
          className="mt-1 min-h-8 w-1.5 shrink-0 self-stretch rounded-full bg-gradient-to-b from-primary to-primary/30"
        />
        <div className="min-w-0 space-y-1">
          <h1 className="text-balance break-words text-xl font-bold leading-tight tracking-tight text-primary sm:text-2xl md:text-3xl [overflow-wrap:anywhere]">
            {title}
          </h1>
          {description && (
            <p className="text-muted-foreground [overflow-wrap:anywhere]">{description}</p>
          )}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
