'use client';
import * as React from 'react';
import { Bookmark, Heart, MessageCircle, Play, Repeat2, Send, Share2, ThumbsUp } from 'lucide-react';
import { SOCIAL_CHANNELS, type SocialChannel, type SocialCopy } from '@scorm/contracts';
import { cn } from '@/lib/cn';

/**
 * Come apparirà il post sulla piattaforma: impaginazione, taglio del testo («…altro»), hashtag e formato del video.
 * Serve a capire cosa si pubblicherà prima di farlo. È un'approssimazione grafica, non la resa esatta dell'app.
 */
export function PlatformMock({
  channel,
  copy,
  mediaUrl,
  author,
}: {
  channel: SocialChannel;
  copy: SocialCopy | undefined;
  /** Copertina o immagine della prima battuta. */
  mediaUrl: string | null;
  /** Nome mostrato come autore del post (l'azienda o il filone). */
  author: string;
}) {
  const rule = SOCIAL_CHANNELS[channel];
  const tags = (copy?.hashtags ?? []).map((h) => (h.startsWith('#') ? h : `#${h}`)).join(' ');
  const text = copy?.text ?? '';
  const initials = author.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'K';
  const [expanded, setExpanded] = React.useState(false);
  const fold = rule.foldAt ?? 9999;
  const shown = expanded || text.length <= fold ? text : `${text.slice(0, fold).trimEnd()}…`;
  const media = (ratio: string, className?: string) => (
    <div className={cn('relative w-full overflow-hidden bg-neutral-800', className)} style={{ aspectRatio: ratio }}>
      {mediaUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- URL firmato dinamico
        <img src={mediaUrl} alt="" className="h-full w-full object-cover" />
      ) : (
        <div className="grid h-full place-items-center px-4 text-center text-xs text-white/70">Il video comparirà qui dopo «Genera i video»</div>
      )}
      <span className="absolute left-1/2 top-1/2 grid size-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white">
        <Play className="size-5 fill-white" />
      </span>
    </div>
  );
  const body = (
    <p className="whitespace-pre-wrap text-[13px] leading-snug">
      {shown || <span className="text-muted-foreground">Il testo del post comparirà qui.</span>}
      {!expanded && text.length > fold && (
        <button type="button" className="ml-1 font-medium text-muted-foreground hover:underline" onClick={() => setExpanded(true)}>
          altro
        </button>
      )}
      {tags && (expanded || text.length <= fold) && <span className="mt-1 block text-[#0a66c2]">{tags}</span>}
    </p>
  );
  const avatar = <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{initials}</span>;

  if (channel === 'linkedin' || channel === 'facebook') {
    return (
      <div className="w-full max-w-[380px] overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm" aria-label={`Anteprima ${rule.label}`}>
        <div className="flex items-center gap-2 p-3">
          {avatar}
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold">{author}</p>
            <p className="text-[11px] text-muted-foreground">Adesso · {channel === 'linkedin' ? 'Pubblico' : 'Tutti'}</p>
          </div>
        </div>
        <div className="px-3 pb-2">{body}</div>
        {media(channel === 'linkedin' ? '4 / 5' : '9 / 16', channel === 'facebook' ? 'max-h-[420px]' : undefined)}
        <div className="flex justify-around border-t px-2 py-2 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1"><ThumbsUp className="size-3.5" /> Mi piace</span>
          <span className="inline-flex items-center gap-1"><MessageCircle className="size-3.5" /> Commenta</span>
          <span className="inline-flex items-center gap-1"><Repeat2 className="size-3.5" /> Diffondi</span>
          <span className="inline-flex items-center gap-1"><Send className="size-3.5" /> Invia</span>
        </div>
        {copy?.firstComment && (
          <div className="border-t bg-muted/40 p-3 text-[12px]">
            <p className="mb-0.5 font-semibold">{author} · primo commento</p>
            <p className="whitespace-pre-wrap text-muted-foreground">{copy.firstComment}</p>
          </div>
        )}
      </div>
    );
  }
  if (channel === 'x') {
    return (
      <div className="w-full max-w-[380px] rounded-xl border bg-card p-3 shadow-sm" aria-label="Anteprima X">
        <div className="flex gap-2">
          {avatar}
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-[13px]"><span className="font-semibold">{author}</span> <span className="text-muted-foreground">· adesso</span></p>
            <p className="whitespace-pre-wrap text-[13px] leading-snug">{[text, tags].filter(Boolean).join(' ') || <span className="text-muted-foreground">Il testo del post comparirà qui.</span>}</p>
            {media('16 / 9', 'rounded-xl')}
            <div className="flex justify-between pr-6 text-muted-foreground">
              <MessageCircle className="size-4" /><Repeat2 className="size-4" /><Heart className="size-4" /><Share2 className="size-4" />
            </div>
          </div>
        </div>
      </div>
    );
  }
  // Verticali a tutto schermo: Instagram Reels, TikTok, YouTube Shorts. Didascalia sovrapposta in basso.
  const caption = channel === 'youtube_shorts' ? copy?.title || text : text;
  return (
    <div className="relative w-full max-w-[260px] overflow-hidden rounded-[28px] border-[6px] border-neutral-900 bg-neutral-900 shadow-lg" style={{ aspectRatio: '9 / 16' }} aria-label={`Anteprima ${rule.label}`}>
      {mediaUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- URL firmato dinamico
        <img src={mediaUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div className="absolute inset-0 grid place-items-center px-6 text-center text-xs text-white/70">Il video comparirà qui dopo «Genera i video»</div>
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/70" />
      <p className="absolute left-3 top-3 text-[11px] font-semibold text-white">{rule.label}</p>
      <div className="absolute bottom-16 right-2 flex flex-col items-center gap-3 text-white">
        <Heart className="size-5" /><MessageCircle className="size-5" />{channel === 'instagram' ? <Send className="size-5" /> : <Share2 className="size-5" />}<Bookmark className="size-5" />
      </div>
      <div className="absolute inset-x-0 bottom-0 space-y-1 p-3 pr-12 text-white">
        <p className="flex items-center gap-1.5 text-[12px] font-semibold">
          <span className="grid size-6 place-items-center rounded-full bg-primary text-[9px] font-bold">{initials}</span>
          {author}
        </p>
        <p className="line-clamp-2 text-[11px] leading-snug">
          {caption || 'Il testo del post comparirà qui.'} {tags && <span className="font-semibold">{tags}</span>}
        </p>
      </div>
    </div>
  );
}
