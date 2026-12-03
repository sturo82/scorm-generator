'use client';
import * as React from 'react';
import { Copy, KeyRound, Loader2, Save, Send } from 'lucide-react';
import { PageHeader } from '@/components/app/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input, Label } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useConfirm } from '@/components/ui/use-confirm';
import { useToast } from '@/components/ui/toast';
import { errText } from '@/components/podcasts/podcast-labels';
import { plainError } from '@/components/social/social-labels';
import { useSocialWebhook, useSocialWebhookActions } from '@/lib/api/hooks';

/** Integrazione per i social: l'indirizzo (Make, Zapier, n8n…) a cui inviare le uscite approvate, firmato con un segreto. */
export default function IntegrationsPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const q = useSocialWebhook();
  const act = useSocialWebhookActions();
  const [url, setUrl] = React.useState('');
  const [active, setActive] = React.useState(true);
  const [secret, setSecret] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (q.data) {
      setUrl(q.data.url ?? '');
      setActive(q.data.active);
    }
  }, [q.data]);

  async function save() {
    try {
      const r = await act.save.mutateAsync({ url: url.trim() || null, active });
      if (r.secret) setSecret(r.secret);
      toast.show('Integrazione salvata', 'success');
    } catch (e) {
      toast.show(plainError(errText(e)), 'error');
    }
  }
  async function rotate() {
    if (!(await confirm({ title: 'Nuovo segreto', message: 'Il segreto attuale smette di valere subito: aggiorna anche Make, Zapier o n8n, altrimenti rifiuteranno gli invii.', confirmLabel: 'Genera nuovo segreto', destructive: false }))) return;
    try {
      setSecret((await act.secret.mutateAsync()).secret);
    } catch (e) {
      toast.show(errText(e), 'error');
    }
  }
  async function test() {
    try {
      const r = await act.test.mutateAsync();
      toast.show(`Prova inviata: ${r.lastStatus ?? 'ok'}`, r.lastStatus?.startsWith('HTTP 2') ? 'success' : 'error');
    } catch (e) {
      toast.show(plainError(errText(e)), 'error');
    }
  }
  const w = q.data;

  return (
    <div>
      <PageHeader title="Integrazioni" description="Dove inviare le uscite social approvate: Make, Zapier, n8n o un tuo indirizzo." />
      {q.isLoading ? (
        <Skeleton className="h-48" />
      ) : (
        <div className="max-w-2xl space-y-4">
          <Card>
            <CardContent className="space-y-4 p-5">
              <div className="space-y-1.5">
                <Label htmlFor="wh-url">Indirizzo che riceve le uscite</Label>
                <Input id="wh-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://hook.eu1.make.com/…" inputMode="url" />
                <p className="text-xs text-muted-foreground">Deve iniziare con https:// ed essere raggiungibile da internet: indirizzi interni o locali sono rifiutati.</p>
              </div>
              <Checkbox checked={active} onChange={setActive} label="Integrazione attiva" />
              <div className="flex flex-wrap gap-2">
                <Button onClick={save} disabled={act.save.isPending}>
                  {act.save.isPending ? <Loader2 className="animate-spin" /> : <Save />} Salva
                </Button>
                <Button variant="outline" onClick={test} disabled={!w?.url || act.test.isPending}>
                  {act.test.isPending ? <Loader2 className="animate-spin" /> : <Send />} Invia una prova
                </Button>
              </div>
              {w?.lastAt && (
                <p className="text-xs text-muted-foreground">
                  Ultimo invio: <Badge variant={w.lastStatus?.startsWith('HTTP 2') ? 'success' : 'destructive'}>{w.lastStatus}</Badge> · {new Date(w.lastAt).toLocaleString('it-IT')}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 p-5">
              <h2 className="flex items-center gap-1.5 font-semibold"><KeyRound className="size-4 text-primary" /> Segreto di firma</h2>
              <p className="text-sm text-muted-foreground">
                Ogni invio è firmato: l&apos;intestazione <code>X-KCoach-Signature</code> contiene <code>sha256=</code> seguito dall&apos;HMAC-SHA256 di «<code>X-KCoach-Timestamp</code>, un punto e il corpo» calcolato con questo segreto. Controllala prima di pubblicare e rifiuta i messaggi con un timestamp vecchio di più di 5 minuti.
              </p>
              {w?.secretHint && !secret && <p className="text-sm">Segreto attuale: <code>whsec_…{w.secretHint}</code></p>}
              {secret && (
                <div className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 dark:border-amber-400/30 dark:bg-amber-400/10">
                  <p className="text-sm font-medium">Copialo ora: non sarà più mostrato.</p>
                  <div className="flex gap-2">
                    <Input readOnly aria-label="Segreto" value={secret} onFocus={(e) => e.currentTarget.select()} />
                    <Button variant="outline" onClick={() => navigator.clipboard.writeText(secret).then(() => toast.show('Segreto copiato', 'success'))}>
                      <Copy /> Copia
                    </Button>
                  </div>
                </div>
              )}
              <Button variant="outline" onClick={rotate} disabled={act.secret.isPending}>
                {act.secret.isPending && <Loader2 className="animate-spin" />} {w?.secretHint ? 'Genera un nuovo segreto' : 'Genera il segreto'}
              </Button>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
