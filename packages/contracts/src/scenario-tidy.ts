import type { Block } from './blocks.js';

type ScenarioPayload = Extract<Block, { type: 'branching_scenario' }>['payload'];

/**
 * Sistema e controlla un libro-game generato dall'AI prima di salvarlo.
 * Ripara ciò che si può (scelte senza testo o che puntano a scene inesistenti, ruoli, scene
 * irraggiungibili, scena iniziale mancante) e restituisce i problemi che lo rendono inutile
 * (va rigenerato): poche decisioni, scelte senza conseguenza scritta, nessun vero bivio, un solo esito.
 */
export function tidyBranchingScenario(input: ScenarioPayload): { payload: ScenarioPayload; problems: string[] } {
  const problems: string[] = [];
  const ids = new Set(input.nodes.map((n) => n.id));

  // Scelte: via quelle senza testo o che puntano a una scena che non c'è.
  // Segni della memoria: un requisito su un segno che nessuna scelta lascia renderebbe la scelta
  // invisibile per sempre (o un divieto inutile), quindi si toglie.
  const setFlags = new Set(input.nodes.flatMap((n) => n.choices.flatMap((c) => c.sets ?? [])));
  const known = (list?: string[]): string[] | undefined => {
    const k = (list ?? []).filter((f) => setFlags.has(f));
    return k.length > 0 ? k : undefined;
  };
  const stripHtml = (html: string): string => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const nodes = input.nodes.map((n) => {
    const choices = n.choices.filter((c) => c.label.trim() !== '' && (!c.nextNodeId || ids.has(c.nextNodeId)));
    const role: 'teach' | 'quiz' | undefined = choices.length >= 2 ? 'quiz' : choices.length === 1 ? 'teach' : undefined;
    // Situazione e testo della scena si completano a vicenda (il player mostra la situazione).
    const situation = n.situation?.trim() || stripHtml(n.content?.html ?? '') || undefined;
    const html = n.content?.html?.trim() ? n.content.html : situation ? `<p>${situation.replace(/</g, '&lt;')}</p>` : '';
    return {
      ...n,
      ...(situation ? { situation } : {}),
      content: { ...n.content, format: 'html' as const, html },
      choices: choices.map((c) => ({ ...c, label: c.label.trim(), requires: known(c.requires), forbids: known(c.forbids) })),
      ...(role ? { role } : { role: undefined }),
    };
  });

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const startNodeId = byId.has(input.startNodeId) ? input.startNodeId : nodes[0]!.id;

  // Solo le scene raggiungibili dalla prima.
  const reachable = new Set<string>();
  const queue = [startNodeId];
  while (queue.length > 0) {
    const id = queue.pop()!;
    if (reachable.has(id)) continue;
    reachable.add(id);
    for (const c of byId.get(id)?.choices ?? []) if (c.nextNodeId) queue.push(c.nextNodeId);
  }
  const kept = nodes.filter((n) => reachable.has(n.id));

  const decisions = kept.filter((n) => n.choices.length >= 2);
  const endings = kept.filter((n) => n.choices.length === 0);
  if (decisions.length < 2) problems.push(`servono almeno 2 scene con una vera scelta (2-3 opzioni), ce ne sono ${decisions.length}`);
  if (endings.length < 2) problems.push(`servono almeno 2 scene finali (esito positivo e negativo), ce ne sono ${endings.length}`);
  for (const d of decisions) {
    if (d.choices.some((c) => !(c.feedback ?? '').trim())) problems.push(`la scena «${d.id}» ha scelte senza conseguenza scritta (feedback)`);
    const scores = d.choices.map((c) => c.score ?? 0);
    if (new Set(scores).size < 2) problems.push(`la scena «${d.id}» ha scelte con lo stesso punteggio: ci vuole una scelta migliore e una peggiore`);
    if (new Set(d.choices.map((c) => c.nextNodeId ?? '')).size < 2 && d.choices.every((c) => c.nextNodeId)) {
      problems.push(`la scena «${d.id}» manda tutte le scelte nella stessa scena`);
    }
  }
  // Finali diversi: se dichiarati, ci vuole almeno un esito positivo e uno negativo.
  const outcomes = new Set(endings.map((n) => n.outcome).filter(Boolean));
  if (outcomes.size > 0 && (!outcomes.has('positive') || !outcomes.has('negative'))) {
    problems.push('i finali devono comprendere almeno un esito "positive" e uno "negative"');
  }
  // Rami veri: dalla prima decisione la scelta migliore e quella peggiore non devono finire
  // sempre negli stessi finali.
  // Finali raggiungibili da una scena, tenendo conto dei segni raccolti lungo la strada
  // (una scelta con "requires" compare solo se il segno c'è).
  const endingsFrom = (start: string | undefined, startFlags: string[]): Set<string> => {
    const out = new Set<string>();
    const seen = new Set<string>();
    const stack: Array<{ id: string; flags: string[] }> = start ? [{ id: start, flags: startFlags }] : [];
    while (stack.length > 0) {
      const { id, flags } = stack.pop()!;
      const key = `${id}|${[...flags].sort().join(',')}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const n = byId.get(id);
      if (!n) continue;
      if (n.choices.length === 0) out.add(id);
      const ok = n.choices.filter((c) => (c.requires ?? []).every((f) => flags.includes(f)) && !(c.forbids ?? []).some((f) => flags.includes(f)));
      for (const c of ok.length > 0 ? ok : n.choices) {
        if (c.nextNodeId) stack.push({ id: c.nextNodeId, flags: c.sets?.length ? [...new Set([...flags, ...c.sets])] : flags });
      }
    }
    return out;
  };
  const firstDecision = decisions.find((d) => d.id === startNodeId) ?? decisions[0];
  if (firstDecision) {
    const byScore = [...firstDecision.choices].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    const best = byScore[0];
    const worst = byScore[byScore.length - 1];
    const bestEnds = endingsFrom(best?.nextNodeId, best?.sets ?? []);
    const worstEnds = endingsFrom(worst?.nextNodeId, worst?.sets ?? []);
    if (bestEnds.size > 0 && worstEnds.size > 0 && [...bestEnds].every((e) => worstEnds.has(e)) && [...worstEnds].every((e) => bestEnds.has(e))) {
      problems.push('la scelta migliore e quella peggiore della prima decisione portano agli stessi finali: i rami devono divergere');
    }
  }
  const teachOnly = kept.filter((n) => n.choices.length === 1).length;
  if (teachOnly > Math.max(2, decisions.length)) problems.push('troppe scene con il solo «continua» rispetto alle scene con decisioni');

  return {
    payload: { ...input, startNodeId, nodes: kept, scored: true, pillole: true, gateChoicesOnMedia: true },
    problems,
  };
}

/**
 * Per una lezione «pillola interattiva»: tiene un solo libro-game, lo sistema e lo controlla.
 * Restituisce i blocchi aggiornati e i problemi da correggere con una nuova generazione.
 */
export function tidyPillolaInterattivaBlocks(blocks: Block[]): { blocks: Block[]; problems: string[] } {
  const idx = blocks.findIndex((b) => b.type === 'branching_scenario');
  if (idx < 0) return { blocks, problems: ['manca il libro-game (blocco branching_scenario)'] };
  const problems: string[] = [];
  const out: Block[] = [];
  blocks.forEach((b, i) => {
    if (b.type !== 'branching_scenario') return void out.push(b);
    if (i !== idx) return; // un solo libro-game per lezione
    const tidy = tidyBranchingScenario(b.payload);
    problems.push(...tidy.problems);
    out.push({ ...b, payload: tidy.payload });
  });
  return { blocks: out, problems };
}
