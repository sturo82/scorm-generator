import Link from 'next/link';
import { LifeBuoy } from 'lucide-react';

/** Rimando discreto alla guida giusta dalla pagina in cui l'utente si trova. */
export function HelpLink({ guide, children = 'Come funziona?' }: { guide: string; children?: React.ReactNode }) {
  return (
    <Link
      href={`/help/#${guide}`}
      className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <LifeBuoy className="size-4" aria-hidden /> {children}
    </Link>
  );
}
