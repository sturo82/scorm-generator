'use client';
import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus, Share2 } from 'lucide-react';
import { SOCIAL_CHANNELS } from '@scorm/contracts';
import { PageHeader } from '@/components/app/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { SeriesDialog } from '@/components/social/series-dialog';
import { useCreateSocialSeries, useSocialSeriesList } from '@/lib/api/hooks';

export default function SocialPage() {
  const router = useRouter();
  const list = useSocialSeriesList();
  const create = useCreateSocialSeries();
  const [open, setOpen] = React.useState(false);
  const items = list.data ?? [];
  return (
    <div>
      <PageHeader
        title="Social"
        description="Un copione, un video per ogni formato e i testi nativi di ogni piattaforma. Approvi tu, sempre."
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus /> Nuovo filone
          </Button>
        }
      />
      {list.isLoading ? (
        <Skeleton className="h-40" />
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
            <Share2 className="size-8 text-muted-foreground" aria-hidden />
            <p className="font-medium">Ancora nessun filone</p>
            <p className="max-w-md text-sm text-muted-foreground">Un filone è un tema ricorrente (es. «Formazione che funziona») con il suo pubblico, il suo tono e i canali su cui esce. Da lì nascono le singole uscite.</p>
            <Button onClick={() => setOpen(true)}>
              <Plus /> Crea il primo filone
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((s) => (
            <Link key={s.id} href={`/social/filone?id=${s.id}`} className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Card className="h-full transition-shadow hover:shadow-elevate">
                <CardContent className="space-y-3 p-5">
                  <h2 className="font-semibold">{s.title}</h2>
                  {s.objective && <p className="line-clamp-2 text-sm text-muted-foreground">{s.objective}</p>}
                  <div className="flex flex-wrap gap-1.5">
                    {s.channels.map((c) => (
                      <Badge key={c} variant="secondary">{SOCIAL_CHANNELS[c].label}</Badge>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {s.postCount} {s.postCount === 1 ? 'uscita' : 'uscite'} · {s.approvedCount} approvate
                  </p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
      <SeriesDialog open={open} onClose={() => setOpen(false)} onSave={async (input) => router.push(`/social/filone?id=${(await create.mutateAsync(input)).id}`)} />
    </div>
  );
}
