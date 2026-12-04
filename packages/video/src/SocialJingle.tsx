import React from 'react';
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { SOCIAL_JINGLE_TIMING, socialJingleTimeline, type SocialJingleSegment, type SocialJingleSpec, type WordMark } from '@scorm/contracts';
import { KCOACH_LOGO_BLACK, KCOACH_LOGO_WHITE } from './assets/kcoach-logo.js';

/**
 * Tormentone: a ogni problema (battuta con immagine, frase a schermo e sottotitoli) risponde l'urlo del brand
 * (immagine d'impatto, logo che arriva a schiaffo, onda d'urto, scossa: più forti con l'intensità). Chiusura con
 * logo, invito, pulsante e indirizzo, e la firma «Creato con K.Coach» se accesa.
 * Tutto è centrato con margini laterali uguali; le misure seguono il lato corto, così vale per ogni formato.
 */
const FONT = 'Inter, "Helvetica Neue", Helvetica, Arial, "Liberation Sans", "Noto Sans", sans-serif';
const norm = (w: string): string => w.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** Unità di misura: la larghezza di un 9:16 che sta nel fotogramma (1080 nel verticale, ~607 nell'orizzontale). */
function useUnit(): { u: number; side: number; vertical: boolean } {
  const { width, height } = useVideoConfig();
  const u = Math.min(width, height * (9 / 16));
  return { u, side: Math.max(width * 0.08, (width - u * 1.2) / 2), vertical: height / width >= 1.5 };
}

export const SocialJingle: React.FC<{ spec: SocialJingleSpec; audioSrc?: string; words: WordMark[] }> = ({ spec, audioSrc, words }) => {
  const { fps } = useVideoConfig();
  const tl = socialJingleTimeline(spec, fps);
  const [primary, accent] = spec.palette;
  const onAccent = spec.brand?.onAccent ?? '#111111';
  const f = (ms: number) => Math.max(0, Math.round((ms / 1000) * fps));
  const hookFrames = f(SOCIAL_JINGLE_TIMING.hookMs);
  const shoutLogo = spec.brand?.watermarkSrc ?? spec.brand?.logoSrc;
  const shoutPlate = spec.brand?.watermarkSrc ? spec.brand.watermarkPlate : (spec.brand?.logoPlate ?? false);
  return (
    <AbsoluteFill style={{ backgroundColor: '#07090b', fontFamily: FONT }}>
      {audioSrc ? <Audio src={audioSrc} /> : null}
      {spec.segments.map((s, i) => {
        const from = i === 0 ? 0 : f(s.startMs);
        const to = i < spec.segments.length - 1 ? f(spec.segments[i + 1]!.startMs) : tl.speechEndFrame;
        return (
          <Sequence key={i} from={from} durationInFrames={Math.max(1, to - from)}>
            {s.kind === 'shout' ? (
              <ShoutBeat seg={s} accent={accent} logo={shoutLogo} plate={shoutPlate} text={spec.shoutText} />
            ) : (
              <LineBeat seg={s} accent={accent} onAccent={onAccent} primary={primary} />
            )}
          </Sequence>
        );
      })}
      <Sequence from={0} durationInFrames={tl.speechEndFrame}>
        <Captions words={words} segments={spec.segments} accent={accent} onAccent={onAccent} hideUntilFrame={hookFrames} />
      </Sequence>
      <Sequence from={0} durationInFrames={hookFrames}>
        <Hook text={spec.hook} accent={accent} />
      </Sequence>
      <Sequence from={tl.speechEndFrame}>
        <EndCard spec={spec} primary={primary} accent={accent} onAccent={onAccent} />
      </Sequence>
      <ProgressBar total={tl.totalFrames} accent={accent} />
    </AbsoluteFill>
  );
};

const cover: React.CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' };

function Media({ media }: { media: SocialJingleSegment['media'] }) {
  const { fps } = useVideoConfig();
  if (!media) return null;
  return media.kind === 'video' ? <OffthreadVideo src={media.src} muted startFrom={Math.round(media.startSec * fps)} style={cover} /> : <Img src={media.src} style={cover} />;
}

/** Battuta: immagine che entra a scatto e si avvicina piano (solo zoom: niente derive laterali). */
const LineBeat: React.FC<{ seg: SocialJingleSegment; accent: string; onAccent: string; primary: string }> = ({ seg, accent, onAccent, primary }) => {
  const frame = useCurrentFrame();
  const { fps, height, durationInFrames } = useVideoConfig();
  const { u, side, vertical } = useUnit();
  const punch = spring({ frame, fps, config: { damping: 18, stiffness: 220, mass: 0.6 } });
  const drift = interpolate(frame, [0, Math.max(1, durationInFrames)], [0, 1], { extrapolateRight: 'clamp' });
  const scale = interpolate(punch, [0, 1], [1.2, 1.03]) + drift * 0.07;
  const flash = interpolate(frame, [0, 4], [0.35, 0], { extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ backgroundColor: primary, overflow: 'hidden' }}>
      {seg.media ? (
        <AbsoluteFill style={{ transform: `scale(${scale})` }}>
          <Media media={seg.media} />
        </AbsoluteFill>
      ) : (
        <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 30%, ${accent}55, ${primary} 70%)` }} />
      )}
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0.05) 30%, rgba(0,0,0,0.12) 55%, rgba(0,0,0,0.65) 100%)' }} />
      {seg.onScreen && <OnScreen text={seg.onScreen} accent={accent} onAccent={onAccent} top={height * (vertical ? 0.12 : 0.08)} side={side} size={Math.round(u * 0.074)} />}
      <AbsoluteFill style={{ backgroundColor: '#fff', opacity: flash }} />
    </AbsoluteFill>
  );
};

const OnScreen: React.FC<{ text: string; accent: string; onAccent: string; top: number; side: number; size: number }> = ({ text, accent, onAccent, top, side, size }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - 3, fps, config: { damping: 12, stiffness: 180 } });
  return (
    <div style={{ position: 'absolute', top, left: side, right: side, display: 'flex', justifyContent: 'center' }}>
      <div
        style={{
          transform: `scale(${interpolate(s, [0, 1], [0.6, 1])})`,
          opacity: interpolate(s, [0, 0.4], [0, 1], { extrapolateRight: 'clamp' }),
          background: accent,
          color: onAccent,
          fontWeight: 900,
          fontSize: size,
          lineHeight: 1.05,
          textAlign: 'center',
          textTransform: 'uppercase',
          padding: `${Math.round(size * 0.24)}px ${Math.round(size * 0.45)}px`,
          borderRadius: Math.round(size * 0.22),
          boxShadow: '0 14px 40px rgba(0,0,0,0.45)',
        }}
      >
        {text}
      </div>
    </div>
  );
};

/** Urlo: sfondo d'impatto che scatta, scossa smorzata, onda d'urto, logo che arriva enorme e «sbatte». */
const ShoutBeat: React.FC<{ seg: SocialJingleSegment; accent: string; logo?: string; plate: boolean; text: string }> = ({ seg, accent, logo, plate, text }) => {
  const frame = useCurrentFrame();
  const { fps, width, height, durationInFrames } = useVideoConfig();
  const { u } = useUnit();
  const level = (seg.level - 1) / 3; // 0..1
  const k = u / 1080;
  const amp = (8 + 34 * level) * k * Math.exp(-frame / (4 + 4 * level));
  const sx = amp * Math.sin(frame * 2.7);
  const sy = amp * 0.7 * Math.cos(frame * 3.4);
  const bgIn = spring({ frame, fps, config: { damping: 16, stiffness: 240, mass: 0.6 } });
  const drift = interpolate(frame, [0, Math.max(1, durationInFrames)], [0, 1], { extrapolateRight: 'clamp' });
  const bgScale = interpolate(bgIn, [0, 1], [1.45, 1.06]) + drift * 0.06;
  const slam = spring({ frame: frame - 1, fps, config: { damping: 9 + 3 * (1 - level), stiffness: 260, mass: 0.7 } });
  const logoScale = interpolate(slam, [0, 1], [2.6 + level, 1]) * (1 + 0.025 * Math.sin(frame / 3.2) * Math.min(1, frame / 10));
  const logoOpacity = interpolate(frame, [0, 3], [0, 1], { extrapolateRight: 'clamp' });
  const logoW = u * (0.74 + 0.08 * level);
  const rings = level > 0.9 ? [0, 5] : [0];
  const flash = interpolate(frame, [0, 5], [0.55 + 0.35 * level, 0], { extrapolateRight: 'clamp' });
  const glow = 0.35 + 0.35 * level + 0.12 * Math.sin(frame / 4);
  const glowHex = Math.round(Math.max(0, Math.min(1, glow)) * 120).toString(16).padStart(2, '0');
  const textSize = Math.round(u * (0.16 - 0.06 * Math.max(0, Math.min(1, (text.length - 8) / 16))));
  return (
    <AbsoluteFill style={{ backgroundColor: '#05070a', overflow: 'hidden' }}>
      <AbsoluteFill style={{ transform: `translate(${sx}px, ${sy}px)` }}>
        {seg.media && (
          <AbsoluteFill style={{ transform: `scale(${bgScale})` }}>
            <Media media={seg.media} />
          </AbsoluteFill>
        )}
        {/* Centro più scuro e alone del colore d'accento: il logo si stacca sempre dallo sfondo. */}
        <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 50%, rgba(0,0,0,0.55) 0%, ${accent}${glowHex} 30%, rgba(0,0,0,0.25) 48%, rgba(0,0,0,0.8) 100%)` }} />
        {rings.map((delay) => {
          const t = interpolate(frame - delay, [0, 16], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
          const d = u * (0.2 + 1.6 * t) * Math.max(1, width / u);
          return (
            <div
              key={delay}
              style={{
                position: 'absolute',
                left: width / 2 - d / 2,
                top: height / 2 - d / 2,
                width: d,
                height: d,
                borderRadius: '50%',
                border: `${Math.round((6 + 18 * (1 - t)) * k)}px solid ${accent}`,
                boxShadow: `0 0 ${Math.round(60 * k)}px ${accent}, inset 0 0 ${Math.round(60 * k)}px ${accent}`,
                opacity: (1 - t) * (0.7 + 0.3 * level),
              }}
            />
          );
        })}
        <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
          <div style={{ transform: `scale(${logoScale})`, opacity: logoOpacity }}>
            {logo ? (
              <div style={{ background: plate ? 'rgba(255,255,255,0.96)' : 'transparent', padding: plate ? Math.round(u * 0.04) : 0, borderRadius: Math.round(u * 0.04) }}>
                <Img
                  src={logo}
                  style={{
                    display: 'block',
                    width: plate ? logoW * 0.85 : logoW,
                    maxHeight: height * 0.4,
                    objectFit: 'contain',
                    filter: plate ? 'none' : `drop-shadow(0 0 ${Math.round((30 + 40 * level) * k)}px ${accent}aa) drop-shadow(0 ${Math.round(18 * k)}px ${Math.round(40 * k)}px rgba(0,0,0,0.7))`,
                  }}
                />
              </div>
            ) : (
              <div
                style={{
                  maxWidth: u * 0.9,
                  color: '#fff',
                  fontWeight: 900,
                  fontSize: textSize,
                  lineHeight: 1,
                  textAlign: 'center',
                  textTransform: 'uppercase',
                  WebkitTextStroke: `${Math.max(2, Math.round(textSize * 0.03))}px #000`,
                  paintOrder: 'stroke fill',
                  textShadow: `0 0 ${Math.round(50 * k)}px ${accent}, 0 ${Math.round(12 * k)}px ${Math.round(30 * k)}px rgba(0,0,0,0.7)`,
                }}
              >
                {text}
              </div>
            )}
          </div>
        </AbsoluteFill>
      </AbsoluteFill>
      <AbsoluteFill style={{ backgroundColor: '#fff', opacity: flash }} />
    </AbsoluteFill>
  );
};

/** Pezzi di 1-3 parole, chiusi sulla punteggiatura o su una pausa. */
function captionPages(words: WordMark[], maxWords = 3): Array<{ from: number; to: number }> {
  const out: Array<{ from: number; to: number }> = [];
  let from = 0;
  for (let i = 0; i < words.length; i++) {
    const end = /[.!?:;,]$/.test(words[i]!.word) || i - from + 1 >= maxWords || i === words.length - 1;
    const pause = i < words.length - 1 && words[i + 1]!.startMs - words[i]!.endMs > 350;
    if (end || pause) {
      out.push({ from, to: i + 1 });
      from = i + 1;
    }
  }
  return out;
}

/** Sottotitoli centrati solo sulle battute; spariscono quando la frase finisce (gli urli non ne hanno: c'è il logo). */
const Captions: React.FC<{ words: WordMark[]; segments: SocialJingleSegment[]; accent: string; onAccent: string; hideUntilFrame: number }> = ({ words, segments, accent, onAccent, hideUntilFrame }) => {
  const frame = useCurrentFrame();
  const { fps, height } = useVideoConfig();
  const { u, side, vertical } = useUnit();
  if (frame < hideUntilFrame || words.length === 0) return null;
  const nowMs = (frame / fps) * 1000;
  const seg = [...segments].reverse().find((s) => nowMs >= s.startMs - 40);
  if (seg?.kind === 'shout') return null;
  const emphasis = new Set(segments.flatMap((s) => s.emphasis.flatMap((e) => e.split(/\s+/).map(norm))).filter(Boolean));
  const pages = captionPages(words);
  const page = pages.find((p) => nowMs >= words[p.from]!.startMs - 60 && nowMs < words[p.to - 1]!.endMs + 260);
  if (!page) return null;
  const pageStartFrame = Math.round(((words[page.from]!.startMs - 60) / 1000) * fps);
  const enter = spring({ frame: frame - pageStartFrame, fps, config: { damping: 14, stiffness: 260, mass: 0.5 } });
  const size = Math.round(u * 0.095);
  return (
    <div
      style={{
        position: 'absolute',
        left: side,
        right: side,
        top: height * (vertical ? 0.58 : 0.62),
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'center',
        transform: `scale(${interpolate(enter, [0, 1], [0.85, 1])})`,
        textAlign: 'center',
      }}
    >
      {words.slice(page.from, page.to).map((w, i) => {
        const idx = page.from + i;
        const active = nowMs >= w.startMs - 40 && (idx === words.length - 1 || nowMs < words[idx + 1]!.startMs - 40);
        const key = emphasis.has(norm(w.word));
        return (
          <span
            key={idx}
            style={{
              fontSize: size,
              fontWeight: 900,
              lineHeight: 1.08,
              textTransform: 'uppercase',
              display: 'inline-block',
              margin: `0 ${Math.round(size * 0.1)}px ${Math.round(size * 0.08)}px`,
              padding: `0 ${Math.round(size * 0.12)}px`,
              borderRadius: Math.round(size * 0.14),
              background: active ? (key ? '#fff' : accent) : 'transparent',
              color: active ? (key ? '#111' : onAccent) : key ? accent : '#fff',
              WebkitTextStroke: active ? '0px' : `${Math.max(2, Math.round(size * 0.05))}px #000`,
              paintOrder: 'stroke fill',
              textShadow: active ? 'none' : '0 6px 18px rgba(0,0,0,0.55)',
            }}
          >
            {w.word.replace(/[,;:]$/, '')}
          </span>
        );
      })}
    </div>
  );
};

const Hook: React.FC<{ text: string; accent: string }> = ({ text, accent }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const { u, side } = useUnit();
  const s = spring({ frame, fps, config: { damping: 11, stiffness: 200 } });
  const out = interpolate(frame, [durationInFrames - 6, durationInFrames], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const size = Math.round(u * (text.split(/\s+/).length > 8 ? 0.085 : 0.105));
  return (
    <AbsoluteFill style={{ backgroundColor: `rgba(0,0,0,${0.55 * out})`, justifyContent: 'center', alignItems: 'center', opacity: out }}>
      <div
        style={{
          margin: `0 ${side}px`,
          transform: `scale(${interpolate(s, [0, 1], [1.35, 1])})`,
          color: '#fff',
          fontWeight: 900,
          fontSize: size,
          lineHeight: 1.05,
          textAlign: 'center',
          textTransform: 'uppercase',
          WebkitTextStroke: `${Math.max(2, Math.round(size * 0.04))}px #000`,
          paintOrder: 'stroke fill',
          textShadow: '0 8px 28px rgba(0,0,0,0.6)',
        }}
      >
        {text}
        <div style={{ margin: `${Math.round(size * 0.35)}px auto 0`, width: Math.round(u * 0.2), height: Math.max(8, Math.round(size * 0.12)), background: accent, borderRadius: 99, transform: `scaleX(${s})` }} />
      </div>
    </AbsoluteFill>
  );
};

/** Chiusura: logo grande, invito, pulsante che pulsa con un «tocco», indirizzo e firma K.Coach. */
const EndCard: React.FC<{ spec: SocialJingleSpec; primary: string; accent: string; onAccent: string }> = ({ spec, primary, accent, onAccent }) => {
  const frame = useCurrentFrame();
  const { fps, height } = useVideoConfig();
  const { u, side, vertical } = useUnit();
  const onPrimary = spec.brand?.onPrimary ?? '#ffffff';
  const logo = spec.brand?.logoSrc;
  const plate = spec.brand?.logoPlate ?? false;
  const inS = spring({ frame, fps, config: { damping: 13, stiffness: 160 } });
  const btnIn = spring({ frame: frame - 10, fps, config: { damping: 10, stiffness: 200 } });
  const pulse = 1 + 0.045 * Math.max(0, Math.sin((frame - 20) / 4.5));
  const tap = (((frame - 24) % 36) + 36) % 36 / 36;
  const size = Math.round(u * 0.075);
  const btnFont = Math.round(u * 0.062);
  const darkText = onPrimary.toLowerCase() !== '#ffffff' && onPrimary.toLowerCase() !== '#fff';
  return (
    <AbsoluteFill style={{ background: primary, opacity: interpolate(frame, [0, 6], [0, 1], { extrapolateRight: 'clamp' }) }}>
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 38%, ${accent}40 0%, rgba(0,0,0,0) 55%, rgba(0,0,0,${darkText ? 0.08 : 0.45}) 100%)` }} />
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', padding: `0 ${side}px` }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%', transform: `translateY(${interpolate(inS, [0, 1], [50, vertical ? -height * 0.04 : 0])}px)` }}>
          {logo ? (
            <div style={{ background: plate ? 'rgba(255,255,255,0.96)' : 'transparent', padding: plate ? Math.round(u * 0.03) : 0, borderRadius: Math.round(u * 0.03), transform: `scale(${interpolate(inS, [0, 1], [0.85, 1])})` }}>
              <Img src={logo} style={{ display: 'block', width: u * (plate ? 0.6 : 0.72), maxHeight: height * (vertical ? 0.16 : 0.24), objectFit: 'contain' }} />
            </div>
          ) : (
            <div style={{ color: onPrimary, fontWeight: 900, fontSize: Math.round(u * 0.11), textTransform: 'uppercase', textAlign: 'center', lineHeight: 1 }}>{spec.brand?.name || spec.shoutText}</div>
          )}
          {spec.cta.line && <div style={{ marginTop: Math.round(size * 0.9), color: onPrimary, fontWeight: 900, fontSize: size, lineHeight: 1.1, textTransform: 'uppercase', textAlign: 'center' }}>{spec.cta.line}</div>}
          {spec.cta.button && (
            <div style={{ position: 'relative', marginTop: Math.round(size * 1.0), transform: `scale(${interpolate(btnIn, [0, 1], [0.4, 1]) * pulse})`, opacity: interpolate(btnIn, [0, 0.3], [0, 1], { extrapolateRight: 'clamp' }) }}>
              {frame >= 24 && <div style={{ position: 'absolute', inset: -Math.round(20 * tap * (u / 1080)) - 6, borderRadius: 999, border: `4px solid ${accent}`, opacity: 1 - tap }} />}
              <div style={{ background: accent, color: onAccent, fontWeight: 900, fontSize: btnFont, padding: `${Math.round(btnFont * 0.5)}px ${Math.round(btnFont * 1.0)}px`, borderRadius: 999, boxShadow: `0 0 ${Math.round(u * 0.05)}px ${accent}99, 0 16px 40px rgba(0,0,0,0.35)`, whiteSpace: 'nowrap' }}>
                {spec.cta.button}
              </div>
            </div>
          )}
          {spec.cta.url && (
            <div style={{ marginTop: Math.round(size * 0.7), color: onPrimary, opacity: 0.9 * interpolate(frame, [16, 26], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }), fontWeight: 700, fontSize: Math.round(u * 0.042), letterSpacing: 1 }}>
              {spec.cta.url}
            </div>
          )}
        </div>
      </AbsoluteFill>
      {spec.madeWith && (
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: height * (vertical ? 0.27 : 0.06), display: 'flex', justifyContent: 'center', alignItems: 'center', gap: Math.round(u * 0.015), opacity: 0.85 * interpolate(frame, [20, 30], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) }}>
          <span style={{ color: onPrimary, fontWeight: 600, fontSize: Math.round(u * 0.028), letterSpacing: 0.5 }}>Creato con</span>
          <Img src={darkText ? KCOACH_LOGO_BLACK : KCOACH_LOGO_WHITE} style={{ height: Math.round(u * 0.04) }} />
        </div>
      )}
    </AbsoluteFill>
  );
};

const ProgressBar: React.FC<{ total: number; accent: string }> = ({ total, accent }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const h = Math.max(6, Math.round(height * 0.004));
  return (
    <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: h, background: 'rgba(255,255,255,0.2)' }}>
      <div style={{ width: `${Math.min(100, (frame / Math.max(1, total)) * 100)}%`, height: '100%', background: accent, boxShadow: `0 0 ${Math.round(width * 0.01)}px ${accent}` }} />
    </div>
  );
};
