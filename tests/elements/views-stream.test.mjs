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
/* The streaming ops of a view's patches (skeleton, panel-add, panel-replace, done, error) over a small stand-in for the DOM: every op has a fire
   case, a place reserved holds its height until done, a panel drawn again keeps its element, the limits refuse in words, everything said goes
   in as text. The browser test of the painted result is tests/test_views_stream_browser.py. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as V_0 from '../../elements/drishti-views-core/src/drishti_index.js';
import * as V_1 from '../../elements/drishti-views-spec/src/drishti_index.js';
const V = { ...V_0, ...V_1 };
import { ViewHandle } from '../../elements/drishti-views-core/src/drishti_index.js';

class El {
  constructor(tag) { this.tag = tag; this.children = []; this.attrs = {}; this.style = {}; this.className = ''; this.textContent = ''; this.parent = null; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  removeAttribute(k) { delete this.attrs[k]; }
  appendChild(c) { c.parent = this; this.children.push(c); return c; }
  replaceWith(n) { const i = this.parent.children.indexOf(this); n.parent = this.parent; this.parent.children[i] = n; this.parent = null; }
  remove() { if (this.parent) { this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = null; } }
}
function fake() {
  const doc = { createElement: (t) => new El(t) };
  const events = [], frames = new Map(), root = new El('div');
  const ctx = { doc: doc, frame: (c, panel) => { const f = { element: new El('section'), panel: panel, draws: 1, sees: panel.data && panel.data.dataset ? !!view.datasets.get(panel.data.dataset) : null, draw(p) { this.panel = p; this.draws++; } }; f.element.setAttribute('data-panel', panel.id); return f; } };
  const view = { ctx: ctx, frames: frames, vm: { panels: [], datasets: {} }, datasets: new Map(), dataEnv: {}, addDatasets: (d) => ViewHandle.prototype.addDatasets.call(view, d), root: root, stats: {}, emit: (n, d) => events.push([n, d]) };
  return { s: new V.Patcher(view), view: view, events: events, root: root };
}
const apply = (f, p) => f.s.apply(p);

test('the streaming ops are part of the protocol, and the limits are the contract\'s', () => {
  assert.deepEqual(V.STREAM_OPS.slice(), ['skeleton', 'panel-add', 'panel-replace', 'done', 'error']);
  V.STREAM_OPS.forEach((o) => assert.ok(V.OPS.includes(o), o));
  assert.equal(V.STREAM_LIMITS.maxPanels, 200);
  assert.deepEqual(V.streamProblems({ op: 'skeleton', panels: [{ id: 'a', height: 120, title: 'Rates' }] }), []);
  assert.match(V.streamProblems({ op: 'skeleton', panels: [{ id: 'a', height: 99999 }] })[0], /height is a number from 0 to 4000/);
  assert.match(V.streamProblems({ op: 'skeleton' })[0], /needs panels/);
  assert.match(V.streamProblems({ op: 'panel-add' })[0], /needs a panel with an id/);
  assert.match(V.streamProblems({ op: 'error', message: 'x'.repeat(501) })[0], /over 500 characters/);
  assert.match(V.streamProblems({ op: 'strip' })[0], /not a streaming op/);
});

test('skeleton reserves a place per panel with its height, once, and busy is marked', () => {
  const f = fake();
  assert.equal(apply(f, { op: 'skeleton', panels: [{ id: 'a', height: 120, title: 'Rates' }, { id: 'b', height: 80 }] }), true);
  const box = f.root.children[0];
  assert.equal(box.attrs['aria-busy'], 'true'); assert.equal(box.children.length, 2);
  assert.equal(box.children[0].style.minHeight, '120px'); assert.equal(box.children[0].children[0].textContent, 'Rates');
  assert.equal(apply(f, { op: 'skeleton', panels: [{ id: 'a' }] }), false);                      // the same place twice: nothing new
  assert.equal(box.children.length, 2);
});

test('panel-add draws the panel in its reserved place, holding the height until done', () => {
  const f = fake();
  apply(f, { op: 'skeleton', panels: [{ id: 'a', height: 120 }, { id: 'b', height: 80 }] });
  assert.equal(apply(f, { op: 'panel-add', panel: { id: 'b', kind: 'text', title: 'B' } }), true);
  const box = f.root.children[0];
  assert.equal(box.children[1].attrs['data-panel'], 'b'); assert.equal(box.children[1].style.minHeight, '80px');   // b is drawn in its own place, not at the end
  assert.equal(box.children[0].className, 'dv-panel dv-skeleton');
  assert.equal(f.view.vm.panels.length, 1);
  apply(f, { op: 'panel-add', panel: { id: 'a', kind: 'text' } });
  assert.equal(box.children[0].attrs['data-panel'], 'a');
  apply(f, { op: 'done' });
  assert.equal(box.children[0].style.minHeight, ''); assert.equal(box.attrs['aria-busy'], undefined);
});

test('panel-add with no place goes to the end; panel-replace draws a panel again in its element; replace of a panel not yet drawn draws it', () => {
  const f = fake();
  apply(f, { op: 'panel-add', panel: { id: 'a', kind: 'text', title: 'one' } });
  const el = f.view.frames.get('a').element;
  apply(f, { op: 'panel-replace', panel: { id: 'a', kind: 'text', title: 'two' } });
  assert.equal(f.view.frames.get('a').element, el); assert.equal(f.view.frames.get('a').draws, 2); assert.equal(f.view.vm.panels[0].title, 'two');
  assert.equal(apply(f, { op: 'panel-replace', panel: { id: 'z', kind: 'text' } }), true);
  assert.equal(f.root.children[0].children.length, 2);
});

test('error says its words as text in the place of the panel named, or at the end; done ends the stream and takes away the places nobody filled', () => {
  const f = fake();
  apply(f, { op: 'skeleton', panels: [{ id: 'a', height: 50 }, { id: 'b', height: 50 }, { id: 'c', height: 50 }] });
  apply(f, { op: 'error', place: 'a', message: '<b>no data</b>' });
  const box = f.root.children[0];
  assert.equal(box.children[0].attrs.role, 'alert'); assert.equal(box.children[0].textContent, '<b>no data</b>');
  apply(f, { op: 'error', message: 'the stream broke' });
  assert.equal(box.children[box.children.length - 1].textContent, 'the stream broke');
  apply(f, { op: 'done' });
  assert.equal(box.children.filter((c) => c.className.indexOf('dv-skeleton') >= 0).length, 0);
  const done = f.events.find((e) => e[0] === 'stream');
  assert.deepEqual(done[1], { done: true, panels: 0, unfilled: 2 });
  assert.equal(apply(f, { op: 'panel-add', panel: { id: 'late', kind: 'text' } }), false);                  // a stream that is done takes no more
});

test('the limits refuse in words and draw nothing of the refused op', () => {
  const f = fake();
  const many = Array.from({ length: 201 }, (_, i) => ({ id: 'p' + i }));
  assert.equal(apply(f, { op: 'skeleton', panels: many }), false);
  assert.equal(f.root.children.length, 0);
  const err = f.events.find((e) => e[0] === 'error');
  assert.equal(err[1].code, 'view.stream'); assert.match(err[1].problems[0], /over the limit 200/);
  for (let i = 0; i < 200; i++) { assert.equal(apply(f, { op: 'panel-add', panel: { id: 'q' + i, kind: 'text' } }), true); }
  assert.equal(apply(f, { op: 'panel-add', panel: { id: 'q200', kind: 'text' } }), false);
  assert.match(f.events.filter((e) => e[0] === 'error').pop()[1].problems[0], /pass 200 panels/);
  assert.equal(f.view.stats.refused, 2);
});

test('frames carry streaming ops in their arrival order (none is conflated away)', () => {
  const r = V.conflate([{ op: 'skeleton', panels: [{ id: 'a' }] }, { op: 'panel-add', panel: { id: 'a' } }, { op: 'panel-replace', panel: { id: 'a' } }, { op: 'done' }]);
  assert.equal(r.conflated, 0); assert.deepEqual(r.patches.map((p) => p.op), ['skeleton', 'panel-add', 'panel-replace', 'done']);
});

const ROWS = { key: ['id'], fields: [{ name: 'id', type: 'string' }, { name: 'n', type: 'number' }], values: [['A', 1], ['B', 2]] };

test('a streamed grid, chart and live panel find their datasets: they arrive with the panel, before it is drawn', () => {
  const f = fake();
  apply(f, { op: 'skeleton', panels: [{ id: 'g', height: 100 }, { id: 'c', height: 100 }, { id: 'l', height: 100 }] });
  assert.equal(apply(f, { op: 'panel-add', panel: { id: 'g', kind: 'grid', data: { dataset: 'trades' } }, datasets: { trades: ROWS } }), true);
  assert.equal(apply(f, { op: 'panel-add', panel: { id: 'c', kind: 'chart', data: { dataset: 'by', type: 'bar' } }, datasets: { by: ROWS } }), true);
  assert.equal(apply(f, { op: 'panel-add', panel: { id: 'l', kind: 'live', data: { dataset: 'feed' } }, datasets: { feed: { live: { table: 'T' } } } }), true);
  ['g', 'c', 'l'].forEach((id) => assert.equal(f.view.frames.get(id).sees, true, id));
  assert.deepEqual(Object.keys(f.view.vm.datasets).sort(), ['by', 'feed', 'trades']);
});

test('a dataset the view has keeps its rows; panel-replace may bring one; a panel without datasets draws as before', () => {
  const f = fake();
  apply(f, { op: 'panel-add', panel: { id: 'g', kind: 'grid', data: { dataset: 't' } }, datasets: { t: ROWS } });
  const first = f.view.datasets.get('t');
  apply(f, { op: 'panel-replace', panel: { id: 'g', kind: 'grid', data: { dataset: 't' } }, datasets: { t: { fields: [], values: [] }, u: ROWS } });
  assert.equal(f.view.datasets.get('t'), first); assert.ok(f.view.datasets.get('u'));
  assert.equal(apply(f, { op: 'panel-add', panel: { id: 'x', kind: 'text' } }), true);
});

test('datasets are checked within the limits', () => {
  assert.deepEqual(V.streamProblems({ op: 'panel-add', panel: { id: 'a' }, datasets: { t: ROWS } }), []);
  assert.match(V.streamProblems({ op: 'panel-add', panel: { id: 'a' }, datasets: [] })[0], /datasets is an object/);
  assert.match(V.streamProblems({ op: 'panel-add', panel: { id: 'a' }, datasets: { t: 3 } })[0], /dataset t is an object/);
  const big = { values: new Array(V.STREAM_LIMITS.maxDatasetRows + 1).fill([1]) };
  assert.match(V.streamProblems({ op: 'panel-replace', panel: { id: 'a' }, datasets: { t: big } })[0], /over the limit 50000/);
  const many = {}; for (let i = 0; i <= V.STREAM_LIMITS.maxDatasets; i++) { many['d' + i] = {}; }
  assert.match(V.streamProblems({ op: 'panel-add', panel: { id: 'a' }, datasets: many })[0], /over the limit 20/);
  const f = fake();
  assert.equal(apply(f, { op: 'panel-add', panel: { id: 'a', kind: 'grid' }, datasets: { t: big } }), false);   // refused, nothing drawn or added
  assert.equal(f.view.frames.size, 0); assert.equal(f.view.datasets.size, 0);
});

test('error names its place in text; a panel object there is not a place', () => {
  assert.deepEqual(V.streamProblems({ op: 'error', message: 'x', place: 'a' }), []);
  assert.match(V.streamProblems({ op: 'error', message: 'x', place: { id: 'a' } })[0], /place is the id of a panel/);
  const f = fake();
  apply(f, { op: 'skeleton', panels: [{ id: 'a' }, { id: 'b' }] });
  apply(f, { op: 'error', place: 'b', message: 'no' });
  const box = f.root.children[0];
  assert.equal(box.children[1].attrs.role, 'alert'); assert.equal(box.children[0].className, 'dv-panel dv-skeleton');
});

test('two panel-replace of one panel in one flush draw once, the newest; with datasets a replace is never conflated', () => {
  const same = V.conflate([{ op: 'panel-replace', panel: { id: 'a', n: 1 } }, { op: 'panel-replace', panel: { id: 'a', n: 2 } }, { op: 'panel-replace', panel: { id: 'a', n: 3 } }]);
  assert.equal(same.conflated, 2); assert.deepEqual(same.patches.map((p) => p.panel.n), [3]);
  const other = V.conflate([{ op: 'panel-replace', panel: { id: 'a', n: 1 } }, { op: 'panel-replace', panel: { id: 'b', n: 1 } }, { op: 'panel-replace', panel: { id: 'a', n: 2 } }]);
  assert.deepEqual(other.patches.map((p) => p.panel.id + p.panel.n), ['b1', 'a2']);
  const f = fake();
  apply(f, { op: 'skeleton', panels: [{ id: 'a', height: 10 }] });
  apply(f, { op: 'panel-add', panel: { id: 'a', kind: 'text' } });
  const frame = f.view.frames.get('a');
  const before = frame.draws;
  const later = [];
  f.view.options = {}; f.view.raf = (fn) => later.push(fn); f.view.el = { ownerDocument: { hidden: false } };
  f.s.push({ seq: 1, patches: [{ op: 'panel-replace', panel: { id: 'a', kind: 'text', n: 1 } }] });
  f.s.push({ seq: 2, patches: [{ op: 'panel-replace', panel: { id: 'a', kind: 'text', n: 2 } }] });
  later.splice(0).forEach((fn) => fn());
  assert.equal(frame.draws - before, 1, 'two frames in one flush: the panel is drawn once');
  assert.equal(frame.panel.n, 2, 'with the newest');
});

test('a panel-replace with datasets is never conflated', () => {
  const r = V.conflate([{ op: 'panel-replace', panel: { id: 'a' }, datasets: { d: ROWS } }, { op: 'panel-replace', panel: { id: 'a' }, datasets: { e: ROWS } }]);
  assert.equal(r.conflated, 0); assert.equal(r.patches.length, 2);
});

/** A view stand-in for the Patcher alone: a frame timer (16 ms), a clock the pace rule reads, a strip that counts its writes. */
function paced(options) {
  const w = { t: 0, q: [], writes: [], last: null };
  globalThis.requestAnimationFrame = (fn) => { w.q.push(fn); return w.q.length; };
  Date.now = () => w.t;
  const doc = { hidden: false, addEventListener() {}, removeEventListener() {} };
  const view = { options: options, el: { ownerDocument: doc }, stats: {}, vm: { strip: [] }, emit() {}, raf: (fn) => globalThis.requestAnimationFrame(fn),
    screen: { setCell: (i, c) => { w.writes.push(c); w.last = c; return true; } } };
  w.patcher = new V.Patcher(view);
  w.advance = (ms, each) => { for (let end = w.t + ms; w.t < end;) { w.t += 16; if (each) { each(); } const q = w.q; w.q = []; q.forEach((fn) => fn()); } };
  return w;
}

test('with liveMinMs a burst of 100 frames over 1 s paints at most 5 times and the last paint holds the newest values', () => {
  const real = Date.now;
  try {
    const w = paced({ liveMinMs: 250 });
    let i = 0;
    w.advance(1000, () => { for (let k = 0; k < 2 && i < 100; k++) { w.patcher.push({ seq: ++i, patches: [{ op: 'strip', index: 0, cell: { v: i } }] }); } });
    w.advance(500);
    assert.ok(w.patcher.view.stats.paints <= 5, 'paints: ' + w.patcher.view.stats.paints);
    assert.deepEqual(w.last, { v: 100 });
    assert.ok(w.writes[0].v <= 2, 'the first frame paints at once');
    w.patcher.stop();
  } finally { Date.now = real; }
});

test('without liveMinMs a frame paints in the next animation frame (unchanged)', () => {
  const real = Date.now;
  try {
    const w = paced({});
    w.patcher.push({ seq: 1, patches: [{ op: 'strip', index: 0, cell: { v: 1 } }] });
    w.patcher.push({ seq: 2, patches: [{ op: 'strip', index: 0, cell: { v: 2 } }] });
    assert.equal(w.writes.length, 0, 'nothing is drawn before the animation frame');
    w.advance(16);
    assert.equal(w.patcher.view.stats.paints, 1);
    assert.deepEqual(w.last, { v: 2 });
  } finally { Date.now = real; }
});
