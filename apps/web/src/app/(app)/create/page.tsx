'use client';
import Link from 'next/link';
import { ArrowRight, BookOpen, Mic, UserRound } from 'lucide-react';
import { PageHeader } from '@/components/app/page-header';
import { HelpLink } from '@/components/help/help-link';

const OPTIONS = [
  {
    href: '/courses/new/',
    icon: BookOpen,
    title: 'Corso',
    desc: 'Da un argomento o dai tuoi documenti: struttura, lezioni, immagini e test.',
    note: 'Si esporta in SCORM',
  },
  {
    href: '/videos/new/',
    icon: UserRound,
    title: 'Video con avatar',
    desc: 'Da un PDF di slide o dai tuoi video: un avatar li racconta, con copioni da rivedere.',
    note: 'Nella libreria o in un corso',
  },
  {
    href: '/podcasts/new/',
    icon: Mic,
    title: 'Podcast',
    desc: 'Una serie con conduttori virtuali, puntate scritte dall’AI e feed per Spotify e Apple.',
    note: 'Con feed RSS',
  },
];

/** Punto di partenza unico per creare qualsiasi cosa: corso, video con avatar o podcast. */
export default function CreatePage() {
  return (
    <>
      <PageHeader title="Crea" description="Cosa vuoi creare? Ogni percorso ha gli stessi passi: scegli, descrivi, carica il materiale e genera." actions={<HelpLink guide="scegliere">Quale scelgo?</HelpLink>} />
      <div className="grid gap-4 md:grid-cols-3">
        {OPTIONS.map((o) => (
          <Link
            key={o.href}
            href={o.href}
            className="group flex flex-col gap-3 rounded-2xl border bg-card p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:hover:translate-y-0"
          >
            <span className="grid size-12 place-items-center rounded-xl bg-accent text-accent-foreground">
              <o.icon className="size-6" aria-hidden />
            </span>
            <span className="text-lg font-semibold">{o.title}</span>
            <span className="flex-1 text-sm text-muted-foreground">{o.desc}</span>
            <span className="flex items-center justify-between text-xs text-muted-foreground">
              {o.note}
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden />
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
