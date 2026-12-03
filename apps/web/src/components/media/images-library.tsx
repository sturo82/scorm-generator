'use client';

import * as React from 'react';
import { Download, ImageIcon, Info, Loader2, Pencil, Search, Sparkles, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { RowMenu } from '@/components/ui/row-menu';
import { useToast } from '@/components/ui/toast';
import { useConfirm } from '@/components/ui/use-confirm';
import { useDeleteImageAsset, useImages, useUpdateImageAsset, useUploadImageAsset } from '@/lib/api/hooks';
import type { ImageAssetView } from '@/lib/api/types';
import { cn } from '@/lib/cn';
import { fmtBytes, fmtDate, fmtFormat, InfoRows, UsageList, usageSummary } from '@/components/media/media-info';

type Filter = 'all' | 'upload' | 'ai' | 'stock' | 'unused';
const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: 'Tutte' },
  { id: 'upload', label: 'Caricate' },
  { id: 'ai', label: 'Generate con l’AI' },
  { id: 'stock', label: 'Foto stock' },
  { id: 'unused', label: 'Non usate' },
];
export const IMAGE_SOURCE_LABEL: Record<ImageAssetView['source'], string> = { upload: 'Caricata', ai: 'Generata con l’AI', stock: 'Foto stock' };

const cleanErr = (msg: string) => msg.replace(/^API \d+:\s*/, '').replace(/^\{.*"message":"([^"]+)".*\}$/, '$1').slice(0, 240);

/** Informazioni tecniche in una riga: «1280×720 · PNG · 245 KB». */
export function imageFacts(i: ImageAssetView): string {
  return [i.width && i.height ? `${i.width}×${i.height}` : null, fmtFormat(i.mimeType), fmtBytes(i.sizeBytes)].filter(Boolean).join(' · ');
}

/**
 * Libreria immagini (scheda «Immagini» della pagina Media): tutte le immagini del team, caricate
 * qui o nate nei corsi (caricate, generate con l'AI, stock), con dimensioni, formato e dove sono
 * usate. Si caricano nuove immagini, si rinominano, si scaricano e si eliminano quelle non usate.
 */
export function ImagesLibrary() {
  const toast = useToast();
  const confirm = useConfirm();
  const images = useImages();
  const upload = useUploadImageAsset();
  const del = useDeleteImageAsset();
  const fileInput = React.useRef<HTMLInputElement>(null);
  const [filter, setFilter] = React.useState<Filter>('all');
  const [query, setQuery] = React.useState('');
  const [infoId, setInfoId] = React.useState<string | null>(null);
  const [editId, setEditId] = React.useState<string | null>(null);
  const [uploading, setUploading] = React.useState<{ done: number; total: number } | null>(null);

  const list = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return (images.data ?? []).filter((i) => {
      if (filter === 'unused' && i.usages.length > 0) return false;
      if (filter !== 'all' && filter !== 'unused' && i.source !== filter) return false;
      if (!q) return true;
      return [i.title, i.alt, i.prompt ?? '', i.originCourseTitle ?? '', ...i.usages.map((u) => u.courseTitle)].some((t) => t.toLowerCase().includes(q));
    });
  }, [images.data, filter, query]);
  const counts = React.useMemo(() => {
    const all = images.data ?? [];
    return {
      all: all.length,
      upload: all.filter((i) => i.source === 'upload').length,
      ai: all.filter((i) => i.source === 'ai').length,
      stock: all.filter((i) => i.source === 'stock').length,
      unused: all.filter((i) => i.usages.length === 0).length,
    } as Record<Filter, number>;
  }, [images.data]);

  async function handleFiles(files: FileList | null) {
    const arr = Array.from(files ?? []);
    if (arr.length === 0) return;
    setUploading({ done: 0, total: arr.length });
    let ok = 0;
    for (const f of arr) {
      try {
        await upload.mutateAsync(f);
        ok++;
      } catch (e) {
        toast.show(`${f.name}: ${e instanceof Error ? cleanErr(e.message) : 'caricamento non riuscito'}`, 'error');
      }
      setUploading((u) => (u ? { ...u, done: u.done + 1 } : u));
    }
    setUploading(null);
    if (ok > 0) toast.show(ok === 1 ? 'Immagine caricata' : `${ok} immagini caricate`, 'success');
  }

  async function handleDelete(i: ImageAssetView) {
    if (i.usages.length > 0) {
      toast.show('L’immagine è usata nei corsi: toglila prima (vedi «Dettagli»)', 'error');
      return;
    }
    if (!(await confirm({ title: `Eliminare «${i.title}»?`, message: 'L’immagine viene cancellata dalla libreria. L’operazione non è reversibile.' }))) return;
    try {
      await del.mutateAsync(i.id);
      toast.show('Immagine eliminata', 'success');
      if (infoId === i.id) setInfoId(null);
    } catch (e) {
      toast.show(e instanceof Error ? cleanErr(e.message) : 'Eliminazione non riuscita', 'error');
    }
  }

  const info = images.data?.find((i) => i.id === infoId) ?? null;
  const editing = images.data?.find((i) => i.id === editId) ?? null;

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-lg border bg-card p-1" role="tablist" aria-label="Filtra le immagini">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              role="tab"
              aria-selected={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={cn(
                'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                filter === f.id ? 'bg-primary text-primary-foreground shadow-card' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {f.label} <span className="tabular-nums opacity-70">{counts[f.id]}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cerca per nome o corso" aria-label="Cerca immagini" className="h-9 w-56 pl-8" />
          </div>
          <Button onClick={() => fileInput.current?.click()} disabled={Boolean(uploading)}>
            {uploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
            {uploading ? `Carico ${uploading.done + 1} di ${uploading.total}…` : 'Carica immagini'}
          </Button>
          <input
            ref={fileInput}
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
            onChange={(e) => {
              void handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {images.isLoading && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="p-0">
                <Skeleton className="aspect-[4/3] w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      {images.isError && <p className="text-sm text-destructive">Non riesco a caricare la libreria immagini. Riprova tra poco.</p>}

      {images.data && list.length === 0 && (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <div className="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
              <ImageIcon className="size-7" aria-hidden />
            </div>
            <div>
              <p className="font-semibold">{images.data.length === 0 ? 'Ancora nessuna immagine' : 'Nessuna immagine in questa vista'}</p>
              <p className="text-sm text-muted-foreground">
                Qui trovi le immagini che carichi e quelle create nei corsi (caricate, generate con l’AI o prese dalle foto stock).
              </p>
            </div>
            <Button onClick={() => fileInput.current?.click()}>
              <Upload className="size-4" /> Carica immagini
            </Button>
          </CardContent>
        </Card>
      )}

      {list.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {list.map((i) => (
            <Card key={i.id} className="overflow-hidden transition-all hover:border-primary/40 hover:shadow-elevate">
              <button type="button" onClick={() => setInfoId(i.id)} className="relative block aspect-[4/3] w-full bg-muted" aria-label={`Dettagli di ${i.title}`}>
                {i.url ? (
                  // eslint-disable-next-line @next/next/no-img-element -- URL firmato
                  <img src={i.url} alt={i.alt} loading="lazy" className="size-full object-cover" />
                ) : (
                  <ImageIcon className="mx-auto size-8 text-muted-foreground" aria-hidden />
                )}
                <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 text-xs font-medium text-white">
                  {i.source === 'ai' && <Sparkles className="size-3" aria-hidden />}
                  {IMAGE_SOURCE_LABEL[i.source]}
                </span>
              </button>
              <CardContent className="space-y-1 p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="line-clamp-2 min-w-0 text-sm font-semibold [overflow-wrap:anywhere]" title={i.title}>
                    {i.title}
                  </p>
                  <RowMenu
                    label={`Azioni per «${i.title}»`}
                    items={[
                      { label: 'Dettagli e dove è usata', icon: Info, onSelect: () => setInfoId(i.id) },
                      { label: 'Rinomina e descrivi', icon: Pencil, onSelect: () => setEditId(i.id) },
                      ...(i.downloadUrl ? [{ label: 'Scarica', icon: Download, href: i.downloadUrl }] : []),
                      {
                        label: i.usages.length > 0 ? 'Elimina (usata nei corsi)' : 'Elimina',
                        icon: Trash2,
                        destructive: true,
                        disabled: i.usages.length > 0,
                        onSelect: () => void handleDelete(i),
                      },
                    ]}
                  />
                </div>
                <p className="text-xs tabular-nums text-muted-foreground">{imageFacts(i) || 'Dati del file in arrivo…'}</p>
                <button
                  type="button"
                  onClick={() => setInfoId(i.id)}
                  className={cn('text-xs font-medium hover:underline', i.usages.length > 0 ? 'text-primary' : 'text-muted-foreground')}
                >
                  {usageSummary(i.usages)}
                </button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {info && <ImageInfoDialog image={info} onClose={() => setInfoId(null)} onEdit={() => setEditId(info.id)} onDelete={() => void handleDelete(info)} />}
      {editing && <EditImageDialog image={editing} onClose={() => setEditId(null)} />}
    </>
  );
}

/** Scheda di un'immagine: anteprima grande, dati del file, origine e dove è usata. */
function ImageInfoDialog({ image, onClose, onEdit, onDelete }: { image: ImageAssetView; onClose: () => void; onEdit: () => void; onDelete: () => void }) {
  const a = image.attribution;
  return (
    <Dialog open onClose={onClose} title={image.title} size="xl">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="grid min-h-48 place-items-center overflow-hidden rounded-lg border bg-muted/40">
          {image.url ? (
            // eslint-disable-next-line @next/next/no-img-element -- URL firmato
            <img src={image.url} alt={image.alt} className="max-h-[60vh] w-auto object-contain" />
          ) : (
            <ImageIcon className="size-10 text-muted-foreground" aria-hidden />
          )}
        </div>
        <div className="space-y-5">
          <InfoRows
            rows={[
              ['Origine', IMAGE_SOURCE_LABEL[image.source]],
              ['Dimensioni', image.width && image.height ? `${image.width} × ${image.height} px` : null],
              ['Formato', fmtFormat(image.mimeType)],
              ['Peso', fmtBytes(image.sizeBytes)],
              ['Descrizione', image.alt || <span className="text-muted-foreground">Nessuna: aggiungila con «Rinomina e descrivi»</span>],
              ['Generata da', image.prompt],
              [
                'Autore',
                a ? (
                  <>
                    {a.authorUrl ? (
                      <a href={a.authorUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                        {a.authorName}
                      </a>
                    ) : (
                      a.authorName
                    )}{' '}
                    su {a.provider.charAt(0).toUpperCase() + a.provider.slice(1)}
                  </>
                ) : null,
              ],
              ['Nata nel corso', image.originCourseTitle],
              ['Aggiunta il', fmtDate(image.createdAt)],
            ]}
          />
          <div className="space-y-2">
            <p className="text-sm font-semibold">Dove è usata</p>
            <UsageList usages={image.usages} empty="Non è usata in nessun corso: puoi eliminarla." />
          </div>
          <div className="flex flex-wrap gap-2 border-t pt-4">
            <Button variant="outline" size="sm" onClick={onEdit}>
              <Pencil className="size-4" /> Rinomina e descrivi
            </Button>
            {image.downloadUrl && (
              <Button asChild variant="outline" size="sm">
                <a href={image.downloadUrl}>
                  <Download className="size-4" /> Scarica
                </a>
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              className="text-destructive"
              disabled={image.usages.length > 0}
              title={image.usages.length > 0 ? 'Toglila prima dai corsi in cui è usata' : undefined}
              onClick={onDelete}
            >
              <Trash2 className="size-4" /> Elimina
            </Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

function EditImageDialog({ image, onClose }: { image: ImageAssetView; onClose: () => void }) {
  const toast = useToast();
  const update = useUpdateImageAsset();
  const [title, setTitle] = React.useState(image.title);
  const [alt, setAlt] = React.useState(image.alt);
  async function save() {
    try {
      await update.mutateAsync({ id: image.id, patch: { title: title.trim() || image.title, alt } });
      toast.show('Immagine aggiornata', 'success');
      onClose();
    } catch {
      toast.show('Salvataggio non riuscito', 'error');
    }
  }
  return (
    <Dialog open onClose={onClose} title="Rinomina e descrivi">
      <div className="space-y-3">
        <div className="space-y-1">
          <Label htmlFor="img-title">Nome</Label>
          <Input id="img-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="img-alt">Descrizione</Label>
          <Input id="img-alt" value={alt} onChange={(e) => setAlt(e.target.value)} maxLength={400} placeholder="Cosa mostra, in una frase (per chi non vede l’immagine)" />
          <p className="text-xs text-muted-foreground">Si usa come descrizione quando inserisci l’immagine in un blocco che non ne ha già una.</p>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose}>
            Annulla
          </Button>
          <Button onClick={() => void save()} disabled={update.isPending}>
            {update.isPending ? 'Salvataggio…' : 'Salva'}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
