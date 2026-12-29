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
/* Aligned grids and the framework bindings (grid parity E40), no page: models in step, event names, the three bindings against stand-in frameworks. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../elements/drishti-grid-tools/src/drishti_index.js';
import { createGridModel, GRID_EVENTS } from '../../elements/drishti-grid-model/src/drishti_index.js';
import { VIEW_EVENTS } from '../../elements/drishti-grid-view/src/drishti_index.js';

const cols = () => [{ id: 'a', field: 'a', type: 'text', width: 100 }, { id: 'b', field: 'b', type: 'number', width: 100 }, { id: 'c', field: 'c', type: 'number', width: 100 }];
const mk = (c) => ({ model: createGridModel({ columns: c || cols(), rows: [{ a: 'x', b: 1, c: 2 }] }) });

test('alignGrids: width, place, pin and visibility go to the other grids by id; both ways; release stops it', () => {
  const g1 = mk(), g2 = mk(), g3 = mk(cols().slice(0, 2));
  const h = T.alignGrids([g1, g2, g3], { scroll: false });
  g1.model.columns.setWidth('b', 222);
  assert.equal(g2.model.columns.get('b').width, 222);
  assert.equal(g3.model.columns.get('b').width, 222);
  g2.model.columns.move('c', 0);
  assert.deepEqual(g1.model.columns.cols.map((c) => c.id), ['c', 'a', 'b']);
  assert.deepEqual(g3.model.columns.cols.map((c) => c.id), ['a', 'b'], 'a grid without the column keeps its own');
  g1.model.columns.pin('a', 'left');
  assert.equal(g2.model.columns.get('a').pinned, 'left');
  g2.model.columns.setVisible('b', false);
  assert.equal(g1.model.columns.get('b').hidden, true);
  g3.model.columns.setVisible('b', true);
  assert.equal(g1.model.columns.get('b').hidden, false);
  h.release();
  g1.model.columns.setWidth('a', 333);
  assert.notEqual(g2.model.columns.get('a').width, 333);
});

test('alignGrids: what limits the parts carried', () => {
  const g1 = mk(), g2 = mk();
  T.alignGrids([g1, g2], { scroll: false, what: ['width'] });
  g1.model.columns.setWidth('a', 150); g1.model.columns.setVisible('b', false);
  assert.equal(g2.model.columns.get('a').width, 150);
  assert.ok(!g2.model.columns.get('b').hidden);
});

test('event names: eventName, propEvent; every grid and view event has a DOM name', () => {
  assert.equal(T.eventName('cellClicked'), 'drishti:cell-clicked');
  assert.equal(T.propEvent('onCellClicked'), 'cellClicked');
  assert.equal(T.propEvent('options'), null);
  assert.ok(GRID_EVENTS.concat(VIEW_EVENTS).every((n) => /^drishti:[a-z]+(-[a-z]+)*$/.test(T.eventName(n))));
});

// a stand-in element: the DOM calls the bindings make
const el = () => { const l = {}, a = {}; return { options: null, a: a, l: l, getAttribute: (k) => (k in a ? a[k] : null), setAttribute: (k, v) => { a[k] = v; },
  addEventListener: (n, f) => { (l[n] = l[n] || []).push(f); }, removeEventListener: (n, f) => { l[n] = (l[n] || []).filter((x) => x !== f); },
  fire: (n, d) => (l[n] || []).slice().forEach((f) => f({ detail: d })) }; };

test('bindGrid: options once, attributes, listeners swapped and released', () => {
  const e = el(), seen = [], b = T.bindGrid(e, { options: { rows: 1 }, layout: 'terminal', density: 'compact', on: { cellClicked: (d) => seen.push(d.x) } });
  assert.deepEqual(e.options, { rows: 1 }); assert.equal(e.a.layout, 'terminal');
  e.fire('drishti:cell-clicked', { x: 1 });
  const o2 = e.options; b.set({ options: o2, on: { cellClicked: (d) => seen.push('n' + d.x) } });
  assert.equal(e.options, o2);
  e.fire('drishti:cell-clicked', { x: 2 });
  assert.deepEqual(seen, [1, 'n2']);
  b.release(); e.fire('drishti:cell-clicked', { x: 3 });
  assert.deepEqual(seen, [1, 'n2']);
});

test('reactGrid, vueGrid and angularGrid drive the same binding', () => {
  // React stand-in: hooks run in order, effects after the render
  const effects = [], refs = [];
  const React = { forwardRef: (f) => f, useRef: (v) => { const r = { current: v }; refs.push(r); return r; }, useImperativeHandle: () => {}, useEffect: (f) => effects.push(f),
    createElement: (tag, p) => ({ tag: tag, p: p }) };
  const C = T.reactGrid(React), e = el(), seen = [];
  const node = C({ options: { r: 1 }, layout: 'panel', onCellClicked: (d) => seen.push(d.k), className: 'g' }, null);
  assert.equal(node.tag, ['drishti', 'grid'].join('-')); assert.equal(node.p.class, undefined, 'className is added by the binding, not by the markup');
  refs[0].current = e; refs[1] = refs[1];
  effects.forEach((f) => f());
  assert.deepEqual(e.options, { r: 1 }); assert.equal(e.a.layout, 'panel');
  e.fire('drishti:cell-clicked', { k: 5 }); assert.deepEqual(seen, [5]);
  // Vue stand-in
  const hooks = {}, Vue = { defineComponent: (c) => c, ref: (v) => ({ value: v }), onMounted: (f) => { hooks.mount = f; }, onBeforeUnmount: (f) => { hooks.unmount = f; },
    watch: (src, f) => { hooks.watch = f; }, h: (tag) => ({ tag: tag }) };
  const V = T.vueGrid(Vue, ['cellClicked']), emitted = [], e2 = el();
  assert.deepEqual(V.emits, ['cell-clicked']);
  const render = V.setup({ options: { v: 1 }, layout: 'terminal' }, { emit: (n, d) => emitted.push([n, d]), expose: () => {} });
  assert.equal(render().tag, ['drishti', 'grid'].join('-'));
  // the ref the render gave is the Vue ref: set it through the setup's closure by mounting with the element
  const ctxRef = { value: e2 };
  const V2 = T.vueGrid({ ...Vue, ref: () => ctxRef }, ['cellClicked']);
  V2.setup({ options: { v: 1 }, layout: 'terminal' }, { emit: (n, d) => emitted.push([n, d]), expose: () => {} });
  hooks.mount();
  assert.deepEqual(e2.options, { v: 1 });
  e2.fire('drishti:cell-clicked', { q: 1 }); assert.deepEqual(emitted, [['cell-clicked', { q: 1 }]]);
  hooks.unmount(); e2.fire('drishti:cell-clicked', { q: 2 }); assert.equal(emitted.length, 1);
  // Angular: handlers run through the zone
  const e3 = el(), runs = [], a = T.angularGrid(e3, (f) => { runs.push(1); return f(); }), got = [];
  a.set({ options: { n: 1 }, on: { cellClicked: (d) => got.push(d.z) } });
  e3.fire('drishti:cell-clicked', { z: 9 });
  assert.deepEqual(got, [9]); assert.equal(runs.length, 1); a.release();
});
