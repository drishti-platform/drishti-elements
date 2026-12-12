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
/* What a painter takes from drishti-linked (S2: also the brush of each panel, its badge and "re-asking..." state, and the page's chip strip). The host builds one linked painter from a coordinator and hands it to the view as options.linked; the views
   core calls it for each panel it draws and never imports this library. For each panel it (1) registers the panel with the coordinator, with its mapping
   as the ViewModel gives it (a panel whose view says nothing stays out: no fallback is passed, E8), and (2) draws the panel's marks (Set 3): the pills
   in the title line and the inline note under it, from the last answer's marks (marksOf) or the marks the view itself carries. */
import { marksOf } from './drishti_marks.js';
import { staticUrl } from '../../drishti-kernel/src/drishti_index.js';
import { MarkPills, ROW_LISTING } from './drishti_mark-pills.js';
import { PanelBrush } from './drishti_brush-ui.js';
import { PanelState } from './drishti_panel-state.js';
import { ChipStrip } from './drishti_chips.js';

/** The sheet a view drawn inside a shadow root needs (the loader links it for a page that is not shadowed). */
export const SHEET = 'elements/drishti-linked/drishti_linked.css';

/**
 * A linked painter.
 * @param {{coordinator: Object, views: ?function(Object): ?Object, ask: ?function(Object): ?function(Object): Promise<Object>, now: ?function(): number, announce: ?function(string): void, strip: ?(boolean|{host: ?Element, group: ?string}), labels: ?function(string): string, brush: ?boolean}} o
 *   strip: the chip strip: false for none, {host} for where it goes (default: the top of the panels' container; it exists only on a page whose panels say `interact`); labels(field): a field's label; brush: false turns the dragging and picking off;
 *   coordinator: a LinkCoordinator; views(panel): the panel's FrameView, when the host keeps one; ask(panel): the panel's request function (the server's figures)
 * @returns {{coordinator: Object, panel: function(Object, Object): void, gone: function(string): void, pills: function(string): ?Object, dispose: function(): void}}
 */
export function linkedPainter(o) {
  const co = o.coordinator, slots = new Map(), group = (o.strip && o.strip.group) || 'page';
  let strip = null;
  const stripOf = (frame) => {
    if (strip || o.strip === false) { return strip; }
    const host = o.strip && o.strip.host ? o.strip.host : null, doc = frame.element.ownerDocument;
    strip = new ChipStrip(doc, co, { group: group, labels: o.labels, announce: o.announce, host: host });
    if (!host) { const par = frame.element.parentNode; if (par) { par.insertBefore(strip.el, par.firstChild); } else { Promise.resolve().then(() => { const p = frame.element.parentNode; if (p && !strip.el.parentNode) { p.insertBefore(strip.el, p.firstChild); } }); } }
    return strip;
  };
  const slot = (frame, panel) => {
    let s = slots.get(frame.id);
    if (!s) {
      const doc = frame.element.ownerDocument;
      Promise.resolve().then(() => {          // the frame is drawn before it is in the page: look again once it is
        const root = frame.element.getRootNode ? frame.element.getRootNode() : null;
        if (root && root.host && !root.querySelector('link[data-drishti-linked]')) { const l = doc.createElement('link'); l.rel = 'stylesheet'; l.href = staticUrl(SHEET); l.setAttribute('data-drishti-linked', ''); root.appendChild(l); }      // inside a shadow root: its own sheet
      });
      s = { frame: frame, marks: new MarkPills(doc, { title: panel.title || frame.id, now: o.now, announce: o.announce }), carried: null, registered: false, im: null, brush: null, state: null };
      frame.head.insertBefore(s.marks.el, frame.acts);
      frame.head.parentNode.insertBefore(s.marks.note, frame.head.nextSibling);
      slots.set(frame.id, s);
    }
    return s;
  };
  const draw = (s, m) => s.marks.set(m, { rowListing: ROW_LISTING.indexOf(s.frame.panel && s.frame.panel.kind) >= 0, title: (s.frame.panel && s.frame.panel.title) || s.frame.id });
  const off = co.onMarks((id, m) => { const s = slots.get(id); if (s) { draw(s, m); } });
  const offs = [off,
    co.onChange(() => slots.forEach((s) => { if (s.state) { s.state.refresh(); } })),
    co.onAsk((id, on) => { const s = slots.get(id); if (s && s.state) { s.state.asking(on); } }),
    co.onAnswered((id, a) => { const s = slots.get(id); if (s && s.state) { s.state.answered(a); if (s.brush) { s.brush.setHighlighted(Array.isArray(a.highlighted) ? a.highlighted : null); } } }),
    co.onSettled(() => slots.forEach((s) => { if (s.state) { s.state.release(); } }))];
  return {
    coordinator: co,
    /** the painter calls this each time it draws a panel */
    panel(frame, panel) {
      const s = slot(frame, panel);
      if (!s.registered) {
        s.registered = true;
        const im = co.register(panel, { view: o.views ? o.views(panel) : null, ask: o.ask ? o.ask(panel) : null });
        s.im = im;
        if (im && im.joins) {
          stripOf(frame);
          s.state = new PanelState(frame, co, { group: im.group, labels: o.labels, strip: () => strip });
        }
      }
      if (s.im && s.im.joins && o.brush !== false) {
        if (s.brush) { s.brush.update(panel, s.im); } else if (frame.body) { s.brush = new PanelBrush(frame, panel, s.im, { coordinator: co, announce: o.announce, labels: o.labels }); }
      }
      const given = marksOf({ stale: !!(panel.provenance && panel.provenance.stale) });       // the view's own word; every other mark comes from an answer
      draw(s, co.marksFor(frame.id) || given);
    },
    /** the painter calls this when a panel leaves the page */
    gone(id) { const s = slots.get(id); if (s) { s.marks.dispose(); if (s.brush) { s.brush.dispose(); } if (s.state) { s.state.dispose(); } slots.delete(id); } co.unregister(id); },
    /** the page's chip strip (null before a linked panel is drawn, or when the page has none) */
    strip() { return strip; },
    /** the brush of a panel (tests, the host) */
    brush(id) { const s = slots.get(id); return s && s.brush ? s.brush : null; },
    /** the pills of a panel (tests, the host) */
    pills(id) { const s = slots.get(id); return s ? s.marks : null; },
    dispose() { offs.forEach((f) => f()); Array.from(slots.keys()).forEach((id) => this.gone(id)); if (strip) { strip.dispose(); strip = null; } }
  };
}
