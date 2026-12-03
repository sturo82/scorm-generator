import { plannedLessonCount, plannedModuleCount, type Brief, type BrandVoice } from '@scorm/contracts';
import type { RetrievedChunk } from '../knowledge/retrieval.service.js';

/**
 * Costruzione dei prompt per la generazione AI (Requisito 4). I prompt sono a
 * livelli: regole di dominio (system) + tono di brand + brief + contesto RAG.
 * Il tono di brand ha precedenza sul tono del brief (Requisito 7.4).
 */

/** Nome leggibile della lingua da un codice ISO (per istruzioni ai prompt). */
const LANGUAGE_NAMES: Record<string, string> = {
  it: 'italiano',
  en: 'inglese',
  es: 'spagnolo',
  fr: 'francese',
  de: 'tedesco',
};

export function languageName(code: string): string {
  const key = (code || '').slice(0, 2).toLowerCase();
  return LANGUAGE_NAMES[key] ?? code;
}

/**
 * Istruzione imperativa sulla lingua di output, da anteporre a OGNI prompt di
 * generazione. Forza la lingua del corso a prescindere dalla lingua del brief,
 * delle fonti (knowledge) o degli input dell'utente: titoli, testi, descrizioni
 * dei media (alt/placeholderPrompt) e qualsiasi contenuto DEVONO essere in questa
 * lingua.
 */
export function languageDirective(code: string): string {
  const name = languageName(code);
  return (
    `LINGUA DI OUTPUT OBBLIGATORIA: ${name} (${code}). ` +
    `Genera TUTTO il contenuto esclusivamente in ${name}: titoli, testi, elenchi, feedback, ` +
    `e anche le descrizioni dei media (alt e placeholderPrompt). Questo vale ANCHE se il brief, ` +
    `gli obiettivi o le fonti di riferimento sono in un'altra lingua: traduci/adatta in ${name}. ` +
    `Non mischiare lingue.`
  );
}

const SYSTEM_BASE =
  'Sei un instructional designer esperto e un divulgatore. Il tuo compito è INSEGNARE in ' +
  'profondità, non elencare obiettivi. Principi didattici da rispettare sempre: ' +
  '(1) PRIMA spiega il concetto in modo completo e autosufficiente — definizioni chiare, ' +
  'il "perché" oltre al "cosa", meccanismi, contesto, terminologia; ' +
  '(2) POI consolida con esempi concreti, casi reali e analogie; ' +
  '(3) SOLO ALLA FINE proponi interazioni o verifiche. ' +
  'Il contenuto testuale deve essere sostanzioso e discorsivo: paragrafi veri che spiegano, ' +
  'non frasi-slogan o semplici elenchi di "cosa imparerai". Chi legge deve poter imparare ' +
  "l'argomento dal testo stesso, anche senza fonti esterne. " +
  'Rispetta rigorosamente lo schema di output richiesto. Non inventare fatti: usa il ' +
  'contesto fornito quando disponibile e cita le fonti; se il contesto è assente, basati su ' +
  'conoscenza di dominio accurata.';

/**
 * Limiti di lunghezza dei testi inseriti dal cliente quando entrano in un prompt. Tengono limitato
 * l'ingresso di ogni chiamata AI, che fa parte del caso peggiore su cui sono prezzati i pacchetti.
 * Sono ampi: un brief normale non li raggiunge.
 */
export const PROMPT_LIMITS = {
  title: 300,
  item: 300,
  items: 15,
  audience: 1000,
  focus: 2000,
  tone: 500,
  instruction: 1000,
  assessmentFocus: 6000,
} as const;

/** Tronca un testo alla lunghezza massima (con "…" se tagliato). */
export function clip(text: string | undefined, max: number): string {
  if (!text) return '';
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** Tronca un elenco di testi: al massimo `PROMPT_LIMITS.items` voci, ciascuna entro `max`. */
function clipList(items: readonly string[] | undefined, max: number = PROMPT_LIMITS.item): string[] {
  return (items ?? []).slice(0, PROMPT_LIMITS.items).map((i) => clip(i, max));
}

export function systemPrompt(voice?: BrandVoice): string {
  if (!voice) return SYSTEM_BASE;
  const parts = [SYSTEM_BASE, `Tono di voce del brand: ${clip(voice.tone, PROMPT_LIMITS.tone)}.`];
  if (voice.dosAndDonts && voice.dosAndDonts.length > 0) {
    parts.push(`Regole di stile: ${clipList(voice.dosAndDonts).join('; ')}.`);
  }
  return parts.join(' ');
}

/** Formatta il contesto RAG con riferimenti numerati alle fonti. */
export function formatContext(chunks: RetrievedChunk[]): string {
  if (chunks.length === 0) return '';
  const lines = chunks.map((c, i) => {
    const src = c.citation.section
      ? `${c.citation.documentName} — ${c.citation.section}`
      : c.citation.documentName;
    return `[${i + 1}] (${src})\n${c.text}`;
  });
  return `Contesto di riferimento (knowledge base):\n${lines.join('\n\n')}`;
}

/** Prompt per generare l'outline del corso dal brief (fase 1, Requisito 4.1). */
export function outlinePrompt(input: Brief, context: string): string {
  const brief: Brief = {
    ...input,
    title: clip(input.title, PROMPT_LIMITS.title),
    learningObjectives: clipList(input.learningObjectives),
    targetAudience: clip(input.targetAudience, PROMPT_LIMITS.audience),
    tone: input.tone === undefined ? undefined : clip(input.tone, PROMPT_LIMITS.tone),
    courseFocus: input.courseFocus === undefined ? undefined : clip(input.courseFocus, PROMPT_LIMITS.focus),
    suggestedLessons: clipList(input.suggestedLessons, PROMPT_LIMITS.title),
    constraints: clipList(input.constraints),
  };
  const parts = [
    languageDirective(brief.language),
    'Genera la struttura (outline) di un corso e-learning basato sul brief seguente.',
    `Titolo: ${brief.title}`,
    `Obiettivi di apprendimento: ${brief.learningObjectives.join('; ')}`,
    `Pubblico: ${brief.targetAudience}`,
    `Livello: ${brief.level}`,
    `Durata stimata: ${brief.estimatedDurationMinutes} minuti`,
    `Lingua: ${brief.language}`,
    // TAGLIO/SCOPE: vincolo forte sull'angolazione del corso. Tiene l'outline
    // dentro l'obiettivo reale per il pubblico, non solo pertinente al titolo.
    brief.courseFocus
      ? `TAGLIO DEL CORSO (vincolo forte): ${brief.courseFocus}. Ogni modulo e lezione deve servire ` +
        'questo taglio e questo pubblico. ESCLUDI argomenti che, pur attinenti al titolo, escono da ' +
        'questo taglio (es. fondamenti teorici/interni del dominio quando il taglio è pratico-applicativo): ' +
        'includili solo se strettamente indispensabili all\'obiettivo. In caso di dubbio, scegli la ' +
        'prospettiva d\'uso del pubblico, non quella teorica.'
      : '',
    // Numero di lezioni e moduli fissato dal piano del corso (è il preventivo): l'AI non ne aggiunge.
    `NUMERO DI LEZIONI (vincolante): esattamente ${plannedLessonCount(brief)} lezioni in TOTALE, organizzate in ` +
      `al massimo ${plannedModuleCount(plannedLessonCount(brief))} moduli. Non aggiungere lezioni oltre questo numero.`,
    // Lezioni suggerite dall'anteprima approvata: sono la STRUTTURA DI PARTENZA.
    // Il modello deve rispettarne l'impianto e la progressione, rifinendo titoli
    // e raggruppamento in moduli senza stravolgere né omettere i temi previsti.
    (brief.suggestedLessons?.length ?? 0) > 0
      ? 'Struttura di partenza (lezioni previste, approvate dall\'autore): ' +
        `${brief.suggestedLessons!.map((l, i) => `${i + 1}) ${l}`).join('; ')}. ` +
        'Rispetta questo impianto e questi temi — puoi raggrupparli in moduli, ' +
        'affinare i titoli, ma NON aggiungere lezioni, NON eliminare i temi previsti e NON cambiarne la ' +
        'progressione: una lezione per ogni tema previsto, nello stesso ordine.'
      : '',
    brief.requestedAssessments.length > 0
      ? `Test richiesti: ${brief.requestedAssessments.join(', ')}`
      : '',
    brief.constraints.length > 0 ? `Vincoli: ${brief.constraints.join('; ')}` : '',
    // FORMATO PER-LEZIONE: ogni lezione dell'outline porta un campo "format"
    // (pillola | video_first | standard). Se il brief forza un formato globale,
    // tutte le lezioni ricevono quello; altrimenti l'LLM consiglia il formato
    // più adatto lezione per lezione secondo la natura del contenuto.
    brief.format === 'pillole'
      ? 'FORMATO FORZATO: PILLOLE. Imposta "format": "pillola" su OGNI lezione. Ogni pillola è una ' +
        'micro-lezione (2-4 min) su UN singolo concetto: hook video breve, spiegazione sintetica, una ' +
        'verifica rapida, takeaway. Progetta lezioni brevi e focalizzate, non teoriche e ampie.'
      : brief.format === 'pillole_interattive'
      ? 'FORMATO FORZATO: PILLOLE INTERATTIVE. Imposta "format": "pillola_interattiva" su OGNI lezione. ' +
        'Ogni lezione è un libro-game: una SITUAZIONE concreta in cui l\'utente sceglie e, per vie diverse, ' +
        'risolve o meno il problema. Progetta situazioni decisionali focalizzate, non teoria estesa.'
      : brief.format === 'video_first' || brief.videoFirst
        ? 'FORMATO FORZATO: VIDEO-FIRST. Imposta "format": "video_first" su OGNI lezione: ciascuna è ' +
          'incentrata su un video portante con capitoli, verifiche intermedie e quiz affiancati.'
        : [
            'FORMATO PER-LEZIONE (consiglia tu): imposta il campo "format" di OGNI lezione al valore più ' +
              'adatto alla sua natura didattica, scegliendo tra:',
            '  - "pillola": concetto singolo e pratico, "sapere fare subito", ripasso veloce o consiglio ' +
              'operativo (micro-lezione 2-4 min con mini-video di aggancio);',
            '  - "pillola_interattiva": una SITUAZIONE DECISIONALE ("cosa faresti?") in cui l\'utente sceglie e, ' +
              'per vie diverse, risolve o meno il problema (libro-game a scene con mini-video). Ideale per casi ' +
              'pratici, dilemmi, procedure con errori tipici da evitare;',
            '  - "video_first": argomento articolato che beneficia di una dimostrazione/screencast/caso ' +
              'reale guidato passo-passo (lezione 8-15 min con video portante);',
            '  - "standard": teoria, definizioni, normative, checklist, contenuto da studiare anche senza ' +
              'audio/video (testo + immagini + interazioni).',
            'Usa un MIX equilibrato e coerente con la progressione: non forzare tutto a un unico formato. ' +
              'In dubbio, scegli "standard".',
            // Preferenza di DEFAULT indicata dall'autore nell'onboarding: è un
            // orientamento, non un obbligo; se una lezione è chiaramente di altra
            // natura, scegli il formato più adatto.
            brief.lessonFormatDefault
              ? `L'autore ha scelto come formato il "${brief.lessonFormatDefault}": usalo per TUTTE le ` +
                'lezioni per cui non è indicata un\'eccezione.'
              : '',
            // Eccezioni per TITOLO: formato richiesto esplicitamente dall'autore
            // per specifiche lezioni suggerite. Vanno rispettate quando il titolo
            // della lezione dell'outline corrisponde a quello indicato.
            Object.keys(brief.lessonFormatHints ?? {}).length > 0
              ? 'ECCEZIONI richieste dall\'autore (formato per titolo di lezione): ' +
                Object.entries(brief.lessonFormatHints)
                  .map(([title, fmt]) => `«${title}» → ${fmt}`)
                  .join('; ') +
                '. Applica questi formati alle lezioni il cui titolo corrisponde (anche se rifinisci il titolo).'
              : '',
          ]
            .filter((s) => s !== '')
            .join('\n'),
    '',
    'Organizza il corso con una progressione didattica reale: dai fondamenti e dalle ' +
      'definizioni verso i concetti avanzati e l\'applicazione pratica. Le prime lezioni ' +
      'costruiscono le basi, le successive approfondiscono e applicano. Ogni lezione deve ' +
      'coprire un concetto insegnabile in modo autosufficiente (non solo un titolo-argomento). ' +
      'Per ogni lezione indica obiettivi specifici e i tipi di interazione suggeriti per la ' +
      'fase di verifica. Imposta hasIntermediateAssessment e hasFinalAssessment secondo i test ' +
      'richiesti: i test valutano DOPO che il contenuto è stato insegnato.',
    context,
  ];
  return parts.filter((p) => p !== '').join('\n');
}

/**
 * Prompt per una lezione VIDEO-FIRST: il video è il protagonista, affiancato da
 * elementi dinamici e quiz (stile "micro-learning" video + attività laterali).
 * Il video è SEMPRE un segnaposto vuoto (l'autore caricherà il file).
 */
export function lessonVideoFirstPrompt(input: {
  courseTitle: string;
  moduleTitle: string;
  lessonTitle: string;
  objectives: string[];
  language: string;
  context: string;
  toneInstruction?: string;
  /** Taglio/scope del corso: vincola la lezione a restare dentro l'angolazione. */
  courseFocus?: string;
}): string {
  const parts = [
    languageDirective(input.language),
    `Genera i contenuti di una lezione VIDEO-FIRST (incentrata su un video), in ${languageName(input.language)}.`,
    `Corso: ${input.courseTitle}`,
    `Modulo: ${input.moduleTitle}`,
    `Lezione: ${input.lessonTitle}`,
    input.objectives.length > 0 ? `Obiettivi: ${input.objectives.join('; ')}` : '',
    input.courseFocus
      ? `TAGLIO DEL CORSO (vincolo): ${input.courseFocus}. Tratta il contenuto SOLO da questa ` +
        'angolazione e per questo pubblico; non deviare verso aspetti fuori taglio.'
      : '',
    input.toneInstruction ? `Indicazione aggiuntiva: ${input.toneInstruction}` : '',
    '',
    'La lezione VIDEO-FIRST (deep dive, 8-15 min) ruota attorno a UN video PORTANTE che scompone un ' +
      'argomento articolato, con contenuto a lato organizzato per CAPITOLI e verifiche INTERMEDIE ' +
      '(non solo a fine lezione). Il video è UNO solo e lungo: è un segnaposto che l\'autore riempirà ' +
      '(screencast/presentazione/dimostrazione). NON va prodotto come cartoon. Produci i block in questo ordine:',
    '1) UN block "video_checkpoint" come PRIMO block: payload { video: { kind: "video", ' +
      `alt: "<descrizione del video in ${languageName(input.language)}>", placeholderPrompt: "<cosa mostra il video portante>" }, ` +
      'checkpoints: [], transcript: [], transcriptStatus: "none", ' +
      'sections: [ { id: "<slug>", title: "<titolo tab>", content: { format: "html", html: "<p>…</p>" } }, … ] }. ' +
      'NON inventare storageKey/URL: il video è un segnaposto vuoto. Lascia transcript VUOTO (generata dal file). ' +
      'POPOLA "sections" come i CAPITOLI della lezione, affiancati al video (stile Brain Bites), in questo schema: ' +
      '(a) "Introduzione & contesto" (1 min: dove siamo nel percorso e perché conta); ' +
      '(b) "Capitolo A — Teoria / modello mentale"; (c) "Capitolo B — Dimostrazione / esempio reale"; ' +
      '(d) "Capitolo C — Errori da evitare / eccezioni"; (e) "Conclusione & collegamento" (sintesi + aggancio alla lezione dopo). ' +
      'Ogni section ha un title breve e content in HTML semplice (<p>, <ul><li>, <strong>), 80-150 parole.',
    '2) Un block "rich_text" BREVE (60-120 parole) subito dopo: introduce il video, ne dichiara gli obiettivi e ' +
      'sintetizza i punti chiave in un elenco puntato.',
    '3) VERIFICHE INTERMEDIE (retrieval distribuito, TRA i capitoli, non solo a fine): inserisci 1-2 micro-interazioni ' +
      'LEGGERE che fanno riflettere su un capitolo appena visto, tra gli elementi a lato — es. una "flashcard" ' +
      '(concetto da ricordare dopo il Capitolo A) o un "click_reveal" (una domanda-aggancio che rivela la risposta). ' +
      'Tienile leggere: servono a consolidare, non sono il test finale.',
    '4) ELEMENTI DINAMICI di approfondimento affiancati al video: 1-2 tra "accordion_tabs" (dettagli secondari), ' +
      '"timeline" (fasi/procedura mostrata), "flashcard" (termini chiave). Rinforzano il contenuto dei capitoli.',
    '5) VERIFICA FINALE: 1-2 block interattivi valutativi coerenti col video ("dragdrop_match", "dragdrop_order", ' +
      '"sorting_categories" o "branching_scenario"). Verificano quanto mostrato; non introdurre concetti nuovi.',
    '',
    `Regole media: le immagini eventuali sono placeholder (alt + placeholderPrompt in ${languageName(input.language)}), ` +
      'MAI URL reali. Il testo resta comprensibile anche senza il video, ma è pensato per accompagnarlo.',
    input.context,
  ];
  return parts.filter((p) => p !== '').join('\n');
}

/**
 * Prompt per una "pillola" (micro-learning / fast track): genera una SEQUENZA
 * di block piatti con la struttura didattica Hook → Core → (micro-richiamo) →
 * Checkpoint → Takeaway. Mix a BASSO COSTO: UN solo mini-video (code-to-video)
 * per l'Hook, il resto testo+immagini e interattivi leggeri. Un solo concetto.
 * Richiamo attivo distribuito: un micro-richiamo nel mezzo, oltre al checkpoint.
 */
export function lessonPillolePrompt(input: {
  courseTitle: string;
  moduleTitle: string;
  lessonTitle: string;
  objectives: string[];
  language: string;
  context: string;
  toneInstruction?: string;
  courseFocus?: string;
}): string {
  const lang = languageName(input.language);
  const parts = [
    languageDirective(input.language),
    `Genera UNA "pillola" in ${lang}: un VIDEO-LEZIONE illustrato (cartoon) di 3-5 minuti su UN SOLO argomento, `
      + 'che spiega il tema per intero, con accanto un breve takeaway e una verifica leggera.',
    `Corso: ${input.courseTitle}`,
    `Modulo: ${input.moduleTitle}`,
    `Pillola (lezione): ${input.lessonTitle}`,
    input.objectives.length > 0 ? `Obiettivi: ${input.objectives.join('; ')}` : '',
    input.courseFocus
      ? `TAGLIO DEL CORSO (vincolo): ${input.courseFocus}. Resta in questa angolazione.`
      : '',
    input.toneInstruction ? `Indicazione aggiuntiva: ${input.toneInstruction}` : '',
    '',
    'La pillola È UN VIDEO-LEZIONE: un unico video cartoon (explainer illustrato) che spiega da solo '
      + 'l\'intero argomento, della durata di qualche minuto. NON è un hook breve + testo: è il video a '
      + 'fare la lezione, dall\'inizio alla fine. Resta su UN SOLO argomento, ma trattalo per intero.',
    '',
    'STRUTTURA OBBLIGATORIA (in questo ordine):',
    '',
    '1) VIDEO-LEZIONE — UN block "video_checkpoint" come PRIMO e PRINCIPALE block. È il video cartoon '
      + '(code-to-video) che insegna l\'argomento completo (introduzione, spiegazione col "perché", esempi '
      + 'concreti/casi d\'uso aziendali, chiusura col punto chiave). Payload: '
      + `{ video: { kind: "video", alt: "<descrizione breve in ${lang}>", placeholderPrompt: "<STORYBOARD ESTESO del video-lezione: l'ARGOMENTO completo da spiegare, il protagonista/contesto aziendale coerente, i passaggi logici dall'introduzione alla conclusione, in ${lang}. Descrivi COSA deve insegnare il video, non una singola scena: sarà sviluppato in più scene.>" }, checkpoints: [], sections: [] }. `
      + 'NON inventare storageKey/URL: il video è un SEGNAPOSTO che verrà prodotto a parte dallo storyboard. '
      + 'Lascia sections e checkpoints VUOTI. Lo storyboard deve essere RICCO e descrivere l\'intera lezione, '
      + 'perché da esso verrà generato un copione narrato di 3-5 minuti con più scene illustrate.',
    '',
    '2) TAKEAWAY — UN block "rich_text" BREVE (40-70 parole): il concetto chiave da ricordare dopo il video, '
      + 'con 1-3 bullet "da portare a casa". È l\'unico contenuto testuale, a corredo del video.',
    '',
    '3) CHECKPOINT (opzionale ma consigliato) — UN block interattivo LEGGERO di verifica, a scelta tra '
      + '"flashcard" (2-3 card domanda/risposta) oppure "dragdrop_match" semplice (2-3 abbinamenti). '
      + 'Verifica ciò che il video ha spiegato; NON introdurre nozioni nuove.',
    '',
    'REGOLE:',
    `- Scrivi TUTTO in ${lang} (testi, alt, placeholderPrompt, domande/risposte).`,
    '- Il PRIMO block è SEMPRE il video_checkpoint (il video-lezione). Poi il takeaway, poi al più un checkpoint leggero.',
    '- UN SOLO block video: è la lezione. NON generare altri video.',
    '- Lo storyboard (placeholderPrompt del video) descrive l\'INTERA lezione da insegnare, non una singola scena: '
      + 'è il materiale da cui si genera il copione multi-scena. Più è completo e concreto, migliore è il video.',
    '- I media sono SEMPRE segnaposto descrittivi (alt + placeholderPrompt), MAI URL o storageKey reali.',
    '- Tono professionale ed enterprise, chiaro e concreto, per un pubblico aziendale adulto.',
    '',
    input.context,
  ];
  return parts.filter((p) => p !== '').join('\n');
}

/**
 * Prompt per una "pillola INTERATTIVA" (libro-game): genera UN block
 * branching_scenario che rappresenta un mini-percorso a scene con scelte che,
 * per vie diverse, portano alla RISOLUZIONE o meno di una situazione concreta.
 * Ogni scena ha un mini-video (cartoon, segnaposto: lo storyboard va in
 * placeholderPrompt); le scene di verifica hanno scelte valutate (score +
 * feedback) che diramano verso scene/esiti. Struttura teach → quiz → esiti.
 */
export function lessonPillolaInterattivaPrompt(input: {
  courseTitle: string;
  moduleTitle: string;
  lessonTitle: string;
  objectives: string[];
  language: string;
  context: string;
  toneInstruction?: string;
  courseFocus?: string;
}): string {
  const lang = languageName(input.language);
  const parts = [
    languageDirective(input.language),
    `Genera UNA "pillola INTERATTIVA" in ${lang}: un LIBRO-GAME a mini-video su una situazione concreta di lavoro, ` +
      'in cui OGNI scelta dell\'utente cambia davvero come prosegue la storia e come finisce.',
    `Corso: ${input.courseTitle}`,
    `Modulo: ${input.moduleTitle}`,
    `Pillola (lezione): ${input.lessonTitle}`,
    input.objectives.length > 0 ? `Obiettivi: ${input.objectives.join('; ')}` : '',
    input.courseFocus
      ? `TAGLIO DEL CORSO (vincolo): ${input.courseFocus}. Resta in questa angolazione.`
      : '',
    input.toneInstruction ? `Indicazione aggiuntiva: ${input.toneInstruction}` : '',
    '',
    'COS\'È: l\'utente è il protagonista di una situazione reale (un cliente arrabbiato, un incidente, una richiesta ' +
      'sospetta, un collega in difficoltà…). A ogni bivio sceglie cosa FARE; la scena successiva gli mostra la ' +
      'CONSEGUENZA di quella scelta e lo mette davanti alla decisione seguente. Scelte diverse portano in situazioni ' +
      'diverse e a finali diversi. Non è una lezione con pulsanti «Continua».',
    '',
    'GRAFO DELLE SCENE (8-11 scene in tutto, MAI più di 12):',
    '1) La PRIMA scena presenta la situazione (chi, dove, che cosa sta succedendo) e pone SUBITO la prima decisione ' +
      'con 3 scelte. Nessuna scena di sola introduzione con «Continua».',
    '2) Ogni scelta porta a una scena DIVERSA che racconta che cosa è successo per effetto di quella scelta:',
    '   - la scelta migliore porta avanti verso la soluzione, con una nuova decisione più fine;',
    '   - la scelta parziale porta a un problema nuovo e a una decisione di recupero;',
    '   - la scelta sbagliata peggiora la situazione (crisi) e la decisione dopo è più difficile.',
    '3) Ogni percorso ha 2-3 decisioni prima del finale. I rami possono ricongiungersi SOLO verso la fine e solo se la ' +
      'storia resta coerente (es. un buon recupero riporta sulla strada giusta).',
    '4) Almeno 3 FINALI (scene con "choices": []): uno "positive" (situazione risolta bene), uno "partial" (salvata in ' +
      'extremis o risolta a metà) e uno "negative" (situazione compromessa). Si arriva al positivo solo scegliendo bene.',
    '5) MEMORIA DELLE SCELTE: almeno UNA scelta lascia un segno ("sets": ["<segno>"], es. "verificato", ' +
      '"cliente-rassicurato") e almeno UNA scelta più avanti dipende da quel segno ("requires" la fa comparire solo se ' +
      'il segno c\'è, "forbids" la nasconde se c\'è). Esempio: se all\'inizio non hai verificato, più tardi non puoi ' +
      '«mostrare il documento verificato». La situazione della scena deve rendere chiaro perché quell\'opzione c\'è o manca.',
    '',
    'OGNI SCENA ha:',
    '- "title": titolo breve (2-4 parole).',
    '- "situation": 1-2 frasi SEMPRE visibili sotto il video: dove sei e che cosa sta succedendo ADESSO (nei finali: ' +
      'com\'è andata a finire e perché, e la lezione da portarsi a casa).',
    '- "question": solo nelle scene con decisione, la domanda concreta della decisione (es. «Il cliente minaccia di ' +
      'andarsene. Cosa fai?»). Mai generica.',
    '- "narration": il COPIONE della voce del video, 40-70 parole, parlato e naturale (seconda persona, frasi brevi). ' +
      'Nelle scene raggiunte con una scelta APRE con la conseguenza di quella scelta («Hai risposto senza verificare: ' +
      'ora il cliente è furioso…»), poi descrive la situazione nuova e CHIUDE con la domanda della decisione. Nei finali ' +
      'racconta com\'è finita, perché, e la lezione da ricordare. Se più scelte portano alla stessa scena, la narration ' +
      'parte dalla situazione comune senza citare una scelta precisa.',
    '- "content": { "format": "html", "html": "<p>…stessa situazione…</p>" } (copia di situation, per compatibilità).',
    `- "media": { "kind": "video", "alt": "<descrizione breve della scena in ${lang}>", "placeholderPrompt": "<STORYBOARD ` +
      `del mini-cartoon: stesso protagonista, azione, ambientazione, emozione; 1 sola idea; in ${lang}>" }.`,
    '- "choices": 2-3 scelte (nelle decisioni) oppure [] (nei finali). Ogni scelta: "id", "label" (AZIONE concreta in ' +
      'prima persona, plausibile, mai ovvia o ridicola), "nextNodeId" (la scena della conseguenza), "score" (10 migliore, ' +
      '5 parziale, 0 sbagliata), "feedback" (UNA frase: che cosa provoca questa scelta), e se serve "sets"/"requires"/"forbids".',
    '- Nei finali: "outcome": "positive" | "partial" | "negative".',
    '',
    'Produci ESATTAMENTE UN block "branching_scenario" con payload:',
    '{ "startNodeId": "<id prima scena>", "scored": true, "pillole": true, "gateChoicesOnMedia": true, "nodes": [ … ] }',
    '',
    'REGOLE:',
    `- Scrivi TUTTO in ${lang}.`,
    '- Le scelte di una stessa scena hanno punteggi DIVERSI e portano a scene DIVERSE.',
    '- MAI "Continua", "Avanti", "Prosegui" come scelta.',
    '- Ogni nextNodeId punta a una scena esistente; ogni scena è raggiungibile dalla prima; startNodeId è la prima scena.',
    '- Il media di ogni scena è un VIDEO SEGNAPOSTO: NON inventare storageKey/URL.',
    '- Protagonista e ambientazione COERENTI in tutte le scene: è un\'unica storia.',
    '- Id brevi univoci (es. "inizio", "verifica-ok", "crisi", "recupero", "finale-ok", "finale-meta", "finale-ko"); i segni sono slug brevi.',
    '- Resta fedele alle fonti: situazioni e conseguenze riflettono ciò che il materiale insegna (procedure, norme, buone pratiche).',
    '',
    input.context,
  ];
  return parts.filter((p) => p !== '').join('\n');
}

/** Prompt per generare i Block (interazioni) di una lezione (Requisito 4.2). */
export function lessonContentPrompt(input: {
  courseTitle: string;
  moduleTitle: string;
  lessonTitle: string;
  objectives: string[];
  language: string;
  context: string;
  /** Istruzione di rigenerazione mirata (es. "tono più formale"). */
  toneInstruction?: string;
  /** Lezione incentrata su un video (segnaposto) con quiz/elementi dinamici. */
  videoFirst?: boolean;
  /** Taglio/scope del corso: vincola la lezione a restare dentro l'angolazione. */
  courseFocus?: string;
  /**
   * Formato della lezione: 'pillole' = pillola lineare; 'pillola_interattiva' =
   * libro-game (branching_scenario); 'video_first' = video portante; altrimenti
   * standard.
   */
  format?: 'completo' | 'video_first' | 'pillole' | 'pillola_interattiva';
  /** Tetto di immagini della lezione (limite rigido del pacchetto): il codice toglie quelle in più. */
  maxImages?: number;
}): string {
  input = {
    ...input,
    courseTitle: clip(input.courseTitle, PROMPT_LIMITS.title),
    moduleTitle: clip(input.moduleTitle, PROMPT_LIMITS.title),
    lessonTitle: clip(input.lessonTitle, PROMPT_LIMITS.title),
    objectives: clipList(input.objectives),
    courseFocus: input.courseFocus === undefined ? undefined : clip(input.courseFocus, PROMPT_LIMITS.focus),
    toneInstruction: input.toneInstruction === undefined ? undefined : clip(input.toneInstruction, PROMPT_LIMITS.instruction),
  };
  const cap = input.maxImages === undefined ? '' : imageCapRule(input.maxImages);
  if (input.format === 'pillola_interattiva') return [lessonPillolaInterattivaPrompt(input), cap].filter(Boolean).join('\n');
  if (input.format === 'pillole') return [lessonPillolePrompt(input), cap].filter(Boolean).join('\n');
  if (input.videoFirst || input.format === 'video_first') return [lessonVideoFirstPrompt(input), cap].filter(Boolean).join('\n');
  return [lessonStandardPrompt(input), cap].filter(Boolean).join('\n');
}

/** Regola sul numero di immagini: si sceglie dove l'immagine serve di più. */
function imageCapRule(max: number): string {
  return (
    `LIMITE IMMAGINI (vincolante): al massimo ${max} ${max === 1 ? 'immagine' : 'immagini'} in TUTTA la lezione, ` +
    'contando i media di testi, carousel, timeline, hotspot e scene. Mettile dove illustrano meglio i concetti ' +
    'chiave; dove non serve un\'immagine usa box evidenziati, elenchi o elementi interattivi. Le immagini oltre il ' +
    'limite verranno rimosse.'
  );
}

function lessonStandardPrompt(input: {
  courseTitle: string;
  moduleTitle: string;
  lessonTitle: string;
  objectives: string[];
  language: string;
  context: string;
  toneInstruction?: string;
  courseFocus?: string;
}): string {
  const parts = [
    languageDirective(input.language),
    `Genera i contenuti didattici completi per la lezione seguente, in ${languageName(input.language)}.`,
    `Corso: ${input.courseTitle}`,
    `Modulo: ${input.moduleTitle}`,
    `Lezione: ${input.lessonTitle}`,
    input.objectives.length > 0 ? `Obiettivi: ${input.objectives.join('; ')}` : '',
    input.courseFocus
      ? `TAGLIO DEL CORSO (vincolo): ${input.courseFocus}. Tratta il contenuto SOLO da questa ` +
        'angolazione e per questo pubblico; non deviare verso aspetti fuori taglio.'
      : '',
    input.toneInstruction ? `Indicazione aggiuntiva: ${input.toneInstruction}` : '',
    '',
    'FORMATO STANDARD (testuale & interattivo, self-paced): lettura + pratica attiva, pensato anche ' +
      'per lo studio SENZA audio/video (accessibilità). NIENTE VIDEO: non inserire block "video_checkpoint". ' +
      'La lezione deve essere VISIVA e scorrevole, NON un muro di testo: spezza il contenuto in più CONCETTI ' +
      'brevi, ciascuno con supporto grafico. Testi concisi (60-120 parole per block), elenchi puntati e ' +
      'grassetti strategici sui termini chiave.',
    '',
    'STRUTTURA DIDATTICA della lezione, in questo ordine:',
    '1) TESTO GUIDA a CONCETTI: alterna block "rich_text" BREVI (un concetto ciascuno) a elementi visivi. ' +
      'OGNI concetto ha un supporto visivo: un media immagine nel rich_text per i concetti chiave (entro il limite ' +
      'di immagini) oppure, per gli altri, box evidenziati, elenchi o schemi. Per l\'immagine aggiungi al rich_text ' +
      `(media: [{ kind: "image", alt, placeholderPrompt }]) con placeholderPrompt descrittivo in ${languageName(input.language)} ` +
      'della scena da illustrare (senza testo nell\'immagine). Usa BOX EVIDENZIATI dentro l\'HTML del rich_text per ' +
      'richiamare l\'attenzione, con questo markup: <div class="callout callout-tip">…</div> (consiglio pratico), ' +
      '<div class="callout callout-warning">…</div> (attenzione/errore comune), ' +
      '<div class="callout callout-def">…</div> (definizione di un termine). Inserisci i box dove servono davvero.',
    '2) ALMENO UN block "carousel_steps" come SEQUENZA DI SLIDE: 3-5 step, ognuno con title, testo breve (content) ' +
      'e, sugli step dove aiuta, un media immagine (placeholderPrompt), entro il limite di immagini. Ideale per ' +
      'procedure, fasi, confronti o esempi passo-passo.',
    '3) VISUAL & SCHEMI quando aiutano: "timeline" per sequenze/procedure, "image_hotspot" per spiegare ' +
      'un\'immagine con punti cliccabili, "accordion_tabs" per dettagli secondari espandibili.',
    '4) WIDGET INTERATTIVI VICINO AL CONTENUTO (non ammassati in fondo): subito dopo il concetto a cui si ' +
      'riferiscono inserisci un richiamo attivo LEGGERO — es. una "flashcard" (termine/definizione appena vista) ' +
      'o un "dragdrop_match" breve. È il retrieval distribuito: si ricorda meglio con richiami nel mezzo.',
    '5) QUIZ / TEST FINALE: 1-2 block interattivi valutativi (flashcard per memorizzare, dragdrop_match per ' +
      'abbinamenti, dragdrop_order per sequenze, sorting_categories per classificare, branching_scenario a scelte) ' +
      'con feedback immediato. Verificano quanto spiegato; non introdurre concetti nuovi qui.',
    '',
    `Regole sui media: i media sono SEMPRE placeholder descrittivi (alt + placeholderPrompt in ` +
      `${languageName(input.language)}), MAI URL reali. NIENTE block video. Le immagini sono illustrative: il contenuto ` +
      'informativo resta comprensibile anche senza di esse (accessibilità). Distribuiscile sui concetti più ' +
      'importanti, entro il limite di immagini indicato.',
    input.context,
  ];
  return parts.filter((p) => p !== '').join('\n');
}

/** Prompt per generare un assessment (Requisito 6). */
export function assessmentPrompt(input: {
  courseTitle: string;
  scope: 'intermediate' | 'final';
  focus: string;
  language: string;
  context: string;
}): string {
  const scopeLabel = input.scope === 'final' ? 'finale di corso' : 'intermedio di modulo';
  const parts = [
    languageDirective(input.language),
    `Genera un test ${scopeLabel} per il corso "${clip(input.courseTitle, PROMPT_LIMITS.title)}", in ${languageName(input.language)}.`,
    `Argomenti su cui valutare: ${clip(input.focus, PROMPT_LIMITS.assessmentFocus)}`,
    '',
    'Includi domande di tipologie diverse (scelta singola/multipla, vero/falso, abbinamento, ' +
      'riordino, completamento). Imposta risposte corrette, punteggi e feedback. ' +
      'Definisci una soglia di superamento (mastery) adeguata.',
    '',
    'REGOLE PER TIPO (vincolanti: le domande che non le rispettano vengono scartate):',
    '- Ogni "prompt" è una domanda o consegna completa e chiara da sola: chi risponde deve capire cosa fare ' +
      'senza vedere il resto (niente "secondo il testo" senza dire di quale argomento si parla).',
    '- single_choice: ESATTAMENTE una scelta con correct=true; le altre plausibili ma chiaramente sbagliate.',
    '- multiple_choice: almeno due scelte giuste; nel prompt scrivi "Seleziona tutte le risposte corrette".',
    '- matching: 3-5 coppie; ogni "right" diverso dagli altri e abbinabile a un solo "left".',
    '- ordering: 3-6 elementi con correctPosition 1..n senza buchi né ripetizioni; l\'ordine deve avere una ' +
      'logica reale (sequenza di una procedura, cronologia), non "l\'ordine in cui compaiono nel testo".',
    '- fill_blank: "template" è la frase da completare con gli spazi scritti ESATTAMENTE come {{1}}, {{2}} ' +
      '(niente [1], [BLANK_1] o ___); ogni spazio ha in "blanks" lo stesso index e le forme accettate ' +
      '(singolare/plurale, maiuscole). Aggiungi sempre "options": le parole giuste più 2-3 distrattori ' +
      'plausibili, così chi risponde sceglie da un elenco. Il "prompt" è la consegna (es. "Completa la frase ' +
      'scegliendo la parola corretta"), la frase sta solo nel template.',
    '- Feedback: "feedbackIncorrect" spiega l\'errore e rimanda al concetto, in testo semplice (niente markdown).',
    input.context,
  ];
  return parts.filter((p) => p !== '').join('\n');
}

/**
 * Prompt per generare un VideoSpec (code-to-video) dallo storyboard di una
 * scena pillola. L'LLM compone SOLO i componenti della whitelist e restituisce
 * JSON conforme allo schema VideoSpec. Il timing è ancorato alle PAROLE del
 * voiceover (campo `at: { word: N }`), non ai secondi.
 */
export function videoSpecPrompt(input: {
  /** Storyboard/descrizione della scena (placeholderPrompt o alt). */
  scenePrompt: string;
  language: string;
  /** Palette e sfondo suggeriti dal brand, se disponibili. */
  palette?: string[];
  bg?: string;
  /** Video-lezione multi-scena (il video È la lezione, qualche minuto). */
  multiScene?: boolean;
  /** Voce fuoricampo già scritta: va copiata ESATTAMENTE in voiceover.text. */
  voiceoverText?: string;
}): string {
  if (input.multiScene) return videoSpecLongFormPrompt(input);
  const fixedVoice = input.voiceoverText?.trim();
  const lang = languageName(input.language);
  const palette = input.palette && input.palette.length > 0 ? input.palette : ['#0ea5e9', '#22c55e', '#f59e0b', '#111827'];
  const bg = input.bg ?? '#f8fafc';
  const parts = [
    languageDirective(input.language),
    `Progetta UNA SOLA scena breve di un VIDEO esplicativo ILLUSTRATO stile "explainer animato" (tipo Brain Bites), in ${lang}.`,
    `SCENA (storyboard): ${input.scenePrompt}`,
    fixedVoice
      ? 'VOICEOVER GIÀ SCRITTO: copia ESATTAMENTE il testo indicato in "voiceover.text" (non cambiarlo, non accorciarlo). ' +
        'L\'illustrazione e il titolo devono raccontare proprio quello che dice la voce.'
      : '',
    '',
    'IMPORTANTE: l\'array "scenes" deve contenere ESATTAMENTE UN elemento (una sola scena). Il clip è breve e ' +
      'con un UNICO voiceover: NON spezzare in più scene.',
    'La scena è un\'ILLUSTRAZIONE 2D cartoon a tutto schermo (un personaggio/soggetto in una situazione) che fa da sfondo animato, con un breve titolo e i sottotitoli sincronizzati con la voce sopra.',
    '',
    'Restituisci ESCLUSIVAMENTE un JSON conforme allo schema VideoSpec, con questa forma:',
    '{',
    '  "version": 1,',
    '  "canvas": { "width": 1920, "height": 1080, "fps": 30 },',
    `  "theme": { "palette": ${JSON.stringify(palette)}, "bg": ${JSON.stringify(bg)}, "fontFamily": "Inter" },`,
    fixedVoice
      ? `  "voiceover": { "text": ${JSON.stringify(fixedVoice)}, "lang": "${input.language}" },`
      : `  "voiceover": { "text": "<testo COMPLETO della voce fuoricampo in ${lang}, 2-4 frasi che spiegano la scena>", "lang": "${input.language}" },`,
    '  "scenes": [ {',
    '     "id": "<slug>",',
    '     "durationHint": "auto",',
    `     "illustration": { "prompt": "<descrizione dell'illustrazione: SOGGETTO/personaggio, azione, ambientazione, emozione — in INGLESE per il generatore di immagini>", "kenBurns": "in"|"out"|"left"|"right" },`,
    '     "layers": [ /* opzionale: un LowerThird col titolo, e al massimo UN diagramma se serve */ ]',
    '  } ]',
    '}',
    '',
    'CAMPO illustration (OBBLIGATORIO): è il cuore della scena. Nel "prompt" descrivi UN\'immagine cartoon 2D flat coerente:',
    '- il soggetto DEVE combaciare col voiceover: se la voce nomina o implica una persona (nome, genere, ruolo, età),',
    '  l\'immagine raffigura ESATTAMENTE quella persona (stesso genere e aspetto). Es.: voce "Giulia osserva..." → ragazza; "il manager..." → uomo adulto in ufficio.',
    '- descrivi un aspetto chiaro e coerente del personaggio principale (genere, capelli, abbigliamento, età);',
    '- mostra l\'AZIONE/emozione concreta della scena e un\'ambientazione riconoscibile;',
    '- scrivi il prompt dell\'immagine in INGLESE (il generatore rende meglio), conciso ma concreto;',
    '- NON includere testo/scritte/fumetti vuoti nell\'immagine.',
    '',
    'COMPONENTI per i "layers" (usa SOLO questi; i layer sono OPZIONALI e vanno SOPRA l\'illustrazione):',
    '- "LowerThird": titolo breve della scena in alto. props: { text, variant: "title" }',
    '- "Caption": sottotitolo karaoke sincronizzato (aggiunto automaticamente, non è obbligatorio metterlo).',
    '- "BulletList" / "ChainDiagram" / "IconStat" / "ArrowFlow": SOLO se la scena mostra davvero dati/elenchi/processi. Evitali se la scena è narrativa.',
    '',
    'REGOLE:',
    `- Scrivi i testi mostrati (voiceover, LowerThird text) in ${lang}; SOLO il prompt dell'illustrazione in INGLESE.`,
    '- Metti SEMPRE un "illustration". Aggiungi di norma UN layer "LowerThird" col titolo della scena.',
    '- Ancora l\'entrata dei layer alle PAROLE del voiceover: "enter": { "at": { "word": N }, "anim": "fadeUp"|"popIn"|"slideIn"|"none", "ms": 400 }.',
    '- Mantieni "durationHint": "auto" (la durata segue il voiceover).',
    '- NON usare componenti fuori dalla lista. NON inventare campi non previsti. Restituisci SOLO il JSON.',
  ];
  return parts.filter((p) => p !== '').join('\n');
}

/**
 * Prompt per un VIDEO-LEZIONE multi-scena (il video È la lezione, 3-5 minuti):
 * UN voiceover unico e continuo (script completo che insegna l'argomento), e N
 * scene (6-12) ciascuna con la propria ILLUSTRAZIONE e la FINESTRA DI PAROLE
 * (`wordRange`) del voiceover che copre. La durata segue il voiceover; i
 * sottotitoli karaoke scorrono per tutta la durata.
 */
function videoSpecLongFormPrompt(input: {
  scenePrompt: string;
  language: string;
  palette?: string[];
  bg?: string;
}): string {
  const lang = languageName(input.language);
  const palette = input.palette && input.palette.length > 0 ? input.palette : ['#1e3a5f', '#2563eb', '#0ea5e9', '#111827'];
  const bg = input.bg ?? '#f4f6fb';
  const parts = [
    languageDirective(input.language),
    `Progetta un VIDEO-LEZIONE ILLUSTRATO completo (stile explainer professionale), in ${lang}. ` +
      'Questo video È la lezione intera: deve SPIEGARE l\'argomento in modo autosufficiente, non essere un semplice aggancio.',
    `ARGOMENTO/STORYBOARD della lezione: ${input.scenePrompt}`,
    '',
    'DURATA: il video dura 3-5 minuti. Il "voiceover.text" è UN UNICO copione continuo e discorsivo che insegna ' +
      `l'argomento dall'inizio alla fine (indicativamente 450-750 parole in ${lang}): introduzione, spiegazione dei ` +
      'concetti con il "perché", esempi concreti/casi d\'uso, e una chiusura con il punto chiave. Tono professionale ' +
      'ed enterprise, chiaro e concreto, adatto a un pubblico aziendale adulto.',
    '',
    'SCENE: suddividi il video in 6-12 SCENE, una per ogni passaggio logico del copione. Ogni scena ha un "title" ' +
      '(il MICRO-ARGOMENTO della scena, 2-5 parole: comparirà in una breve scheda di sezione prima della scena), la ' +
      'PROPRIA illustrazione e copre una PORZIONE del voiceover, indicata dal campo "wordRange" (indici di PAROLA del ' +
      'voiceover globale, 0-based, "end" ESCLUSIVO). Le finestre devono essere CONTIGUE e coprire tutte le parole: ' +
      'scena 1 da 0, l\'ultima arriva fino al totale delle parole. Conta le parole del voiceover per assegnarle.',
    '',
    `VOICEOVER ben scandito: scrivi frasi COMPLETE con punteggiatura chiara (punti, virgole) in ${lang}. Ogni scena ` +
      'tratta UN micro-argomento: separa gli argomenti con frasi nette (niente periodi infiniti), così la voce ' +
      'può respirare e fare pause naturali tra un concetto e l\'altro.',
    '',
    'Restituisci ESCLUSIVAMENTE un JSON conforme allo schema VideoSpec:',
    '{',
    '  "version": 1,',
    '  "canvas": { "width": 1920, "height": 1080, "fps": 30 },',
    `  "theme": { "palette": ${JSON.stringify(palette)}, "bg": ${JSON.stringify(bg)}, "fontFamily": "Inter" },`,
    `  "voiceover": { "text": "<COPIONE COMPLETO continuo in ${lang}, 450-750 parole, frasi ben scandite, che spiega tutta la lezione>", "lang": "${input.language}" },`,
    '  "scenes": [',
    '    {',
    '      "id": "<slug-scena>",',
    `      "title": "<MICRO-ARGOMENTO della scena in ${lang}, 2-5 parole>",`,
    '      "wordRange": { "start": <indice prima parola>, "end": <indice dopo l\'ultima parola di questa scena> },',
    `      "illustration": { "prompt": "<illustrazione della scena in INGLESE: soggetto/personaggio coerente, azione, ambientazione aziendale>", "kenBurns": "in"|"out"|"left"|"right" },`,
    '      "layers": [ ]',
    '    }',
    '    /* … altre scene, wordRange contigui che coprono tutto il voiceover … */',
    '  ]',
    '}',
    '',
    'REGOLE ILLUSTRAZIONI:',
    '- Ogni scena ha SEMPRE un "illustration" con "prompt" in INGLESE, conciso e concreto.',
    '- PERSONAGGIO/AMBIENTAZIONE COERENTI tra le scene (stesso protagonista e stile), così il video sembra un unico racconto.',
    '- Il soggetto combacia col voiceover di QUELLA scena (persona, azione, luogo). Ambientazioni business credibili (ufficio moderno, laptop, dashboard).',
    '- NON includere testo/scritte nell\'immagine.',
    '',
    'REGOLE GENERALI:',
    `- Scrivi voiceover, "title" delle scene e testi dei layer in ${lang}; SOLO i prompt delle illustrazioni in INGLESE.`,
    '- Ogni scena ha SEMPRE un "title" breve (2-5 parole) col micro-argomento: è la scheda di sezione mostrata prima della scena.',
    '- "wordRange" di scene consecutive: l\'"end" di una scena è lo "start" della successiva (contigui, nessun buco, nessuna sovrapposizione).',
    '- Layer opzionali: al più un "LowerThird" per scena col titolo della sezione. Usa "BulletList"/"ChainDiagram"/"IconStat"/"ArrowFlow" SOLO se la scena mostra davvero dati/elenchi/processi.',
    '- I sottotitoli karaoke (Caption) sono aggiunti automaticamente: NON serve inserirli.',
    '- NON usare componenti fuori dalla whitelist. NON inventare campi. Restituisci SOLO il JSON.',
  ];
  return parts.filter((p) => p !== '').join('\n');
}
