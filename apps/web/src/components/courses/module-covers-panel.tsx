'use client';
import * as React from 'react';
import { ImageIcon, Images, Loader2, Sparkles } from 'lucide-react';
import { apiErrorText } from '@/lib/api/error-message';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { CreditCost } from '@/components/ui/credit-cost';
import { useToast } from '@/components/ui/toast';
import { StockPhotoPicker } from '@/components/courses/stock-photo-picker';
import { useAttachImageAsset, useAttachStockModuleCover, useGenerateModuleCover, useModules, useUploadModuleCover } from '@/lib/api/hooks';

const errText = (e: unknown, fallback: string) =>
  e instanceof Error && /\b(413|troppo grand|too large)\b/i.test(e.message)
    ? 'Immagine troppo grande (max 8MB)'
    : e instanceof Error && /501|non configurata/i.test(e.message)
      ? 'Foto stock non configurate sul server'
      : apiErrorText(e, fallback);
/**
 * Copertine dei moduli: per ogni modulo l'immagine che apre la sua panoramica nel corso. Si
 * genera con l'AI oppure si sceglie dalla libreria, dalle foto stock o dal PC.
 */
export function ModuleCoversPanel({ courseId }: { courseId: string }) {
  const toast = useToast();
  const modules = useModules(courseId);
  const generate = useGenerateModuleCover(courseId);
  const attachStock = useAttachStockModuleCover(courseId);
  const upload = useUploadModuleCover(courseId);
  const attachLibrary = useAttachImageAsset(courseId);
  const [picking, setPicking] = React.useState<{ id: string; title: string } | null>(null);
  const [generating, setGenerating] = React.useState<string | null>(null);

  if (modules.isLoading) return <Skeleton className="h-40 w-full" />;
  const list = modules.data ?? [];
  if (list.length === 0) return <p className="text-sm text-muted-foreground">Il corso non ha ancora moduli: creali nella scheda Contenuti → Struttura.</p>;
  const missing = list.filter((m) => !m.coverImageUrl);

  async function gen(id: string) {
    setGenerating(id);
    try {
      await generate.mutateAsync(id);
      toast.show('Copertina del modulo generata', 'success');
    } catch (e) {
      toast.show(errText(e, 'Generazione non riuscita'), 'error');
    } finally {
      setGenerating(null);
    }
  }
  async function genMissing() {
    for (const m of missing) await gen(m.id);
  }
  const done = () => setPicking(null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {missing.length === 0 ? 'Tutti i moduli hanno la copertina.' : `${missing.length} ${missing.length === 1 ? 'modulo senza copertina' : 'moduli senza copertina'} su ${list.length}.`}
        </p>
        {missing.length > 1 && (
          <Button size="sm" variant="outline" onClick={() => void genMissing()} disabled={Boolean(generating)}>
            <Sparkles className="size-4" /> Genera quelle mancanti
            <CreditCost items={[{ feature: 'image_generation', units: missing.length }]} />
          </Button>
        )}
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((m, i) => (
          <li key={m.id} className="overflow-hidden rounded-xl border bg-card">
            <div className="relative aspect-[16/7] w-full bg-muted">
              {m.coverImageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- URL firmato
                <img src={m.coverImageUrl} alt="" className="size-full object-cover" />
              ) : (
                <div className="grid size-full place-items-center text-muted-foreground">
                  <ImageIcon className="size-7" aria-hidden />
                </div>
              )}
              {generating === m.id && (
                <div className="absolute inset-0 grid place-items-center bg-background/70">
                  <Loader2 className="size-6 animate-spin text-primary" aria-label="Generazione in corso" />
                </div>
              )}
            </div>
            <div className="space-y-2 p-3">
              <p className="line-clamp-1 text-sm font-semibold" title={m.title}>
                {i + 1}. {m.title}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => setPicking({ id: m.id, title: m.title })} disabled={Boolean(generating)}>
                  <Images className="size-4" /> Scegli
                </Button>
                <Button size="sm" variant="ghost" onClick={() => void gen(m.id)} disabled={Boolean(generating)}>
                  <Sparkles className="size-4" /> {m.coverImageUrl ? 'Rigenera' : 'Genera'}
                  <CreditCost items={[{ feature: 'image_generation', units: 1 }]} />
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <StockPhotoPicker
        open={Boolean(picking)}
        courseId={courseId}
        title={picking ? `Copertina del modulo «${picking.title}»` : 'Copertina del modulo'}
        saving={attachStock.isPending || upload.isPending || attachLibrary.isPending}
        initialQuery={picking?.title}
        onClose={done}
        onLibrary={async (img) => {
          if (!picking) return;
          try {
            await attachLibrary.mutateAsync({ id: img.id, target: { target: 'module-cover', courseId, moduleId: picking.id } });
            toast.show('Copertina presa dalla libreria', 'success');
            done();
          } catch (e) {
            toast.show(errText(e, 'Impostazione non riuscita'), 'error');
          }
        }}
        onSelect={async (photo) => {
          if (!picking) return;
          try {
            await attachStock.mutateAsync({ moduleId: picking.id, input: { photoId: photo.id, provider: photo.provider } });
            toast.show('Copertina impostata', 'success');
            done();
          } catch (e) {
            toast.show(errText(e, 'Impostazione non riuscita'), 'error');
          }
        }}
        onUpload={async (file) => {
          if (!picking) return;
          try {
            await upload.mutateAsync({ moduleId: picking.id, file });
            toast.show('Copertina caricata', 'success');
            done();
          } catch (e) {
            toast.show(errText(e, 'Caricamento non riuscito'), 'error');
          }
        }}
      />
    </div>
  );
}
