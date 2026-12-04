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
      `Proponi ${opts.count} idee di uscite social (video verticali da 20-40 secondi con testo del post), in ${languageName(s.language)}.`,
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

export function masterPrompt(s: SeriesBrief, post: { title: string; angle: string }, context: string, opts: { stockVideo?: boolean } = {}): { system: string; user: string } {
  return {
    system:
      `Sei un autore di short video virali per Reels, TikTok, Shorts e LinkedIn: scrivi per chi scorre col pollice, non per chi segue una lezione. ${languageDirective(s.language)}`,
    user: [
      brief(s),
      `Uscita: ${post.title}`,
      post.angle ? `Taglio: ${post.angle}` : '',
      '',
      `Scrivi il copione di un video verticale di 20-40 secondi in ${languageName(s.language)}: una voce che parla diretta a chi guarda (dai del tu), sopra immagini che cambiano ogni 2-4 secondi.`,
      'NON è una lezione: niente introduzioni («in questo video», «oggi parliamo di», «ciao a tutti»), niente elenchi scolastici, niente riassunti finali.',
      'Arco: GANCIO (interrompe lo scorrimento: contraddizione, errore che fanno tutti, domanda scomoda, numero sorprendente) → TENSIONE (perché è un problema per chi guarda) → SVOLTA (l\u2019idea che cambia la prospettiva) → 2-3 PUNTI RAPIDI e concreti → CHIUSURA con un invito all\u2019azione naturale.',
      '- "hook": il gancio, massimo 9 parole, fortissimo. È anche la prima battuta parlata.',
      '- "scenes": 5-8 battute. Per ognuna:',
      '  - "text": ciò che dice la voce, UNA frase breve e parlata (5-15 parole). La prima battuta è esattamente il gancio.',
      '  - "onScreen": la frase forte a schermo, 2-5 parole MAIUSCOLE che aggiungono qualcosa al parlato (un numero, un contrasto, «STOP», la parola chiave); può essere vuota in al massimo due battute.',
      '  - "emphasis": 1-2 parole prese ESATTAMENTE dal "text", quelle da colorare nei sottotitoli.',
      '  - "visual": cosa si vede, in una frase concreta (persone, azioni, luoghi), senza testo scritto nell\u2019immagine.',
      ...(opts.stockVideo
        ? [
            '  - "media": "stock" se la scena si può filmare nella realtà (persone al lavoro, mani, ufficio, città, oggetti), "illustration" se è un concetto astratto.',
            '  - "stockQuery": per le battute "stock", 2-5 parole in INGLESE per cercare lo spezzone video (es. "frustrated employee laptop"); altrimenti vuoto.',
          ]
        : ['  - "media": sempre "illustration"; "stockQuery": vuoto.']),
      '- "cta": l\u2019invito finale, massimo 10 parole, detto nell\u2019ultima battuta (es. «Salvalo per il prossimo onboarding»).',
      'In tutto 55-100 parole parlate. Ritmo serrato: frasi corte, verbi forti, zero riempitivi.',
      RULES_COMMON,
      '',
      context ? `Materiale di riferimento:\n${context}` : '',
    ]
      .filter((x) => x !== '')
      .join('\n'),
  };
}

/**
 * Tormentone: problemi brevi di chi guarda, ognuno «risolto» dallo stesso urlo del brand, poi la risposta e l'urlo
 * finale. L'urlo è scelto qui (nome del brand o del prodotto) e non lo inventa il modello.
 */
export function jinglePrompt(s: SeriesBrief, post: { title: string; angle: string }, context: string, opts: { shout: string }): { system: string; user: string } {
  return {
    system:
      `Sei un autore di jingle e tormentoni pubblicitari per Reels, TikTok e Shorts, nello stile di un presentatore televisivo trascinante. ${languageDirective(s.language)}`,
    user: [
      brief(s),
      `Uscita: ${post.title}`,
      post.angle ? `Taglio: ${post.angle}` : '',
      `Urlo del tormentone (è fisso, non cambiarlo): «${opts.shout}»`,
      '',
      `Scrivi un tormentone di 15-25 secondi in ${languageName(s.language)}. Struttura a botta e risposta: un problema concreto di chi guarda, poi l'urlo; un altro problema, l'urlo; e così via. Alla fine una risposta breve su cosa ottiene chi lo usa, e l'urlo finale.`,
      '- "hook": la prima domanda-problema, massimo 7 parole. È anche il testo del primo problema.',
      '- "problems": 3 problemi (al massimo 4), uno per battuta. Per ognuno:',
      '  - "text": una domanda o esclamazione parlata, diretta (dai del tu), 4-10 parole, che finisce con «?!» o «!». Il primo è il gancio.',
      '  - "onScreen": 2-4 parole MAIUSCOLE da mostrare in alto (la parola chiave del problema).',
      '  - "emphasis": 1-2 parole prese ESATTAMENTE dal "text".',
      '  - "visual": la scena del problema, concreta (persone, oggetti, luoghi), senza testo scritto.',
      '- "payoff": 1-2 battute brevi dopo l\u2019ultimo problema: cosa fa per te, con ritmo («Carichi, generi, fatto!»). Stessi campi dei problemi, 4-14 parole ciascuna.',
      '- "spoken": come la voce deve pronunciare l\u2019urlo, scritto come si legge in italiano (es. «K.Coach» → «Kei Coach»). Se si legge già bene, ripetilo uguale.',
      '- "cta": invito finale breve (massimo 6 parole) mostrato nella chiusura, es. «Carichi. Clicchi. Fatto.».',
      '- "ctaButton": testo del pulsante, massimo 4 parole con una freccia finale, es. «Provalo ora →».',
      'NON ripetere l\u2019urlo dentro i testi: lo aggiunge il montaggio dopo ogni battuta. Niente introduzioni, niente spiegazioni lunghe.',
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
