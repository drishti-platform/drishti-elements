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
/* drishti-kits, no page: the kit table is the web-component contract, the one binding (attributes, properties, listeners, the wait for a
   definition), the React and Vue kits (the library's parts) against stand-in frameworks, the Svelte action, components in grid cells, and the
   grid's earlier bindings as warned aliases that take only the binding. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as E from '../../elements/drishti-kits/src/drishti_index.js';
import * as KR from '../../elements/drishti-kits/src/drishti_kits-react.js';
import * as KV from '../../elements/drishti-kits/src/drishti_kits-vue.js';
import * as T from '../../elements/drishti-grid-tools/src/drishti_index.js';
import { deprecations, resetDeprecations } from '../../elements/drishti-kernel/src/drishti_index.js';

const K = Object.assign({}, E, KR, KV);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const GRID = ['drishti', 'grid'].join('-');

/* A stand-in element: attributes, listeners and properties as the DOM keeps them. */
function el(tag, registry) {
  const a = {}, l = {};
  const doc = registry ? { defaultView: { customElements: registry } } : undefined;
  const c = new Set();
  return { localName: tag, a: a, l: l, ownerDocument: doc, classList: { add: (x) => c.add(x), remove: (x) => c.delete(x), contains: (x) => c.has(x), list: c },
    getAttribute: (k) => (k in a ? a[k] : null), setAttribute: (k, v) => { a[k] = String(v); }, removeAttribute: (k) => { delete a[k]; },
    addEventListener: (n, f) => { (l[n] = l[n] || []).push(f); }, removeEventListener: (n, f) => { l[n] = (l[n] || []).filter((x) => x !== f); },
    fire: (n, d) => (l[n] || []).slice().forEach((f) => f({ type: n, detail: d })) };
}

test('the kit table is the contract of docs/WEB_COMPONENTS.md: every element, its attributes, properties and events', () => {
  const page = readFileSync(join(ROOT, 'docs', 'WEB_COMPONENTS.md'), 'utf8');
  const count = Number(/\*\*(\d+) custom elements\*\*/.exec(page)[1]);
  assert.equal(K.KIT_ELEMENTS.length, count);
  const tags = K.KIT_ELEMENTS.map((e) => e.tag);
  assert.equal(new Set(tags).size, tags.length);
  for (const e of K.KIT_ELEMENTS) {
    assert.ok(page.includes('#### `<' + e.tag + '>`'), e.tag);
    assert.equal(e.name, e.tag.split('-').map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(''));
    assert.ok(e.attributes.every((x) => e.properties.indexOf(x) < 0), e.tag + ': an attribute that is also a property is set as a property');
  }
  const g = K.kitElement(GRID);
  assert.deepEqual([g.attributes, g.properties, g.events], [['density', 'layout'], ['options'], ['drishti:ready']]);
  assert.deepEqual(K.kitElement('drishti-select').properties, ['disabled', 'options', 'value']);
  assert.ok(K.kitElement('drishti-select').attributes.includes('as-of'));
  assert.equal(K.kitElement('no-such-element'), null);
});

test('names: camel and kebab, the handler of an event and the event of a handler', () => {
  assert.equal(K.camelName('as-of'), 'asOf'); assert.equal(K.kebabName('cellClicked'), 'cell-clicked');
  assert.equal(K.handlerName('drishti:load-failed'), 'onLoadFailed');
  assert.equal(K.handlerName('elements-view:painted'), 'onPainted');
  assert.equal(K.handlerEvent('onPainted', K.kitElement('elements-view')), 'elements-view:painted');
  assert.equal(K.handlerEvent('onCellClicked', K.kitElement(GRID)), 'drishti:cell-clicked');
  assert.equal(K.handlerEvent('onShellOpen', K.kitElement('elements-shell')), 'drishti:shell-open');
  assert.equal(K.handlerEvent('once', null), null);
});

test('values sort into listeners, properties and attributes; markup attributes are text; reserved names stay out', () => {
  const spec = K.kitElement('drishti-select'), f = () => {};
  const s = K.sortValues({ asOf: '2026-12-29', 'options-json': '{}', native: true, value: 'x', options: { items: [] }, onChange: f, className: 'c', children: 'k', nonsense: 1 }, spec);
  assert.deepEqual(Object.keys(s.attrs).sort(), ['as-of', 'native', 'options-json']);
  assert.deepEqual(Object.keys(s.props).sort(), ['options', 'value']);
  assert.deepEqual(s.on, { 'drishti:change': f });
  assert.deepEqual(K.markupAttributes({ native: true, readonly: false, label: 'Desk', placeholder: null, mode: 3 }, spec), { native: '', label: 'Desk', mode: '3' });
  assert.equal(K.attributeText({}), null);
});

test('bindElement: attributes written and taken off, properties set once by identity, listeners called with (detail, event) and released', () => {
  const e = el(GRID), seen = [], opts = { rows: [] };
  const b = K.bindElement(e, { options: opts, layout: 'terminal', density: 'compact', onCellClicked: (d, ev) => seen.push([d.x, ev.type]) });
  assert.equal(e.options, opts); assert.deepEqual(e.a, { layout: 'terminal', density: 'compact' });
  e.fire('drishti:cell-clicked', { x: 1 });
  let sets = 0;
  Object.defineProperty(e, 'options', { set: () => { sets += 1; }, get: () => opts, configurable: true });
  b.set({ options: opts, layout: 'terminal', onCellClicked: (d) => seen.push(['n', d.x]) });
  assert.equal(sets, 0, 'the same options object is not set again');
  assert.deepEqual(e.a, { layout: 'terminal' }, 'an attribute the binding wrote goes when its value goes');
  e.fire('drishti:cell-clicked', { x: 2 });
  assert.equal(e.l['drishti:cell-clicked'].length, 1, 'one listener per event, its handler swapped');
  b.set({ options: { rows: [1] }, layout: 'terminal' });
  assert.equal(sets, 1);
  assert.equal((e.l['drishti:cell-clicked'] || []).length, 0, 'a handler that went takes its listener with it');
  e.classList.add('dg-own');
  b.set({ className: 'a b' }); b.set({ className: 'b c' });
  assert.deepEqual([...e.classList.list].sort(), ['b', 'c', 'dg-own'], 'only the classes the binding added are taken off');
  b.set({ onReady: (d) => seen.push(['ready', d]) });
  b.release();
  e.fire('drishti:ready', 1);
  assert.deepEqual(seen, [[1, 'drishti:cell-clicked'], ['n', 2]]);
});

test('bindElement waits for the definition before it sets a property, and run wraps each handler', async () => {
  let define;
  const defined = new Promise((r) => { define = r; }), known = new Set();
  const registry = { get: (t) => known.has(t) || undefined, whenDefined: () => defined };
  const CHART = ['drishti', 'chart'].join('-'), e = el(CHART, registry), runs = [];
  const b = K.bindElement(e, { options: { a: 1 }, mode: 'light', onReady: () => runs.push('h') }, { run: (f) => { runs.push('run'); return f(); } });
  assert.equal(e.options, undefined, 'not before the element is defined: an own property would hide its setter');
  assert.equal(e.a.mode, 'light');
  b.set({ spec: { s: 1 }, mode: 'light', onReady: () => runs.push('h') });
  known.add(CHART); define(); await defined; await Promise.resolve();
  assert.deepEqual([e.options, e.spec], [{ a: 1 }, { s: 1 }]);
  e.fire('drishti:ready', {});
  assert.deepEqual(runs, ['run', 'h']);
});

/* React stand-in: hooks in order, effects after the render. */
function standInReact() {
  const effects = [], refs = [];
  const React = { forwardRef: (f) => { const c = (p) => f(p, null); return c; }, useRef: (v) => { const r = { current: v }; refs.push(r); return r; },
    useImperativeHandle: () => {}, useEffect: (f) => effects.push(f), createElement: (tag, p, children) => ({ tag: tag, p: p, children: children }) };
  return { React, effects, refs };
}

test('reactKit: a component per element, attributes in the markup, the rest bound after the render', () => {
  const { React, effects, refs } = standInReact();
  const kit = K.reactKit(React);
  for (const e of K.KIT_ELEMENTS) { assert.equal(typeof kit[e.name], 'function', e.name); assert.equal(kit[e.name].displayName, e.name); }
  const seen = [], opts = { items: ['a'] };
  const node = kit.DrishtiSelect({ label: 'Desk', native: true, readonly: false, options: opts, value: 'a', onChange: (d) => seen.push(d), className: 'w', style: { width: 1 }, 'data-k': 'v', 'aria-label': 'Desk', children: 'x' });
  assert.equal(node.tag, 'drishti-select');
  assert.deepEqual(Object.keys(node.p).sort(), ['aria-label', 'data-k', 'label', 'native', 'ref', 'style']);
  assert.deepEqual([node.p.native, node.children], ['', 'x']);
  const e = el('drishti-select');
  e.classList.add('di-own');
  refs[0].current = e;
  effects.forEach((f) => f());
  assert.deepEqual([...e.classList.list], ['di-own', 'w'], 'className adds its classes; the element keeps its own');
  assert.deepEqual([e.options, e.value], [opts, 'a']);
  e.fire('drishti:change', { value: 'b' });
  assert.deepEqual(seen, [{ value: 'b' }]);
  const other = kit.component('my-grid', GRID);
  assert.equal(other({ layout: 'panel' }).p.layout, 'panel');
});

test('vueKit: props are the attributes (camelCase) and properties, the element\'s events are emitted, other listeners reach drishti:<name>', () => {
  const hooks = {}, elRef = { value: null };
  const Vue = { defineComponent: (c) => c, ref: () => elRef, onMounted: (f) => { hooks.mount = f; }, onBeforeUnmount: (f) => { hooks.unmount = f; },
    watch: (src, f) => { hooks.watch = [src, f]; }, h: (tag, p) => ({ tag: tag, p: p }) };
  const kit = K.vueKit(Vue);
  const C = kit.DrishtiGrid;
  assert.deepEqual(Object.keys(C.props).sort(), ['density', 'layout', 'options']);
  assert.deepEqual(C.emits, ['ready']);
  assert.deepEqual(Object.keys(kit.DrishtiCode.props).includes('asOf'), true);
  const emitted = [], clicks = [], props = { options: { r: 1 }, layout: 'terminal', density: undefined };
  const render = C.setup(props, { emit: (n, d) => emitted.push([n, d]), expose: () => {}, attrs: { class: 'g', onCellClicked: (d) => clicks.push(d) } });
  const vnode = render();
  assert.deepEqual([vnode.tag, vnode.p.class, vnode.p.layout, 'onCellClicked' in vnode.p], [GRID, undefined, 'terminal', false]);
  elRef.value = el(GRID);
  hooks.mount();
  assert.ok(elRef.value.classList.contains('g'));
  assert.deepEqual(elRef.value.options, { r: 1 });
  elRef.value.fire('drishti:ready', { grid: 1 }); elRef.value.fire('drishti:cell-clicked', { k: 2 });
  assert.deepEqual([emitted, clicks], [[['ready', { grid: 1 }]], [{ k: 2 }]]);
  props.layout = 'panel'; hooks.watch[1]();
  assert.equal(elRef.value.a.layout, 'panel');
  hooks.unmount(); elRef.value.fire('drishti:ready', {});
  assert.equal(emitted.length, 1);
  assert.deepEqual(K.vueComponent(Vue, GRID, { events: ['cellClicked', 'drishti:row-selected'] }).emits, ['cell-clicked', 'row-selected']);
});

test('elementAction: the Svelte action binds, updates and lets go', () => {
  const e = el('drishti-tree'), seen = [];
  const a = K.elementAction(e, { data: [1], mode: 'org', onReady: (d) => seen.push(d) });
  assert.deepEqual([e.data, e.a.mode], [[1], 'org']);
  a.update({ data: [2], onReady: (d) => seen.push(d) });
  assert.equal(e.a.mode, undefined);
  e.fire('drishti:ready', 'r'); a.destroy(); e.fire('drishti:ready', 's');
  assert.deepEqual([e.data, seen], [[2], ['r']]);
});

test('the grid\'s earlier framework bindings work through the kits and warn once each', () => {
  resetDeprecations();
  const { React } = standInReact();
  T.reactGrid(React); T.reactGrid(React);
  T.bindGrid(el(GRID), {});
  T.angularGrid(el(GRID));
  T.vueGrid({ defineComponent: (c) => c, ref: () => ({ value: null }), onMounted() {}, onBeforeUnmount() {}, watch() {}, h: () => ({}) }, ['cellClicked']);
  assert.deepEqual(deprecations().map((d) => [d.name, d.removedIn]), [['reactGrid', '6.0.0'], ['bindGrid', '6.0.0'], ['angularGrid', '6.0.0'], ['vueGrid', '6.0.0']]);
  const e = el(GRID), b = T.bindGrid(e, { layout: 'terminal', options: { o: 1 } });
  b.set({ on: { cellClicked: () => {} } });
  assert.deepEqual([e.a.layout, e.options], ['terminal', { o: 1 }], 'a layout or options left out keeps the one set before');
});

test('the entry holds the binding, the table, the action and the cell helpers; React and Vue are parts the grid tools never load', () => {
  assert.deepEqual(['reactKit', 'vueKit', 'reactComponent', 'vueComponent'].filter((n) => n in E), []);
  const lib = JSON.parse(readFileSync(join(ROOT, 'elements', 'drishti-kits', 'drishti_library.json'), 'utf8'));
  assert.deepEqual(Object.keys(lib.parts), ['react', 'vue']);
  const tools = readFileSync(join(ROOT, 'elements', 'drishti-grid-tools', 'src', 'drishti_tools-frameworks.js'), 'utf8');
  assert.deepEqual(tools.match(/drishti-kits\/src\/[\w.-]+/g), ['drishti-kits/src/drishti_index.js']);
});

test('componentCell: a component per cell, taken down once its node has left the page; componentEditor answers the value set', () => {
  const ups = [], downs = [];
  const doc = { defaultView: null, createElement: () => { const n = { isConnected: false, attrs: {}, setAttribute: (k, v) => { n.attrs[k] = v; } }; return n; } };
  const cell = E.componentCell((host, props) => { ups.push(props); return () => downs.push(props.text); });
  const a = cell.render({ value: 1, text: 'one', row: { r: 1 }, doc: doc }), b = cell.render({ value: 2, text: 'two', row: { r: 2 }, doc: doc });
  assert.deepEqual([ups.map((p) => p.text), 'data-kit-cell' in a.attrs], [['one', 'two'], true]);
  a.isConnected = true; b.isConnected = true;
  assert.equal(cell.sweep(), 0);
  a.isConnected = false;
  assert.equal(cell.sweep(), 1); assert.deepEqual(downs, ['one']); assert.equal(cell.count(), 1);
  const c = cell.render({ value: 3, text: 'three', row: {}, doc: doc });
  assert.equal(cell.sweep(), 0, 'a cell not yet on the page gets one more look');
  assert.equal(cell.sweep(), 1); assert.deepEqual(downs, ['one', 'three']);
  assert.equal(c.isConnected, false);
  let commits = 0;
  const seen = [], make = E.componentEditor((host, props) => { seen.push(props); return () => seen.push('down'); });
  const ed = make({ host: {}, value: 'Rates', column: { id: 'desk' }, label: 'Desk, row 1', commit: () => { commits += 1; }, cancel: () => {} });
  assert.equal(ed.getValue(), 'Rates');
  seen[0].setValue('Credit'); seen[0].commit();
  assert.deepEqual([ed.getValue(), commits, seen[0].label], ['Credit', 1, 'Desk, row 1']);
  ed.destroy(); ed.destroy();
  assert.deepEqual(seen.slice(1), ['down']);
});
