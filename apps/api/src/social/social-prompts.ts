import { SOCIAL_CHANNELS, type SocialChannel, type SocialMaster } from '@scorm/contracts';
import { languageDirective, languageName } from '../generation/prompts.js';

/** Dati del filone che servono a ogni prompt. */
export interface SeriesBrief {
  title: string;
  objective: string;
  audience: string;
  tone: string;
  language: string;
}

const brief = (s: SeriesBrief): string =>
  [
    `Filone editoriale: ${s.title}`,
    s.objective ? `Obiettivo del filone: ${s.objective}` : '',
    s.audience ? `Pubblico: ${s.audience}` : '',
    s.tone ? `Tono: ${s.tone}` : '',
  ]
    .filter(Boolean)
    .join('\n');

const RULES_COMMON =
  'Usa solo fatti presenti nel materiale fornito: niente numeri, nomi o promesse inventate. ' +
  'Frasi brevi, concrete, parlate. Nessun gergo inutile. Nessuna emoji nel parlato.';

export function ideasPrompt(s: SeriesBrief, opts: { count: number; existing: string[]; context: string; focus?: string }): { system: string; user: string } {
  return {
    system: `Sei un social media editor esperto di contenuti formativi brevi. ${languageDirective(s.language)}`,
    user: [
      brief(s),
      opts.focus ? `Spunto richiesto: ${opts.focus}` : '',
      opts.existing.length ? `Uscite già fatte (non ripeterle):\n- ${opts.existing.join('\n- ')}` : '',
      '',
      `Proponi ${opts.count} idee di uscite social (video brevi da 30-55 secondi con testo del post), in ${languageName(s.language)}.`,
      'Ogni idea: "title" (titolo di lavoro, max 80 caratteri) e "angle" (1-2 frasi: il taglio, il gancio e cosa impara chi guarda).',
      'Varia i formati: un errore comune, un consiglio pratico, un mito da sfatare, una domanda, un caso concreto, un dato del materiale.',
      RULES_COMMON,
      '',
      opts.context ? `Materiale di riferimento:\n${opts.context}` : 'Nessun materiale: resta su indicazioni generali e prudenti.',
    ]
      .filter((x) => x !== '')
      .join('\n'),
  };
}

export function masterPrompt(s: SeriesBrief, post: { title: string; angle: string }, context: string): { system: string; user: string } {
  return {
    system: `Sei uno sceneggiatore di video brevi per i social (Reels, TikTok, Shorts, LinkedIn). ${languageDirective(s.language)}`,
    user: [
      brief(s),
      `Uscita: ${post.title}`,
      post.angle ? `Taglio: ${post.angle}` : '',
      '',
      `Scrivi il MASTER di un video di 30-55 secondi in ${languageName(s.language)}, con una voce fuoricampo e un'illustrazione per scena.`,
      '- "hook": la prima frase, che ferma lo scorrimento entro 2 secondi (domanda, contrasto, errore comune). Massimo 12 parole.',
      '- "scenes": 4-7 scene. "text" è ciò che dice la voce (1-2 frasi, 10-25 parole); la PRIMA scena inizia esattamente con il gancio. ' +
        '"visual" descrive in una frase cosa mostra l\u2019illustrazione (soggetto, azione, ambiente), senza testi scritti.',
      '- "cta": la chiusura con un invito all\u2019azione (detta nell\u2019ultima scena), massimo 15 parole.',
      'In tutto 75-130 parole parlate. Ritmo veloce: una idea per scena.',
      RULES_COMMON,
      '',
      context ? `Materiale di riferimento:\n${context}` : '',
    ]
      .filter((x) => x !== '')
      .join('\n'),
  };
}

export function copiesPrompt(s: SeriesBrief, post: { title: string }, master: SocialMaster, channels: SocialChannel[]): { system: string; user: string } {
  const rules = channels
    .map((c) => {
      const r = SOCIAL_CHANNELS[c];
      return [
        `### ${c} (${r.label})`,
        r.guide,
        `Testo max ${r.textMax} caratteri (hashtag compresi)${r.foldAt ? `; il gancio deve stare nei primi ${r.foldAt} caratteri` : ''}.`,
        r.titleMax ? `"title" obbligatorio, max ${r.titleMax} caratteri.` : '"title" vuoto.',
        `Hashtag: ${r.hashtags.min}-${r.hashtags.max}, senza #, pertinenti.`,
        r.firstComment ? '"firstComment": 1-2 frasi da pubblicare come primo commento (invito ad approfondire).' : '"firstComment" vuoto.',
      ].join('\n');
    })
    .join('\n\n');
  const spoken = master.scenes.map((x) => x.text).join(' ');
  return {
    system: `Sei un copywriter social. ${languageDirective(s.language)}`,
    user: [
      brief(s),
      `Uscita: ${post.title}`,
      `Copione del video: ${spoken}`,
      master.cta ? `Invito all'azione: ${master.cta}` : '',
      '',
      `Scrivi i testi dei post in ${languageName(s.language)}, uno per canale, nativi per ogni piattaforma (non lo stesso testo ripetuto).`,
      rules,
      'Restituisci { "copies": { "<canale>": { "title", "text", "hashtags", "firstComment" } } } con SOLO i canali elencati.',
      RULES_COMMON,
    ]
      .filter((x) => x !== '')
      .join('\n'),
  };
}
