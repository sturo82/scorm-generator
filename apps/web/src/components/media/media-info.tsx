'use client';
import * as React from 'react';
import Link from 'next/link';
import { BookOpen } from 'lucide-react';
import type { MediaUsage } from '@/lib/api/types';

/** Byte in forma leggibile (KB/MB). */
export function fmtBytes(n: number | null | undefined): string | null {
  if (!n || n <= 0) return null;
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / (1024 * 1024)).toLocaleString('it-IT', { maximumFractionDigits: 1 })} MB`;
}

/** Formato del file dal MIME (es. «PNG», «MP4»). */
export function fmtFormat(mime: string | null | undefined): string | null {
  if (!mime) return null;
  const sub = mime.split('/')[1] ?? '';
  return (sub === 'jpeg' ? 'jpg' : sub).toUpperCase() || null;
}

/** Durata in «m:ss». */
export function fmtDuration(sec: number | null | undefined): string | null {
  if (!sec || sec <= 0) return null;
  return `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;
}

export function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Riassunto dell'uso: «Non usata» / «Usata in 3 punti, 2 corsi». */
export function usageSummary(usages: MediaUsage[], feminine = true): string {
  if (usages.length === 0) return feminine ? 'Non usata' : 'Non usato';
  const courses = new Set(usages.map((u) => u.courseId)).size;
  return `${feminine ? 'Usata' : 'Usato'} in ${usages.length} ${usages.length === 1 ? 'punto' : 'punti'}${courses > 1 ? `, ${courses} corsi` : ''}`;
}

/** Elenco dei luoghi d'uso, con il link al corso. */
export function UsageList({ usages, empty }: { usages: MediaUsage[]; empty: string }) {
  if (usages.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="divide-y rounded-lg border">
      {usages.map((u, i) => (
        <li key={`${u.courseId}-${u.place}-${i}`} className="flex items-center gap-2 px-3 py-2 text-sm">
          <BookOpen className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0 flex-1">
            <Link href={`/courses/${u.courseId}`} className="font-medium hover:underline">
              {u.courseTitle}
            </Link>
            <span className="text-muted-foreground"> · {u.place}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Tabella «etichetta: valore» delle informazioni di un media (le righe vuote si saltano). */
export function InfoRows({ rows }: { rows: Array<[string, React.ReactNode | null | undefined]> }) {
  return (
    <dl className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
      {rows
        .filter(([, v]) => v !== null && v !== undefined && v !== '')
        .map(([k, v]) => (
          <React.Fragment key={k}>
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="min-w-0 [overflow-wrap:anywhere]">{v}</dd>
          </React.Fragment>
        ))}
    </dl>
  );
}
