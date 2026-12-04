import type { SocialVideoBrand } from '@scorm/contracts';

/** Colore principale e d'accento di base: l'accento giallo risalta su ogni immagine. */
export const DEFAULT_PALETTE: [string, string] = ['#0f766e', '#facc15'];

/** Parte del brand che serve ai social (il resto sta in `Brand.definition`). */
export interface BrandDefinitionLike {
  colors?: { primary?: string; secondary?: string; onPrimary?: string };
  assets?: { logoPrimaryUrl?: string; logoInverseUrl?: string };
}

/** Un logo scelto per un certo sfondo: indirizzo grezzo (da firmare) e se serve una targhetta bianca. */
export interface LogoPick {
  raw: string;
  plate: boolean;
}

export interface BrandLook {
  palette: [string, string];
  /** Colori del testo sopra principale e accento. */
  onPrimary: string;
  onAccent: string;
  /** Logo per la scheda iniziale e la chiusura (sul colore principale). */
  onPrimaryLogo: LogoPick | null;
  /** Logo per stare sopra le immagini (copertina e logo piccolo). */
  onMediaLogo: LogoPick | null;
}

/** `#abc` → `#aabbcc`; qualunque altra cosa che non sia un colore esadecimale → null. */
export function normalizeHex(v: string | undefined | null): string | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec((v ?? '').trim());
  if (!m) return null;
  const h = m[1]!.length === 3 ? m[1]!.split('').map((c) => c + c).join('') : m[1]!;
  return `#${h.toLowerCase()}`;
}

/** Luminanza relativa (WCAG), da 0 (nero) a 1 (bianco). */
export function luminance(hex: string): number {
  const n = normalizeHex(hex) ?? '#000000';
  const ch = [1, 3, 5].map((i) => parseInt(n.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
}

const contrast = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** Nero o bianco: quello che si legge meglio sul colore dato. */
export function readableOn(bg: string): string {
  const l = luminance(bg);
  return contrast(l, 0) >= contrast(l, 1) ? '#111111' : '#ffffff';
}

const usableLogo = (raw: string | undefined): string | null => {
  const v = (raw ?? '').trim();
  return v.startsWith('storage:') || v.startsWith('https://') ? v : null;
};

/**
 * Dal brand ai colori e ai loghi del video. Il colore principale è quello del brand; l'accento è il secondario
 * (o il principale se è abbastanza chiaro), altrimenti il giallo di base: deve staccare sulle immagini.
 * I loghi: sopra le immagini serve la versione chiara (inversa); se manca si usa quella principale su targhetta bianca.
 */
export function brandLook(def: BrandDefinitionLike | null | undefined): BrandLook {
  const primary = normalizeHex(def?.colors?.primary) ?? DEFAULT_PALETTE[0];
  const secondary = normalizeHex(def?.colors?.secondary);
  const accent = secondary && luminance(secondary) >= 0.15 ? secondary : luminance(primary) >= 0.15 ? primary : DEFAULT_PALETTE[1];
  const logo = usableLogo(def?.assets?.logoPrimaryUrl);
  const inverse = usableLogo(def?.assets?.logoInverseUrl);
  const darkPrimary = luminance(primary) < 0.4;
  const onPrimaryLogo: LogoPick | null = darkPrimary
    ? inverse ? { raw: inverse, plate: false } : logo ? { raw: logo, plate: true } : null
    : logo ? { raw: logo, plate: false } : null;
  const onMediaLogo: LogoPick | null = inverse ? { raw: inverse, plate: false } : logo ? { raw: logo, plate: true } : null;
  return {
    palette: [primary, accent],
    onPrimary: normalizeHex(def?.colors?.onPrimary) && contrast(luminance(primary), luminance(normalizeHex(def?.colors?.onPrimary)!)) >= 3 ? normalizeHex(def?.colors?.onPrimary)! : readableOn(primary),
    onAccent: readableOn(accent),
    onPrimaryLogo,
    onMediaLogo,
  };
}

/** Il brand nello spec del video, con i loghi già firmati (o assenti se il logo è spento). */
export function brandForVideo(name: string, look: BrandLook, logos: { onPrimary?: string; onMedia?: string }): SocialVideoBrand {
  return {
    name,
    onPrimary: look.onPrimary,
    onAccent: look.onAccent,
    ...(logos.onPrimary ? { logoSrc: logos.onPrimary, logoPlate: look.onPrimaryLogo?.plate ?? false } : { logoPlate: false }),
    ...(logos.onMedia ? { watermarkSrc: logos.onMedia, watermarkPlate: look.onMediaLogo?.plate ?? false } : { watermarkPlate: false }),
  };
}
