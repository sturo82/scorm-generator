/*
 * render-core/stateful.ts — Renderer di stato per i block interattivi complessi
 * (dragdrop_match, sorting_categories, dragdrop_order, branching_scenario). Il
 * core possiede markup, classi e logica (scoring incluso); gli adapter tengono
 * solo lo stato e, a ogni evento, chiamano `renderStateful(spec, state)` per
 * ottenere il nuovo VNode interno. Così DOM ed export restano identici.
 *
 * Convenzione eventi: gli elementi interattivi espongono `data-ev` (nome
 * evento) e `data-arg`/`data-arg2`; l'adapter intercetta il click, chiama
 * `reduce(spec, state, event)` e re-renderizza. Nessun listener per-nodo nel core.
 */

import { h, hHtml, type VNode, type VChild, type StatefulSpec } from './vnode.js';
import { courseLabels, type CourseLabels } from '../course-labels.js';

/* ----------------------------- Tipi di stato ----------------------------- */

export interface DndMatchState {
  assign: Record<string, string>; // leftId -> rightValue
  picked: string | null; // rightValue "preso" (click-to-assign)
}
export interface DndSortState {
  placement: Record<string, string>; // itemId -> categoryId
  picked: string | null; // itemId preso
}
export interface DndOrderState {
  order: string[]; // itemId nell'ordine corrente
}
/** Conseguenza di una scelta (stato storico: le versioni precedenti la mostravano con «Continua»). */
export interface ScenarioConsequence {
  /** Testo della scelta fatta. */
  choice: string;
  /** Cosa succede a seguito della scelta. */
  text: string;
  /** Scena a cui si va dopo; assente = lo scenario finisce. */
  nextId?: string;
  /** 'good' = scelta migliore, 'partial' = accettabile, 'bad' = sbagliata. */
  tone: 'good' | 'partial' | 'bad';
}
/** Una decisione presa nel percorso: serve al riquadro «hai scelto» e al riepilogo finale. */
export interface ScenarioStep {
  nodeId: string;
  choiceId: string;
  label: string;
  /** 'good' migliore, 'partial' accettabile, 'bad' sbagliata, 'neutral' scena senza valutazione. */
  tone: 'good' | 'partial' | 'bad' | 'neutral';
  /** Conseguenza scritta della scelta, se c'è. */
  feedback?: string;
  /** Etichetta della scelta migliore della stessa scena, se non è quella fatta. */
  best?: string;
}
export interface ScenarioState {
  currentId: string;
  score: number;
  ended: boolean;
  consequence?: ScenarioConsequence;
  /** Segni raccolti con le scelte (memoria del percorso). */
  flags?: string[];
  /** Decisioni prese, in ordine. */
  path?: ScenarioStep[];
  /** L'ultima scelta fatta, mostrata nella scena a cui ha portato. */
  last?: ScenarioStep;
}
export type StatefulState = DndMatchState | DndSortState | DndOrderState | ScenarioState;

export interface StatefulEvent {
  ev: string;
  arg?: string;
  arg2?: string;
}

/* --------------------------- Stato iniziale ------------------------------ */

export function initialState(spec: StatefulSpec): StatefulState {
  switch (spec.type) {
    case 'dnd-match':
      return { assign: {}, picked: null } as DndMatchState;
    case 'dnd-sort':
      return { placement: {}, picked: null } as DndSortState;
    case 'dnd-order':
      return { order: items(spec).map((it) => it.id) } as DndOrderState;
    case 'scenario':
      return { currentId: String(spec.payload.startNodeId || ''), score: 0, ended: false } as ScenarioState;
  }
}

/* ------------------------------- Reducer --------------------------------- */

export function reduce(spec: StatefulSpec, state: StatefulState, e: StatefulEvent): StatefulState {
  switch (spec.type) {
    case 'dnd-match':
      return reduceMatch(state as DndMatchState, e);
    case 'dnd-sort':
      return reduceSort(state as DndSortState, e);
    case 'dnd-order':
      return reduceOrder(spec, state as DndOrderState, e);
    case 'scenario':
      return reduceScenario(spec, state as ScenarioState, e);
  }
}

function reduceMatch(s: DndMatchState, e: StatefulEvent): DndMatchState {
  if (e.ev === 'pick') return { ...s, picked: s.picked === e.arg ? null : e.arg! };
  if (e.ev === 'drop') {
    const value = e.arg2 ?? s.picked;
    if (!value) return s;
    const assign: Record<string, string> = {};
    for (const k of Object.keys(s.assign)) if (s.assign[k] !== value) assign[k] = s.assign[k]!;
    assign[e.arg!] = value;
    return { assign, picked: null };
  }
  if (e.ev === 'clear') {
    const assign = { ...s.assign };
    delete assign[e.arg!];
    return { ...s, assign };
  }
  return s;
}

function reduceSort(s: DndSortState, e: StatefulEvent): DndSortState {
  if (e.ev === 'pick') return { ...s, picked: s.picked === e.arg ? null : e.arg! };
  if (e.ev === 'place') {
    const value = e.arg2 ?? s.picked;
    if (!value) return s;
    return { placement: { ...s.placement, [value]: e.arg! }, picked: null };
  }
  if (e.ev === 'unplace') {
    const placement = { ...s.placement };
    delete placement[e.arg!];
    return { ...s, placement };
  }
  return s;
}

function reduceOrder(spec: StatefulSpec, s: DndOrderState, e: StatefulEvent): DndOrderState {
  const order = s.order.slice();
  if (e.ev === 'move') {
    const from = Number(e.arg);
    const to = Number(e.arg2);
    if (to < 0 || to >= order.length) return s;
    const [it] = order.splice(from, 1);
    if (it !== undefined) order.splice(to, 0, it);
    return { order };
  }
  return s;
}

function reduceScenario(spec: StatefulSpec, s: ScenarioState, e: StatefulEvent): ScenarioState {
  const flags = s.flags ?? [];
  const path = s.path ?? [];
  if (e.ev === 'choose') {
    const node = nodeById(spec, s.currentId);
    const visible = visibleChoices(node, flags);
    const choice = visible.find((c) => c.id === e.arg) ?? (node?.choices || []).find((c) => c.id === e.arg);
    if (!choice) return s;
    const delta = typeof choice.score === 'number' ? choice.score : 0;
    // Valutata solo una vera decisione: più scelte possibili, con punteggi.
    const decision = visible.length > 1;
    const scores = visible.map((c) => (typeof c.score === 'number' ? c.score : 0));
    const best = Math.max(0, ...scores);
    const tone: ScenarioStep['tone'] = !decision || best <= 0 ? 'neutral' : delta >= best ? 'good' : delta <= 0 ? 'bad' : 'partial';
    const bestChoice = visible.find((c) => (typeof c.score === 'number' ? c.score : 0) === best);
    const step: ScenarioStep = {
      nodeId: s.currentId,
      choiceId: choice.id,
      label: choice.label,
      tone,
      feedback: choice.feedback?.trim() || undefined,
      best: decision && tone !== 'good' && tone !== 'neutral' && bestChoice && bestChoice.id !== choice.id ? bestChoice.label : undefined,
    };
    const nextFlags = choice.sets?.length ? Array.from(new Set([...flags, ...choice.sets])) : flags;
    const nextPath = decision ? [...path, step] : path;
    // La conseguenza È la scena successiva: si passa subito lì (niente «Continua» intermedio).
    const next = choice.nextNodeId ? nodeById(spec, choice.nextNodeId) : undefined;
    if (next) {
      return { currentId: next.id, score: s.score + delta, ended: false, flags: nextFlags, path: nextPath, last: decision ? step : undefined };
    }
    return { currentId: s.currentId, score: s.score + delta, ended: true, flags: nextFlags, path: nextPath, last: decision ? step : s.last };
  }
  // Stato salvato con la vecchia schermata di conseguenza: si prosegue.
  if (e.ev === 'next' && s.consequence) {
    const nextId = s.consequence.nextId;
    if (nextId) return { currentId: nextId, score: s.score, ended: false, flags, path };
    return { currentId: s.currentId, score: s.score, ended: true, flags, path };
  }
  if (e.ev === 'restart') return { currentId: String(spec.payload.startNodeId || ''), score: 0, ended: false };
  return s;
}

/* ------------------------------- Render ---------------------------------- */

/** Media resolver iniettato (uguale al RenderContext.resolveMedia). */
export type MediaResolver = (m: Record<string, unknown>) => string | null;

/** Ritorna il VNode interno per lo stato corrente del block interattivo. */
export function renderStateful(
  spec: StatefulSpec,
  state: StatefulState,
  resolveMedia: MediaResolver,
  labels?: CourseLabels,
): VNode {
  const L = labels ?? courseLabels(undefined);
  switch (spec.type) {
    case 'dnd-match':
      return renderMatch(spec, state as DndMatchState, L);
    case 'dnd-sort':
      return renderSort(spec, state as DndSortState, L);
    case 'dnd-order':
      return renderOrder(spec, state as DndOrderState, L);
    case 'scenario':
      return renderScenario(spec, state as ScenarioState, resolveMedia, L);
  }
}

/* -- dnd-match -- */
interface Pair {
  id: string;
  left: string;
  right: string;
}
function renderMatch(spec: StatefulSpec, s: DndMatchState, L: CourseLabels): VNode {
  const pairs = (spec.payload.pairs as Pair[]) || [];
  const rights = pairs.map((p) => p.right);
  const used: Record<string, boolean> = {};
  for (const k of Object.keys(s.assign)) used[s.assign[k]!] = true;

  const chips: VChild[] = rights.map((r) => {
    const isUsed = !!used[r];
    const cls =
      'dnd-chip' + (isUsed ? ' is-used' : '') + (s.picked === r ? ' is-picked' : '');
    return h(
      'button',
      {
        class: cls,
        type: 'button',
        draggable: 'true',
        'data-value': r,
        'aria-disabled': isUsed ? 'true' : 'false',
        'aria-pressed': s.picked === r ? 'true' : 'false',
        ...(isUsed ? {} : { 'data-ev': 'pick', 'data-arg': r }),
        'data-dnd-chip': r,
      },
      [r],
    );
  });
  const pool = h('div', { class: 'dnd-pool' }, chips);

  const rows: VChild[] = pairs.map((pair) => {
    const value = s.assign[pair.id];
    const slot = h(
      'button',
      {
        class: 'dnd-slot' + (value ? ' is-filled' : ''),
        type: 'button',
        'data-left': pair.id,
        'data-dnd-slot': pair.id,
        'data-ev': value ? 'clear' : 'drop',
        'data-arg': pair.id,
      },
      [value || L.dndDropHere],
    );
    return h('div', { class: 'dnd-row' }, [h('span', { class: 'dnd-left' }, [pair.left]), slot]);
  });
  const slotsWrap = h('div', { class: 'dnd-slots' }, rows);
  return h('div', { class: 'dnd-inner' }, [pool, slotsWrap]);
}

/* -- dnd-sort -- */
interface SortItem {
  id: string;
  label: string;
  categoryId: string;
}
interface SortCat {
  id: string;
  label: string;
}
function renderSort(spec: StatefulSpec, s: DndSortState, L: CourseLabels): VNode {
  const items = (spec.payload.items as SortItem[]) || [];
  const categories = (spec.payload.categories as SortCat[]) || [];
  const done = items.every((it) => s.placement[it.id]);
  let correct = 0;

  const poolChips: VChild[] = items
    .filter((it) => !s.placement[it.id])
    .map((it) =>
      h(
        'button',
        {
          class: 'dnd-chip' + (s.picked === it.id ? ' is-picked' : ''),
          type: 'button',
          draggable: 'true',
          'data-item': it.id,
          'data-dnd-chip': it.id,
          'data-ev': 'pick',
          'data-arg': it.id,
        },
        [it.label],
      ),
    );
  const pool = h('div', { class: 'dnd-pool sorting-pool' }, poolChips);

  const buckets: VChild[] = categories.map((cat) => {
    const placedChips: VChild[] = items
      .filter((it) => s.placement[it.id] === cat.id)
      .map((it) => {
        const ok = it.categoryId === cat.id;
        if (done && ok) correct++;
        const cls = 'dnd-chip is-placed' + (done ? (ok ? ' is-correct' : ' is-wrong') : '');
        return h(
          'button',
          { class: cls, type: 'button', 'data-item': it.id, 'data-ev': 'unplace', 'data-arg': it.id },
          [it.label],
        );
      });
    const zone = h('div', { class: 'sorting-zone' }, placedChips);
    return h(
      'div',
      { class: 'sorting-bucket', 'data-cat': cat.id, 'data-dnd-bucket': cat.id, 'data-ev': 'place', 'data-arg': cat.id },
      [h('p', { class: 'sorting-bucket-title' }, [cat.label]), zone],
    );
  });
  const grid = h('div', { class: 'sorting-grid' }, buckets);

  const children: VChild[] = [pool, grid];
  if (done) {
    const allOk = correct === items.length;
    children.push(
      h('p', { class: 'assessment-feedback ' + (allOk ? 'is-pass' : 'is-fail') }, [
        allOk ? L.dndAllCorrect : L.dndPartial(correct, items.length),
      ]),
    );
  }
  return h('div', { class: 'dnd-inner' }, children);
}

/* -- dnd-order -- */
interface OrderItem {
  id: string;
  label: string;
}
function items(spec: StatefulSpec): OrderItem[] {
  return (spec.payload.items as OrderItem[]) || [];
}
function renderOrder(spec: StatefulSpec, s: DndOrderState, L: CourseLabels): VNode {
  const byId: Record<string, OrderItem> = {};
  items(spec).forEach((it) => (byId[it.id] = it));
  const rows: VChild[] = s.order.map((id, idx) => {
    const it = byId[id];
    const handle = h('span', { class: 'order-handle', 'aria-hidden': 'true' }, ['⋮⋮']);
    const num = h('span', { class: 'order-num' }, [String(idx + 1)]);
    const label = h('span', { class: 'order-label' }, [it ? it.label : '']);
    const up = h(
      'button',
      {
        class: 'order-btn',
        type: 'button',
        'aria-label': L.moveUp,
        disabled: idx === 0 ? 'true' : undefined,
        'data-ev': 'move',
        'data-arg': String(idx),
        'data-arg2': String(idx - 1),
      },
      ['↑'],
    );
    const down = h(
      'button',
      {
        class: 'order-btn',
        type: 'button',
        'aria-label': L.moveDown,
        disabled: idx === s.order.length - 1 ? 'true' : undefined,
        'data-ev': 'move',
        'data-arg': String(idx),
        'data-arg2': String(idx + 1),
      },
      ['↓'],
    );
    return h('li', { class: 'order-row', 'data-order-row': id, 'data-idx': String(idx) }, [
      handle,
      num,
      label,
      h('span', { class: 'order-actions' }, [up, down]),
    ]);
  });
  return h('ol', { class: 'order-list' }, rows);
}

/* -- scenario -- */
interface Choice {
  id: string;
  label: string;
  nextNodeId?: string;
  score?: number;
  feedback?: string;
  sets?: string[];
  requires?: string[];
  forbids?: string[];
}
interface ScenarioNode {
  id: string;
  content?: { html?: string };
  choices?: Choice[];
  media?: Record<string, unknown>;
  /** Ruolo didattico: 'teach' (spiega) o 'quiz' (verifica). Opzionale. */
  role?: 'teach' | 'quiz';
  title?: string;
  situation?: string;
  question?: string;
  outcome?: 'positive' | 'partial' | 'negative';
}
function nodeById(spec: StatefulSpec, id: string): ScenarioNode | undefined {
  return ((spec.payload.nodes as ScenarioNode[]) || []).find((n) => n.id === id);
}

/**
 * Scelte disponibili in una scena dati i segni raccolti (memoria del percorso). Se i vincoli
 * le escludessero tutte, le mostra tutte: lo scenario non deve mai bloccarsi.
 */
function visibleChoices(node: ScenarioNode | undefined, flags: string[]): Choice[] {
  const all = node?.choices || [];
  const has = (f: string): boolean => flags.indexOf(f) >= 0;
  const ok = all.filter((c) => (c.requires || []).every(has) && !(c.forbids || []).some(has));
  return ok.length > 0 ? ok : all;
}

/**
 * Punteggio massimo raggiungibile: il miglior PERCORSO dalla scena iniziale (non la somma di
 * tutte le scene, che su rami diversi gonfierebbe il massimo e abbasserebbe ogni esito).
 */
function scenarioMaxScore(spec: StatefulSpec): number {
  const memo: Record<string, number> = {};
  const visiting: Record<string, boolean> = {};
  const walk = (id: string | undefined): number => {
    if (!id) return 0;
    if (memo[id] !== undefined) return memo[id]!;
    if (visiting[id]) return 0; // ciclo: non conta due volte
    const node = nodeById(spec, id);
    if (!node) return 0;
    visiting[id] = true;
    let best = 0;
    for (const c of node.choices || []) {
      const v = (typeof c.score === 'number' ? Math.max(0, c.score) : 0) + walk(c.nextNodeId);
      if (v > best) best = v;
    }
    visiting[id] = false;
    memo[id] = best;
    return best;
  };
  return walk(String(spec.payload.startNodeId || ''));
}

const TONE_MARK: Record<ScenarioStep['tone'], string> = { good: '\u2713', partial: '\u223C', bad: '\u2717', neutral: '\u2022' };

/** Riquadro «Hai scelto…»: la scelta che ha portato a questa scena, con la sua conseguenza scritta. */
function lastChoiceCard(step: ScenarioStep, L: CourseLabels): VNode {
  return h('div', { class: 'scenario-last scenario-last--' + step.tone, role: 'status' }, [
    h('p', { class: 'scenario-last-choice' }, [h('span', { class: 'scenario-last-mark', 'aria-hidden': 'true' }, [TONE_MARK[step.tone]]), `${L.scenarioYouChose}: ${step.label}`]),
    step.feedback ? h('p', { class: 'scenario-last-text' }, [step.feedback]) : null,
  ]);
}

function renderScenario(spec: StatefulSpec, s: ScenarioState, resolveMedia: MediaResolver, L: CourseLabels): VNode {
  const node = nodeById(spec, s.currentId);
  if (!node) {
    return h('div', { class: 'scenario-view', 'aria-live': 'polite' }, [h('p', { class: 'scenario-end' }, [L.scenarioNoStart])]);
  }
  const flags = s.flags ?? [];
  const choices = visibleChoices(node, flags);
  // Ruolo didattico della scena: più di una scelta ⇒ decisione, altrimenti racconto.
  const role = node.role === 'teach' || node.role === 'quiz' ? node.role : choices.length > 1 ? 'quiz' : 'teach';
  const decision = choices.length > 1;
  const gateOnMedia = spec.payload.gateChoicesOnMedia === true;
  const media = node.media;
  const isVideo = !!media && String(media.kind) === 'video';
  const mediaSrc = media ? resolveMedia(media) : null;
  const hasPlayableVideo = isVideo && !!mediaSrc;
  // Le scelte aspettano la fine del video solo se c'è un video vero da guardare.
  const gated = gateOnMedia && hasPlayableVideo;
  const ended = s.ended || (node.choices || []).length === 0;

  // --- SCHERMO: il video della scena (16:9), il pulsante schermo intero e il preload. ---
  const screen: VChild[] = [];
  if (hasPlayableVideo) {
    screen.push(
      h('video', {
        class: 'scenario-video',
        src: mediaSrc,
        controls: 'true',
        // Il fullscreen nativo porterebbe a schermo intero solo il <video>, senza il pannello.
        controlslist: 'nofullscreen nodownload',
        disablepictureinpicture: 'true',
        playsinline: 'true',
        preload: 'auto',
        'data-scenario-video': gated ? 'gate' : 'free',
      }),
    );
  } else if (isVideo) {
    // Clip non ancora prodotta: mai mostrare lo storyboard (è un'istruzione per chi crea il corso).
    screen.push(h('div', { class: 'scenario-video-placeholder', 'aria-label': String(media?.alt || '') }, [L.scenarioVideoSoon]));
  } else if (mediaSrc) {
    screen.push(h('img', { class: 'scenario-image', src: mediaSrc, alt: String(media?.alt || ''), loading: 'lazy' }));
  }
  if (screen.length > 0) {
    screen.push(
      // Icona disegnata (il glifo ⛶ manca in molti font e compariva come un quadratino).
      hHtml(
        'button',
        { class: 'scenario-fs-btn', type: 'button', 'data-scenario-fullscreen': '1', 'aria-label': L.scenarioFullscreen, title: L.scenarioFullscreen },
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/></svg>',
      ),
    );
  }
  // Preload delle clip raggiungibili: al click la scena successiva parte senza stacco.
  if (!ended) {
    for (const ch of choices) {
      const nx = ch.nextNodeId ? nodeById(spec, ch.nextNodeId) : undefined;
      const nm = nx?.media;
      const nsrc = nm ? resolveMedia(nm as Record<string, unknown>) : null;
      if (nsrc && String((nm as Record<string, unknown>).kind) === 'video') {
        screen.push(h('video', { class: 'scenario-preload', src: nsrc, preload: 'auto', muted: 'true', 'aria-hidden': 'true' }));
      }
    }
  }

  // --- PANNELLO sotto lo schermo: cosa è appena successo, la situazione, la domanda, le scelte. ---
  const panel: VChild[] = [];
  if (s.last && !ended) panel.push(lastChoiceCard(s.last, L));
  // Situazione: il campo dedicato o, per i contenuti precedenti, il testo della scena.
  const situation = node.situation?.trim();
  const html = node.content?.html || '';
  const situationNode: VChild = situation ? h('p', { class: 'scenario-situation' }, [situation]) : html ? hHtml('div', { class: 'block-rich scenario-situation' }, html) : null;

  const reveal: VChild[] = [];
  if (!ended) {
    const n = (s.path?.length ?? 0) + 1;
    if (decision) reveal.push(h('p', { class: 'scenario-kicker' }, [node.title ? `${L.scenarioDecision(n)} · ${node.title}` : L.scenarioDecision(n)]));
    else if (node.title) reveal.push(h('p', { class: 'scenario-kicker' }, [node.title]));
    if (situationNode) reveal.push(situationNode);
    if (decision) reveal.push(h('p', { class: 'scenario-question' }, [node.question?.trim() || L.scenarioWhatDoYouDo]));
    reveal.push(
      h(
        'div',
        { class: 'scenario-choices' + (decision ? '' : ' scenario-choices--single') },
        choices.map((ch) => h('button', { class: 'scenario-choice', type: 'button', 'data-ev': 'choose', 'data-arg': ch.id }, [ch.label])),
      ),
    );
  } else {
    // FINALE: com'è andata, il testo vero della scena finale e il riepilogo delle scelte.
    const maxScore = scenarioMaxScore(spec);
    const ratio = maxScore > 0 ? Math.max(0, Math.min(1, s.score / maxScore)) : s.score > 0 ? 1 : 0;
    const kind: 'positive' | 'partial' | 'negative' = node.outcome ?? (ratio >= 0.8 ? 'positive' : ratio >= 0.4 ? 'partial' : 'negative');
    reveal.push(h('p', { class: 'scenario-outcome-badge scenario-outcome-badge--' + kind }, [L.scenarioOutcomeTitle(kind)]));
    if (node.title) reveal.push(h('p', { class: 'scenario-kicker' }, [node.title]));
    if (situationNode) reveal.push(situationNode);
    // La frase segue l'esito dichiarato del finale; il punteggio decide solo tra «ben fatto» e
    // «potevi fare meglio» quando la situazione è risolta.
    const phraseRatio = !node.outcome ? ratio : kind === 'positive' ? Math.max(0.4, ratio) : kind === 'partial' ? 0.5 : 0;
    reveal.push(h('p', { class: 'scenario-end' }, [L.scenarioOutcome(phraseRatio)]));
    const path = s.path ?? [];
    if (path.length > 0) {
      reveal.push(
        h('div', { class: 'scenario-path' }, [
          h('p', { class: 'scenario-path-title' }, [L.scenarioYourPath]),
          h(
            'ol',
            { class: 'scenario-path-list' },
            path.map((st) =>
              h('li', { class: 'scenario-path-step scenario-path-step--' + st.tone }, [
                h('span', { class: 'scenario-last-mark', 'aria-hidden': 'true' }, [TONE_MARK[st.tone]]),
                h('span', { class: 'scenario-path-label' }, [
                  st.label,
                  st.best ? h('span', { class: 'scenario-path-best' }, [`${L.scenarioBetter}: ${st.best}`]) : null,
                ]),
              ]),
            ),
          ),
        ]),
      );
    }
    reveal.push(h('button', { class: 'scenario-restart', type: 'button', 'data-ev': 'restart' }, [L.scenarioRestart]));
  }

  if (gated) {
    // Mentre la scena scorre: una riga e la scorciatoia per decidere subito.
    panel.push(
      h('div', { class: 'scenario-wait', 'data-scenario-wait': '1' }, [
        h('p', { class: 'scenario-wait-text' }, [L.scenarioWatchFirst]),
        h('button', { class: 'scenario-skip', type: 'button', 'data-scenario-skip': '1' }, [L.scenarioSkipToChoices]),
      ]),
    );
  }
  panel.push(
    h(
      'div',
      {
        class: 'scenario-decision' + (ended ? ' scenario-outcome' : '') + (gated ? ' is-gated' : ''),
        'data-scenario-gated': gated ? '1' : '0',
      },
      reveal,
    ),
  );

  return h(
    'div',
    { class: 'scenario-view scenario-' + role + (ended ? ' is-ended' : ''), 'data-scenario-role': role, 'data-scenario-node': node.id, 'aria-live': 'polite' },
    [
      h('div', { class: 'scenario-stage' }, [
        screen.length > 0 ? h('div', { class: 'scenario-screen' }, screen) : null,
        h('div', { class: 'scenario-panel' }, panel),
      ]),
    ],
  );
}
