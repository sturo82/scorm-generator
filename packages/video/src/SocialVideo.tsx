import React from 'react';
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { SOCIAL_VIDEO_TIMING, socialVideoTimeline, type SocialVideoBeat, type SocialVideoSpec, type WordMark } from '@scorm/contracts';

/** Font pesante: su Lambda e in locale c'è sempre almeno una sans di sistema in grassetto. */
const FONT = 'Inter, "Helvetica Neue", Helvetica, Arial, "Liberation Sans", "Noto Sans", sans-serif';

/** Zone coperte dall'interfaccia delle app: in verticale titolo e profilo in alto, pulsanti a destra, didascalia in basso. */
function safeZone(width: number, height: number) {
  const vertical = height / width >= 1.5;
  return vertical
    ? { top: height * 0.11, bottom: height * 0.25, left: width * 0.06, right: width * 0.16, vertical }
    : { top: height * 0.06, bottom: height * 0.08, left: width * 0.06, right: width * 0.06, vertical };
}

const norm = (w: string): string => w.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * Video da social: gancio a tutto schermo, battute rapide (immagine o spezzone con zoom a scatto), sottotitoli grandi
 * a 1-3 parole con le parole chiave colorate, frase forte a schermo, barra di avanzamento e chiusura con invito.
 */
export const SocialVideo: React.FC<{ spec: SocialVideoSpec; audioSrc?: string; words: WordMark[] }> = ({ spec, audioSrc, words }) => {
  const { fps, width, height } = useVideoConfig();
  const tl = socialVideoTimeline(spec, words, fps);
  const [primary, accent] = spec.palette;
  const brand = spec.brand;
  const onAccent = brand?.onAccent ?? '#111111';
  const hookFrames = Math.round((SOCIAL_VIDEO_TIMING.hookMs / 1000) * fps);
  const showMark = Boolean(spec.watermark && brand?.watermarkSrc);
  const z = safeZone(width, height);
  // Con il logo in alto a sinistra la frase a schermo scende sotto di lui.
  const topExtra = showMark ? logoBoxHeight(width, height) + height * 0.015 : 0;
  return (
    <AbsoluteFill style={{ backgroundColor: '#0b0b0f', fontFamily: FONT }}>
      {tl.introFrames > 0 && brand && (
        <Sequence from={0} durationInFrames={tl.introFrames}>
          <BrandIntro brand={brand} primary={primary} accent={accent} />
        </Sequence>
      )}
      {/* Tutto il video comincia dopo la scheda iniziale (se c'è): voce, immagini e sottotitoli restano sincronizzati. */}
      <Sequence from={tl.introFrames}>
        {spec.presenterSrc ? <Audio src={spec.presenterSrc} /> : audioSrc ? <Audio src={audioSrc} /> : null}
        {spec.beats.map((beat, i) => {
          const b = tl.beats[i]!;
          return (
            <Sequence key={beat.id} from={b.startFrame} durationInFrames={Math.max(1, b.endFrame - b.startFrame)}>
              <BeatView beat={beat} index={i} accent={accent} onAccent={onAccent} primary={primary} presenterSrc={spec.presenterSrc} startFrame={b.startFrame} topExtra={topExtra} />
            </Sequence>
          );
        })}
        <Sequence from={0} durationInFrames={tl.speechEndFrame}>
          <Captions words={words} beats={spec.beats} accent={accent} onAccent={onAccent} hideUntilFrame={hookFrames} />
        </Sequence>
        {showMark && brand && (
          <Sequence from={0} durationInFrames={tl.speechEndFrame}>
            <Watermark src={brand.watermarkSrc!} plate={brand.watermarkPlate} left={z.left} top={z.top} />
          </Sequence>
        )}
        <Sequence from={0} durationInFrames={hookFrames}>
          <Hook text={spec.hook} accent={accent} />
        </Sequence>
        {spec.cta && (
          <Sequence from={tl.speechEndFrame}>
            <EndCard text={spec.cta.text} kicker={spec.cta.kicker} primary={primary} accent={accent} brand={brand} />
          </Sequence>
        )}
        <ProgressBar total={tl.totalFrames - tl.introFrames} accent={accent} />
      </Sequence>
    </AbsoluteFill>
  );
};

/** Altezza del riquadro del logo piccolo: discreta, mai più alta della frase a schermo. */
const logoBoxHeight = (width: number, height: number): number => Math.round(height / width >= 1.5 ? height * 0.04 : height * 0.075);

/** Logo di brand piccolo e fermo in alto a sinistra: elegante, sempre dentro la zona libera dall'interfaccia delle app. */
const Watermark: React.FC<{ src: string; plate: boolean; left: number; top: number }> = ({ src, plate, left, top }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const h = logoBoxHeight(width, height);
  const pad = plate ? Math.round(h * 0.18) : 0;
  return (
    <div
      style={{
        position: 'absolute',
        left,
        top,
        opacity: interpolate(frame, [6, 18], [0, 0.92], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
        background: plate ? 'rgba(255,255,255,0.94)' : 'transparent',
        padding: pad,
        borderRadius: Math.round(h * 0.28),
        filter: plate ? 'none' : 'drop-shadow(0 2px 8px rgba(0,0,0,0.55))',
        boxShadow: plate ? '0 4px 16px rgba(0,0,0,0.3)' : 'none',
      }}
    >
      <Img src={src} style={{ display: 'block', height: h, maxWidth: width * 0.3, objectFit: 'contain' }} />
    </div>
  );
};

/**
 * Scheda iniziale: colore del brand a tutto schermo con il logo (o il nome) che entra piano e una linea d'accento.
 * È anche il primo fotogramma del video, quello che molte piattaforme usano come anteprima.
 */
const BrandIntro: React.FC<{ brand: NonNullable<SocialVideoSpec['brand']>; primary: string; accent: string }> = ({ brand, primary, accent }) => {
  const frame = useCurrentFrame();
  const { fps, width, height, durationInFrames } = useVideoConfig();
  const s = spring({ frame, fps, config: { damping: 18, stiffness: 120, mass: 0.8 } });
  const out = interpolate(frame, [durationInFrames - 4, durationInFrames], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const vertical = height / width >= 1.5;
  const lineColor = accent.toLowerCase() === primary.toLowerCase() ? brand.onPrimary : accent;
  const boxH = Math.round(height * (vertical ? 0.11 : 0.22));
  const pad = brand.logoPlate ? Math.round(boxH * 0.16) : 0;
  return (
    <AbsoluteFill style={{ backgroundColor: primary, justifyContent: 'center', alignItems: 'center', opacity: out }}>
      <AbsoluteFill style={{ background: 'radial-gradient(circle at 50% 38%, rgba(255,255,255,0.14), rgba(0,0,0,0.22) 85%)' }} />
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', transform: `scale(${interpolate(s, [0, 1], [0.88, 1])})`, opacity: interpolate(s, [0, 0.6], [0, 1], { extrapolateRight: 'clamp' }) }}>
        {brand.logoSrc ? (
          <div style={{ background: brand.logoPlate ? 'rgba(255,255,255,0.96)' : 'transparent', padding: pad, borderRadius: Math.round(boxH * 0.22), boxShadow: brand.logoPlate ? '0 12px 40px rgba(0,0,0,0.25)' : 'none' }}>
            <Img src={brand.logoSrc} style={{ display: 'block', height: boxH, maxWidth: width * 0.62, objectFit: 'contain' }} />
          </div>
        ) : (
          <div style={{ color: brand.onPrimary, fontWeight: 800, fontSize: Math.round(width * (vertical ? 0.085 : 0.06)), letterSpacing: '0.08em', textTransform: 'uppercase', textAlign: 'center', maxWidth: width * 0.8, lineHeight: 1.1 }}>{brand.name}</div>
        )}
        <div style={{ marginTop: Math.round(boxH * 0.4), width: Math.round(width * 0.16), height: Math.max(6, Math.round(width * 0.008)), background: lineColor, borderRadius: 99, transform: `scaleX(${s})` }} />
      </div>
    </AbsoluteFill>
  );
};

/** Una battuta: sfondo (spezzone, immagine o presentatore) con stacco a scatto, velo per la leggibilità, frase a schermo. */
const BeatView: React.FC<{ beat: SocialVideoBeat; index: number; accent: string; onAccent: string; primary: string; presenterSrc?: string; startFrame: number; topExtra: number }> = ({
  beat,
  index,
  accent,
  onAccent,
  primary,
  presenterSrc,
  startFrame,
  topExtra,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height, durationInFrames } = useVideoConfig();
  const z = safeZone(width, height);
  // Stacco: l'immagine entra leggermente ingrandita e «scatta» in posizione, poi deriva piano (alternando il verso).
  const punch = spring({ frame, fps, config: { damping: 18, stiffness: 220, mass: 0.6 } });
  const drift = interpolate(frame, [0, Math.max(1, durationInFrames)], [0, 1], { extrapolateRight: 'clamp' });
  const dir = index % 2 === 0 ? 1 : -1;
  const scale = interpolate(punch, [0, 1], [1.22, 1.04]) + drift * 0.06;
  const tx = dir * drift * 2.5;
  const flash = interpolate(frame, [0, 4], [0.45, 0], { extrapolateRight: 'clamp' });
  const showPresenter = Boolean(presenterSrc && beat.presenter);
  const media = beat.media;
  const cover: React.CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' };
  return (
    <AbsoluteFill style={{ backgroundColor: primary, overflow: 'hidden' }}>
      {showPresenter ? (
        // Il presentatore resta sincronizzato con la sua voce: lo spezzone parte dal punto in cui comincia la battuta.
        <OffthreadVideo src={presenterSrc!} muted startFrom={startFrame} style={cover} />
      ) : media?.kind === 'video' ? (
        <AbsoluteFill style={{ transform: `scale(${scale}) translateX(${tx}%)` }}>
          <OffthreadVideo src={media.src} muted startFrom={Math.round(media.startSec * fps)} style={cover} />
        </AbsoluteFill>
      ) : media?.kind === 'image' ? (
        <AbsoluteFill style={{ transform: `scale(${scale}) translateX(${tx}%)` }}>
          <Img src={media.src} style={cover} />
        </AbsoluteFill>
      ) : (
        <AbsoluteFill style={{ background: `radial-gradient(circle at 30% 20%, ${accent}55, ${primary} 70%)` }} />
      )}
      {/* Velo: più scuro in alto (frase a schermo) e al centro-basso (sottotitoli). */}
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.05) 32%, rgba(0,0,0,0.10) 55%, rgba(0,0,0,0.6) 100%)' }} />
      {beat.onScreen && <OnScreen text={beat.onScreen} accent={accent} onAccent={onAccent} top={z.top + topExtra + height * 0.02} left={z.left} right={z.right} vertical={z.vertical} />}
      <AbsoluteFill style={{ backgroundColor: '#fff', opacity: flash }} />
    </AbsoluteFill>
  );
};

/** Frase forte in alto: un cartello colorato che entra a scatto, leggermente ruotato. */
const OnScreen: React.FC<{ text: string; accent: string; onAccent: string; top: number; left: number; right: number; vertical: boolean }> = ({ text, accent, onAccent, top, left, right, vertical }) => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const s = spring({ frame: frame - 3, fps, config: { damping: 12, stiffness: 180 } });
  const size = Math.round(width * (vertical ? 0.072 : 0.045));
  return (
    <div style={{ position: 'absolute', top, left, right, display: 'flex', justifyContent: 'flex-start' }}>
      <div
        style={{
          transform: `scale(${interpolate(s, [0, 1], [0.6, 1])}) rotate(-2deg)`,
          transformOrigin: 'left center',
          opacity: interpolate(s, [0, 0.4], [0, 1], { extrapolateRight: 'clamp' }),
          background: accent,
          color: onAccent,
          fontWeight: 900,
          fontSize: size,
          lineHeight: 1.05,
          textTransform: 'uppercase',
          padding: `${Math.round(size * 0.22)}px ${Math.round(size * 0.4)}px`,
          borderRadius: Math.round(size * 0.18),
          boxShadow: '0 10px 30px rgba(0,0,0,0.35)',
          maxWidth: '100%',
        }}
      >
        {text}
      </div>
    </div>
  );
};

/** Raggruppa le parole in pezzi di 1-3 parole, chiudendo sulla punteggiatura: si leggono al volo. */
function captionPages(words: WordMark[], maxWords = 3): Array<{ from: number; to: number }> {
  const out: Array<{ from: number; to: number }> = [];
  let from = 0;
  for (let i = 0; i < words.length; i++) {
    const end = /[.!?:;,]$/.test(words[i]!.word) || i - from + 1 >= maxWords || i === words.length - 1;
    // Una pausa lunga dopo la parola chiude il pezzo anche se è corto.
    const pause = i < words.length - 1 && words[i + 1]!.startMs - words[i]!.endMs > 350;
    if (end || pause) {
      out.push({ from, to: i + 1 });
      from = i + 1;
    }
  }
  return out;
}

/** Sottotitoli grandi al centro: 1-3 parole alla volta, la parola detta in quel momento «salta», le parole chiave colorate. */
const Captions: React.FC<{ words: WordMark[]; beats: SocialVideoBeat[]; accent: string; onAccent: string; hideUntilFrame: number }> = ({ words, beats, accent, onAccent, hideUntilFrame }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  if (frame < hideUntilFrame || words.length === 0) return null;
  const z = safeZone(width, height);
  const nowMs = (frame / fps) * 1000;
  const emphasis = new Set(beats.flatMap((b) => b.emphasis.flatMap((e) => e.split(/\s+/).map(norm))).filter(Boolean));
  const pages = captionPages(words);
  const page = pages.find((p) => nowMs >= words[p.from]!.startMs - 60 && nowMs < (pages[pages.indexOf(p) + 1] ? words[pages[pages.indexOf(p) + 1]!.from]!.startMs - 60 : Infinity));
  if (!page) return null;
  const pageStartFrame = Math.round(((words[page.from]!.startMs - 60) / 1000) * fps);
  const enter = spring({ frame: frame - pageStartFrame, fps, config: { damping: 14, stiffness: 260, mass: 0.5 } });
  const size = Math.round(width * (z.vertical ? 0.095 : 0.06));
  return (
    <div
      style={{
        position: 'absolute',
        left: z.left,
        right: z.right,
        top: z.vertical ? height * 0.56 : height * 0.6,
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
              margin: `0 ${Math.round(size * 0.12)}px ${Math.round(size * 0.08)}px`,
              padding: `0 ${Math.round(size * 0.12)}px`,
              borderRadius: Math.round(size * 0.14),
              // Parola detta in questo momento: un riquadro colorato (stile TikTok); parole chiave sempre nel colore d'accento.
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

/** Gancio: la prima frase a tutto schermo, enorme, che entra a scatto e poi lascia spazio al video. */
const Hook: React.FC<{ text: string; accent: string }> = ({ text, accent }) => {
  const frame = useCurrentFrame();
  const { fps, width, height, durationInFrames } = useVideoConfig();
  const z = safeZone(width, height);
  const s = spring({ frame, fps, config: { damping: 11, stiffness: 200 } });
  const out = interpolate(frame, [durationInFrames - 6, durationInFrames], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const wordsCount = text.split(/\s+/).length;
  const size = Math.round(width * (z.vertical ? (wordsCount > 8 ? 0.085 : 0.105) : wordsCount > 8 ? 0.055 : 0.07));
  return (
    <AbsoluteFill style={{ backgroundColor: `rgba(0,0,0,${0.55 * out})`, justifyContent: 'center', alignItems: 'center', opacity: out }}>
      <div
        style={{
          margin: `0 ${z.right}px 0 ${z.left}px`,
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
        <div style={{ margin: `${Math.round(size * 0.35)}px auto 0`, width: Math.round(width * 0.2), height: Math.max(8, Math.round(size * 0.12)), background: accent, borderRadius: 99, transform: `scaleX(${s})` }} />
      </div>
    </AbsoluteFill>
  );
};

/** Chiusura: invito all'azione su fondo pieno, con il logo del brand se c'è. */
const EndCard: React.FC<{ text: string; kicker?: string; primary: string; accent: string; brand?: SocialVideoSpec['brand'] }> = ({ text, kicker, primary, accent, brand }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const z = safeZone(width, height);
  const s = spring({ frame, fps, config: { damping: 14, stiffness: 160 } });
  const size = Math.round(width * (z.vertical ? 0.08 : 0.05));
  // Con un brand il fondo è il suo colore pieno e il testo il suo «sopra colore»: leggibile qualunque sia il colore.
  const text1 = brand ? brand.onPrimary : '#fff';
  const bar = brand && accent.toLowerCase() === primary.toLowerCase() ? brand.onPrimary : accent;
  const logoH = Math.round(height * (z.vertical ? 0.07 : 0.14));
  return (
    <AbsoluteFill style={{ background: brand ? primary : `linear-gradient(160deg, ${primary}, #0b0b0f)`, justifyContent: 'center', alignItems: 'center', opacity: interpolate(frame, [0, 6], [0, 1], { extrapolateRight: 'clamp' }) }}>
      <div style={{ margin: `0 ${z.right}px 0 ${z.left}px`, textAlign: 'center', transform: `translateY(${interpolate(s, [0, 1], [40, 0])}px)` }}>
        {kicker && <div style={{ color: brand ? text1 : accent, opacity: brand ? 0.85 : 1, fontWeight: 800, letterSpacing: 4, textTransform: 'uppercase', fontSize: Math.round(size * 0.38), marginBottom: Math.round(size * 0.4) }}>{kicker}</div>}
        <div style={{ color: text1, fontWeight: 900, fontSize: size, lineHeight: 1.08, textTransform: 'uppercase' }}>{text}</div>
        <div style={{ margin: `${Math.round(size * 0.45)}px auto 0`, width: Math.round(width * 0.22), height: Math.max(8, Math.round(size * 0.12)), background: bar, borderRadius: 99, transform: `scaleX(${s})` }} />
        {brand?.logoSrc && (
          <div style={{ display: 'inline-block', marginTop: Math.round(size * 0.8), background: brand.logoPlate ? 'rgba(255,255,255,0.96)' : 'transparent', padding: brand.logoPlate ? Math.round(logoH * 0.16) : 0, borderRadius: Math.round(logoH * 0.22) }}>
            <Img src={brand.logoSrc} style={{ display: 'block', height: logoH, maxWidth: width * 0.5, objectFit: 'contain' }} />
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};

/** Barra di avanzamento sottile in alto: dice quanto manca e trattiene lo spettatore. */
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
