/**
 * Illustrazioni vettoriali della home (nessun file da scaricare): scene piatte in stile editoriale,
 * usate come immagini di esempio nei video, nei post e nelle anteprime. Restituiscono un data URL.
 */
export type SceneKind = 'office' | 'team' | 'learn' | 'growth';

const SKIN = ['#f2c9a5', '#d9a07a', '#a8714e', '#f6d7bd'];

function person(x: number, y: number, s: number, shirt: string, skin: string, hair: string): string {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <rect x="-70" y="90" width="140" height="190" rx="64" fill="${shirt}"/>
    <rect x="-18" y="62" width="36" height="42" rx="14" fill="${skin}"/>
    <circle cx="0" cy="30" r="52" fill="${skin}"/>
    <path d="M-54 22c4-42 36-62 70-52 26 8 40 30 38 52-18-22-44-30-68-26-16 3-30 12-40 26z" fill="${hair}"/>
    <circle cx="-17" cy="34" r="4.5" fill="#2b2118"/><circle cx="19" cy="34" r="4.5" fill="#2b2118"/>
    <path d="M-14 56q14 12 28 0" stroke="#2b2118" stroke-width="4" fill="none" stroke-linecap="round"/>
  </g>`;
}

export function sceneArt(kind: SceneKind, c1: string, c2: string): string {
  const W = 800;
  const H = 1200;
  let body = '';
  if (kind === 'office') {
    body = `
      <rect x="0" y="820" width="${W}" height="380" fill="rgba(0,0,0,0.22)"/>
      <rect x="120" y="640" width="560" height="26" rx="13" fill="#e8eef2"/>
      <rect x="170" y="666" width="22" height="200" fill="#c7d2da"/><rect x="608" y="666" width="22" height="200" fill="#c7d2da"/>
      <rect x="250" y="470" width="300" height="170" rx="14" fill="#1b2430"/><rect x="262" y="482" width="276" height="146" rx="8" fill="#9ad8c4"/>
      <rect x="276" y="498" width="120" height="12" rx="6" fill="#fff" opacity=".9"/><rect x="276" y="522" width="200" height="8" rx="4" fill="#fff" opacity=".6"/><rect x="276" y="540" width="170" height="8" rx="4" fill="#fff" opacity=".6"/>
      ${person(400, 250, 1.15, '#2d5bd8', SKIN[0]!, '#3b2a1e')}
      <circle cx="680" cy="560" r="42" fill="#3da56b"/><circle cx="650" cy="540" r="30" fill="#52c07f"/><rect x="668" y="590" width="26" height="50" rx="6" fill="#b86a3d"/>`;
  } else if (kind === 'team') {
    body = `
      <rect x="0" y="880" width="${W}" height="320" fill="rgba(0,0,0,0.22)"/>
      ${person(210, 520, 1.0, '#e0507a', SKIN[1]!, '#1f1a17')}
      ${person(400, 470, 1.15, '#f2b632', SKIN[3]!, '#7a4a22')}
      ${person(590, 520, 1.0, '#2d9c8f', SKIN[2]!, '#15110e')}
      <rect x="140" y="250" width="520" height="150" rx="22" fill="#fff" opacity=".95"/>
      <rect x="180" y="290" width="200" height="14" rx="7" fill="#1b2430"/><rect x="180" y="322" width="320" height="10" rx="5" fill="#9aa8b4"/><rect x="180" y="344" width="260" height="10" rx="5" fill="#9aa8b4"/>
      <circle cx="590" cy="325" r="34" fill="#3da56b"/><path d="M572 326l14 14 26-30" stroke="#fff" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  } else if (kind === 'learn') {
    body = `
      <circle cx="400" cy="360" r="120" fill="#ffe27a"/><circle cx="400" cy="360" r="170" fill="#ffe27a" opacity=".25"/>
      <rect x="372" y="470" width="56" height="44" rx="10" fill="#c9a13a"/>
      <path d="M130 760q270-150 540 0v220q-270-120-540 0z" fill="#fff"/>
      <path d="M400 700v300" stroke="#c7d2da" stroke-width="6"/>
      <path d="M170 790q230-110 230-10v190q0-100-230 0z" fill="#eef3f6"/>
      <rect x="196" y="820" width="150" height="10" rx="5" fill="#9aa8b4"/><rect x="196" y="846" width="120" height="10" rx="5" fill="#9aa8b4"/><rect x="196" y="872" width="140" height="10" rx="5" fill="#9aa8b4"/>
      <rect x="450" y="820" width="150" height="10" rx="5" fill="#9aa8b4"/><rect x="450" y="846" width="120" height="10" rx="5" fill="#9aa8b4"/>
      <circle cx="170" cy="250" r="14" fill="#fff" opacity=".7"/><circle cx="640" cy="200" r="22" fill="#fff" opacity=".5"/><circle cx="600" cy="520" r="10" fill="#fff" opacity=".7"/>`;
  } else {
    body = `
      <rect x="0" y="900" width="${W}" height="300" fill="rgba(0,0,0,0.22)"/>
      <rect x="150" y="700" width="90" height="200" rx="14" fill="#fff" opacity=".85"/>
      <rect x="270" y="600" width="90" height="300" rx="14" fill="#fff" opacity=".9"/>
      <rect x="390" y="480" width="90" height="420" rx="14" fill="#ffe27a"/>
      <rect x="510" y="340" width="90" height="560" rx="14" fill="#fff"/>
      <path d="M170 640L310 540l120-120 160-120" stroke="#fff" stroke-width="14" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M560 290l50 8-16 48z" fill="#fff"/>
      ${person(150, 560, 0.6, '#2d5bd8', SKIN[1]!, '#1f1a17')}`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#g)"/>
    <circle cx="660" cy="170" r="190" fill="#fff" opacity=".10"/><circle cx="90" cy="980" r="240" fill="#000" opacity=".08"/>
    ${body}
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
