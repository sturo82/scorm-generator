/*
 * render-core/blocks/timeline.ts — Block `timeline`: elenco ordinato di eventi
 * (data, titolo, media opzionale, contenuto rich): una linea verticale con un
 * marcatore e una card per tappa. Stili in INTERACTIONS_CSS (anteprima ed export).
 */

import type { MediaRef } from '../../primitives.js';
import { h, hHtml, type VNode, type VChild, type RenderContext } from '../vnode.js';
import { mediaImage } from './media.js';

interface RichLike {
  html?: string;
}
interface TimelineEvent {
  id?: string;
  date?: string;
  title?: string;
  content?: RichLike;
  media?: MediaRef;
}

export function renderTimeline(payload: Record<string, unknown>, ctx: RenderContext): VNode {
  const events = (payload.events as TimelineEvent[]) || [];
  const items: VChild[] = events.map((ev) => {
    const card: VChild[] = [];
    if (ev.date) card.push(h('p', { class: 'timeline-date' }, [ev.date]));
    if (ev.title) card.push(h('h4', { class: 'timeline-title' }, [ev.title]));
    const img = mediaImage(ev.media, ctx);
    if (img) card.push(img);
    card.push(hHtml('div', { class: 'block-rich' }, ev.content?.html || ''));
    return h('li', { class: 'timeline-item' }, [
      h('span', { class: 'timeline-marker', 'aria-hidden': 'true' }),
      h('div', { class: 'timeline-card' }, card),
    ]);
  });
  return h('ol', { class: 'block timeline' }, items);
}
