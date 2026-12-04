import React from 'react';
import { AbsoluteFill, Img } from 'remotion';

export interface SocialCoverProps {
  width: number;
  height: number;
  /** Illustrazione di sfondo (data URL o http). */
  imageSrc?: string;
  title: string;
  /** Riga piccola sopra il titolo (es. nome del filone). */
  kicker?: string;
  palette?: string[];
  /** Logo del brand (URL firmato) e se va su una targhetta bianca perché non si leggerebbe sull'immagine. */
  logoSrc?: string;
  logoPlate?: boolean;
}

/**
 * Copertina di un'uscita social. Il titolo sta nella fascia centrale: nei formati 9:16 resta
 * leggibile anche nel ritaglio 3:4 della griglia del profilo Instagram (che taglia sopra e sotto).
 */
export const SocialCover: React.FC<SocialCoverProps> = ({ width, height, imageSrc, title, kicker, palette, logoSrc, logoPlate }) => {
  const primary = palette?.[0] ?? '#0f766e';
  const accent = palette?.[1] ?? '#f59e0b';
  const vertical = height / width >= 1.5;
  const size = Math.round(width * (vertical ? 0.088 : height / width >= 0.95 ? 0.075 : 0.05));
  return (
    <AbsoluteFill style={{ backgroundColor: primary, fontFamily: 'Inter, Helvetica, Arial, sans-serif' }}>
      {imageSrc && <Img src={imageSrc} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />}
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0.15) 0%, rgba(0,0,0,0.55) 45%, rgba(0,0,0,0.6) 60%, rgba(0,0,0,0.2) 100%)' }} />
      {logoSrc && (
        <div
          style={{
            position: 'absolute',
            left: Math.round(width * 0.08),
            top: Math.round(height * (vertical ? 0.14 : 0.07)),
            background: logoPlate ? 'rgba(255,255,255,0.94)' : 'transparent',
            padding: logoPlate ? Math.round(width * 0.012) : 0,
            borderRadius: Math.round(width * 0.016),
            filter: logoPlate ? 'none' : 'drop-shadow(0 2px 10px rgba(0,0,0,0.55))',
          }}
        >
          <Img src={logoSrc} style={{ display: 'block', height: Math.round(height * (vertical ? 0.035 : 0.07)), maxWidth: width * 0.34, objectFit: 'contain' }} />
        </div>
      )}
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'flex-start', padding: `0 ${Math.round(width * 0.08)}px` }}>
        <div style={{ width: Math.round(width * 0.14), height: Math.max(6, Math.round(width * 0.012)), background: accent, borderRadius: 99, marginBottom: Math.round(size * 0.45) }} />
        {kicker && (
          <div style={{ color: 'rgba(255,255,255,0.85)', fontSize: Math.round(size * 0.38), fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: Math.round(size * 0.3) }}>
            {kicker}
          </div>
        )}
        <div style={{ color: '#fff', fontSize: size, fontWeight: 800, lineHeight: 1.08, letterSpacing: '-0.02em', textShadow: '0 4px 24px rgba(0,0,0,0.45)', display: '-webkit-box', WebkitLineClamp: 5, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
          {title}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
