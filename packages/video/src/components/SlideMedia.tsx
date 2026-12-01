import React from 'react';
import { Freeze, Img, OffthreadVideo, useCurrentFrame, useVideoConfig } from 'remotion';
import { videoTiming, type SlideVideoSlide } from '@scorm/contracts';

/**
 * Contenuto di una slide: l'immagine oppure, nel percorso "da video", il video. L'audio originale
 * è muto (si sente solo l'avatar) oppure in sottofondo, abbassato sotto la voce (`video.volume`).
 * La durata della slide è quella della voce: se il video differisce di poco cambia leggermente
 * velocità per finire insieme; se è più corto si ferma sull'ultimo fotogramma (in silenzio), se è
 * più lungo si taglia con la fine della slide. `useCurrentFrame` è locale alla Sequence della slide.
 */
/** Secondi lasciati prima della fine del video (vedi sotto). */
const END_MARGIN_SEC = 0.3;

export const SlideMedia: React.FC<{ slide: SlideVideoSlide; style: React.CSSProperties }> = ({ slide, style }) => {
  const local = useCurrentFrame();
  const { fps } = useVideoConfig();
  const v = slide.video;
  if (!v) return slide.imageUrl ? <Img src={slide.imageUrl} style={style} /> : null;
  const timing = videoTiming(v.durationSec, slide.durationSec);
  const trimBefore = Math.round(v.startSec * fps);
  // Margine dalla fine: la durata letta dal browser è quella del file, e la traccia video può
  // finire qualche centesimo prima dell'audio. Chiedere l'ultimissimo fotogramma farebbe fallire il render.
  const sourceFrames = Math.max(1, Math.floor(Math.max(0.5, v.durationSec - END_MARGIN_SEC) * fps));
  // Frame di uscita che coprono il tratto del video alla velocità scelta.
  const playFrames = Math.max(1, Math.floor(sourceFrames / timing.rate));
  const volume = v.volume ?? 0;
  // Fermo sull'ultimo fotogramma: l'audio originale non deve proseguire.
  const frozen = local >= playFrames;
  const media = (
    <OffthreadVideo
      src={v.url}
      muted={frozen || volume <= 0}
      {...(!frozen && volume > 0 ? { volume } : {})}
      playbackRate={timing.rate}
      trimBefore={trimBefore}
      trimAfter={trimBefore + sourceFrames}
      style={style}
    />
  );
  if (frozen) return <Freeze frame={playFrames - 1}>{media}</Freeze>;
  return media;
};
