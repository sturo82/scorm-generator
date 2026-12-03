'use client';
import * as React from 'react';
import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

/**
 * Errore imprevisto in una pagina: il menu e l'intestazione restano al loro posto e si può
 * riprovare o tornare alla Dashboard, senza perdere la sessione.
 */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  React.useEffect(() => {
    // Resta nella console del browser: utile se serve segnalarlo.
    console.error(error);
  }, [error]);
  return (
    <Card className="mx-auto mt-10 max-w-lg border-dashed">
      <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
        <span className="grid size-12 place-items-center rounded-full bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200">
          <AlertTriangle className="size-6" aria-hidden />
        </span>
        <div className="space-y-1">
          <h1 className="text-lg font-semibold">Qualcosa non ha funzionato</h1>
          <p className="text-sm text-muted-foreground">La pagina ha avuto un problema. Il tuo lavoro salvato non è stato toccato.</p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Button onClick={reset}>Riprova</Button>
          <Button asChild variant="outline">
            <Link href="/dashboard/">Vai alla Dashboard</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
