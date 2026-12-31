/*
 * Drishti Elements
 *
 * Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>.
 * All rights reserved.
 *
 * PROPRIETARY.
 *
 * This file is the proprietary property of Ashutosh Sinha.
 * Copying, use, modification or distribution of this file, via any medium,
 * is not permitted except with the express prior written permission of the
 * copyright holder.
 *
 * See the LICENSE file in the root of this repository.
 */
/* The drag layer bound to a painted view (Elements 5.3; ViewModel contract 1.13): every panel whose PanelView offers a move, a reorder, a
   drag or a drop is registered with the view's one DragLayer, its items found by the kind (a board's cards by data-id and its cells by
   data-column; any other kind's rows by data-dv-key, which its painter writes from the row key), and marked again each time the panel's
   body is drawn (a MutationObserver, once per frame). The layer's events go out through the view's own emit, so a page hears
   `elements-view:move`, `elements-view:reorder`, `elements-view:drop` and `elements-view:move-to`, and the view's answerMove reaches the
   layer. Nothing is bound for a view whose panels offer none of them. */
import { DragLayer } from './drishti_drag-layer.js';
import { dragFacts } from './drishti_drag-model.js';

/** The way the layer reads a board drawn by drishti-views-board. */
export const BOARD_ADAPTER = Object.freeze({ items: '[data-id]', keyOf: (el) => el.getAttribute('data-id'), slots: '[data-column]', roving: false });

/**
 * The panels of a ViewModel that offer something to the drag layer, nested groups and sections included: [{facts, panel}].
 * @param {Object} vm
 * @returns {Array<{facts: Object, panel: Object}>}
 */
export function dragPanels(vm) {
  const out = [];
  const walk = (v) => {
    if (!v || typeof v !== 'object') { return; }
    if (Array.isArray(v)) { v.forEach(walk); return; }
    const f = typeof v.kind === 'string' ? dragFacts(v) : null;
    if (f) { out.push({ facts: f, panel: v }); }
    ['panels', 'children', 'sections'].forEach((k) => { if (Array.isArray(v[k])) { walk(v[k]); } });
  };
  walk(vm && vm.panels);
  return out;
}

/**
 * Binds the drag layer to a view handle: {root, vm, frames: Map<id, {element}>, emit(name, detail)}. Answers null when no panel offers a
 * drag, else {layer, update(vm), answer(panel, key, result), destroy()}.
 * @param {{root: Element, vm: Object, frames: Map<string, {element: Element}>, emit: function(string, Object): boolean}} view
 * @returns {?{layer: DragLayer, update: function(Object): void, answer: function(string, string, Object): void, destroy: function(): void}}
 */
export function viewDrag(view) {
  if (!dragPanels(view.vm).length) { return null; }
  const layer = new DragLayer(view.root, { emit: (n, d) => view.emit(n, d) });
  const win = view.root.ownerDocument.defaultView || {};
  const watched = new Map();             // id -> {el, observer}
  const raf = typeof win.requestAnimationFrame === 'function' ? (fn) => win.requestAnimationFrame(fn) : (fn) => fn();
  const bind = (vm) => {
    const seen = new Set();
    dragPanels(vm).forEach(({ facts }) => {
      const fr = view.frames.get(facts.panel);
      if (!fr || !fr.element) { return; }
      seen.add(facts.panel);
      layer.panel(facts.panel, fr.element, facts, facts.kind === 'board' ? BOARD_ADAPTER : undefined);
      const had = watched.get(facts.panel);
      if (had && had.el === fr.element) { return; }
      if (had && had.observer) { had.observer.disconnect(); }
      let queued = false;
      const observer = typeof win.MutationObserver === 'function' ? new win.MutationObserver(() => {
        if (queued) { return; }
        queued = true;
        raf(() => { queued = false; layer.refresh(facts.panel); });
      }) : null;
      if (observer) { observer.observe(fr.element, { childList: true, subtree: true }); }
      watched.set(facts.panel, { el: fr.element, observer: observer });
    });
    watched.forEach((w, id) => { if (!seen.has(id)) { if (w.observer) { w.observer.disconnect(); } watched.delete(id); layer.forget(id); } });
  };
  bind(view.vm);
  return {
    layer: layer,
    update(vm) { bind(vm); },
    answer(panel, key, result) { layer.answer(panel, key, result); },
    destroy() { watched.forEach((w) => { if (w.observer) { w.observer.disconnect(); } }); watched.clear(); layer.destroy(); },
  };
}
