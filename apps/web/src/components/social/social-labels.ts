import type { SocialPostView } from '@scorm/contracts';

export type BadgeVariant = 'default' | 'secondary' | 'success' | 'warning' | 'destructive' | 'outline';

export const POST_STATUS: Record<SocialPostView['status'], { label: string; variant: BadgeVariant }> = {
  draft: { label: 'Bozza', variant: 'secondary' },
  approved: { label: 'Approvata', variant: 'success' },
  archived: { label: 'Archiviata', variant: 'outline' },
};

export const WORK_LABEL: Record<SocialPostView['work'], string> = {
  idle: '',
  writing: 'Scrittura in corso…',
  voicing: 'Registro la voce…',
  rendering: 'Preparo i video…',
  packaging: 'Preparo le copertine…',
};

/** Stato complessivo dei video di un'uscita, in una riga. */
export function videosSummary(p: SocialPostView): { label: string; variant: BadgeVariant } {
  const v = Object.values(p.videos);
  if (v.length === 0 || v.every((x) => x.status === 'none')) return { label: 'Video da fare', variant: 'secondary' };
  if (v.some((x) => x.status === 'rendering')) return { label: 'Video in corso…', variant: 'warning' };
  if (v.some((x) => x.status === 'failed')) return { label: 'Video con errori', variant: 'destructive' };
  if (v.some((x) => x.stale)) return { label: 'Video da rifare', variant: 'warning' };
  return { label: 'Video pronti', variant: 'success' };
}

/** Messaggio dell'API con gli a capo ("\n- ...") resi leggibili. */
export function plainError(text: string): string {
  return text.replace(/\\n/g, '\n');
}
