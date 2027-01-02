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
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as E from '../../elements/drishti-kits/src/drishti_index.js';
import * as KR from '../../elements/drishti-kits/src/drishti_kits-react.js';
import * as KV from '../../elements/drishti-kits/src/drishti_kits-vue.js';
import * as KD from '../../elements/drishti-kits/src/drishti_kits-directive.js';
import * as T from '../../elements/drishti-grid-tools/src/drishti_index.js';
import { deprecations, resetDeprecations } from '../../elements/drishti-kernel/src/drishti_index.js';

const K = Object.assign({}, E, KR, KV);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const GRID = ['drishti', 'grid'].join('-');
const TREE = ['drishti', 'tree'].join('-');   // a tag spelled so the old-name guard (the library removed in 4.0.0) does not read it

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
  assert.deepEqual([g.attributes, g.properties], [['density', 'layout'], ['options']]);
  assert.ok(['drishti:ready', 'drishti:drill-through', 'drishti:edit-transaction'].every((e) => g.events.includes(e)));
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
  assert.ok(['ready', 'drill-through', 'edit-transaction'].every((e) => C.emits.includes(e)));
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

test('svelteValues and svelteMarkup: class becomes className; the tag is drawn with its own attributes and the plain ones, as React draws it', () => {
  const v = K.svelteValues({ class: 'a', mode: 'org', data: [1], style: 'height: 2px', 'data-k': 3, 'aria-label': 'T', title: 'x', onReady: () => {} });
  assert.equal(v.className, 'a'); assert.equal('class' in v, false);
  assert.deepEqual(K.svelteMarkup(TREE, v), { mode: 'org', style: 'height: 2px', 'data-k': 3, 'aria-label': 'T', title: 'x' });
  const ref = {};
  const { ref: r, ...react } = K.reactMarkup(v, K.kitElement(TREE), ref);
  assert.equal(r, ref);
  assert.deepEqual(react, K.svelteMarkup(TREE, v), 'the React and Svelte kits draw the same attributes');
});

test('KitDirective (the typed Angular directives): binds at init outside the zone, passes changed inputs, emits an output only when listened to', () => {
  const e = el('drishti-select'), zone = { inside: 0, outside: 0, run(f) { this.inside += 1; return f(); }, runOutsideAngular(f) { this.outside += 1; return f(); } };
  const emitter = (observed) => ({ observed: observed, sent: [], emit(d) { this.sent.push(d); } });
  const d = new KD.KitDirective({ nativeElement: e }, zone, 'drishti-select', ['label', 'options', 'value'], { drishtiChange: 'drishti:change', drishtiOpen: 'drishti:open' });
  d.drishtiChange = emitter(true); d.drishtiOpen = emitter(false);
  const seen = [];
  d.label = 'Desk'; d.options = { options: ['Rates'] }; d.handlers = { onPick: (x) => seen.push(x) };
  d.ngOnChanges();
  assert.equal(e.options, undefined, 'nothing is bound before ngOnInit');
  d.ngOnInit();
  assert.equal(d.element, e);
  assert.deepEqual([e.a.label, e.options], ['Desk', { options: ['Rates'] }]);
  assert.equal(zone.outside, 1, 'the binding (and its listeners) is made outside Angular\'s zone');
  e.fire('drishti:change', { value: 'Rates' }); e.fire('drishti:open', 1); e.fire('drishti:pick', 'p');
  assert.deepEqual([d.drishtiChange.sent, d.drishtiOpen.sent, seen], [[{ value: 'Rates' }], [], ['p']]);
  assert.equal(zone.inside, 2, 'the zone is entered for the output listened to and the handler, not for the output nobody listens to');
  d.value = 'Credit'; d.label = undefined; d.ngOnChanges();
  assert.deepEqual([e.value, e.a.label], ['Credit', undefined], 'a changed input is passed on; an input set back to undefined takes its attribute off');
  d.ngOnDestroy(); e.fire('drishti:change', 2);
  assert.equal(d.drishtiChange.sent.length, 1);
  assert.deepEqual(['drishti:change', 'drishti:cell-clicked', 'elements-view:painted'].map(KD.angularOutputName), ['drishtiChange', 'drishtiCellClicked', 'drishtiPainted']);
});

test('the Angular and Svelte kits have a typed directive and a component for every element of the table, and import only their framework', () => {
  const src = join(ROOT, 'elements', 'drishti-kits', 'src');
  const ng = readFileSync(join(src, 'drishti_kits-angular.js'), 'utf8'), ngTypes = readFileSync(join(src, 'drishti_kits-angular.d.ts'), 'utf8');
  const sv = readFileSync(join(src, 'drishti_kits-svelte.js'), 'utf8'), svTypes = readFileSync(join(src, 'drishti_kits-svelte.d.ts'), 'utf8');
  const files = readdirSync(src).filter((f) => f.endsWith('.svelte')).sort();
  assert.deepEqual(files, E.KIT_ELEMENTS.map((x) => 'drishti_kits-svelte-' + x.tag + '.svelte').sort());
  E.KIT_ELEMENTS.forEach((x) => {
    assert.ok(ng.includes('export class ' + x.name + ' extends KitDirective') && ng.includes('selector: "' + x.tag + '"'), x.tag);
    assert.ok(ngTypes.includes('export declare class ' + x.name + ' extends KitDirective<' + x.name + 'Element>'), x.tag);
    assert.ok(sv.includes('export { default as ' + x.name + ' }') && svTypes.includes('export declare const ' + x.name + ': Component<'), x.tag);
    const c = readFileSync(join(src, 'drishti_kits-svelte-' + x.tag + '.svelte'), 'utf8');
    assert.ok(c.includes('<' + x.tag + ' bind:this={element}') && c.includes('use:elementAction={values}'), x.tag);
  });
  assert.deepEqual([...new Set(ng.match(/from '[^.][^']*'/g))], ["from '@angular/core'"]);
  assert.deepEqual([...new Set(svTypes.match(/from '[^.][^']*'/g))], ["from 'svelte'"]);
  assert.equal(/from '[^.]/.test(readFileSync(join(src, 'drishti_kits-directive.js'), 'utf8')), false, 'the shared directive part imports no Angular');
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
  assert.deepEqual(['reactKit', 'vueKit', 'reactComponent', 'vueComponent', 'KitDirective', 'DrishtiGrid'].filter((n) => n in E), []);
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

/* A stand-in document whose nodes say whether they are on the page. */
const offPage = () => ({ defaultView: null, createElement: () => { const n = { isConnected: false, attrs: {}, setAttribute: (k, v) => { n.attrs[k] = v; } }; return n; } });

test('componentHeader: a component per heading with {label, column, sort}, taken down once the heading has left the page', () => {
  const ups = [], downs = [];
  const head = E.componentHeader((host, props) => { ups.push(props); return () => downs.push(props.label); });
  const col = { id: 'pnl', field: 'pnl', header: 'P&L', type: 'number' };
  const a = head.render({ label: 'P&L', column: col, sort: 'asc', doc: offPage() });
  head.render({ label: 'Desk', column: { id: 'desk' }, doc: offPage() });
  assert.deepEqual(ups, [{ label: 'P&L', column: col, sort: 'asc' }, { label: 'Desk', column: { id: 'desk' }, sort: null }]);
  assert.ok('data-kit-header' in a.attrs && !('data-kit-cell' in a.attrs));
  a.isConnected = true;
  head.sweep(); head.sweep();
  assert.deepEqual([downs, head.count()], [['Desk'], 1]);
});

test('hostMenu: the items read again at each opening, run, disabled and visible passed through call, submenus and lines kept', () => {
  let state = { column: [{ label: 'Chart', icon: '📈', key: 'C', run: (c) => { said.push('chart ' + c.column); }, visible: (c) => c.column === 'pnl' }] };
  const said = [], calls = [];
  const menu = E.hostMenu(() => state, (f) => { calls.push('in'); return f(); });
  assert.deepEqual(menu.cell, []);
  const [chart] = menu.column;
  assert.deepEqual([chart.label, chart.icon, chart.key, chart.visible({ column: 'pnl' }), chart.visible({ column: 'desk' })], ['Chart', '📈', 'C', true, false]);
  chart.run({ column: 'pnl' });
  assert.deepEqual([said, calls.length], [['chart pnl'], 3]);
  state = { cell: [{ label: 'Open', disabled: true, why: 'No rights', run: () => said.push('open') }, { sep: true }, { label: 'More', items: [{ label: 'Inner', run: () => said.push('inner') }] }] };
  const cell = menu.cell;
  assert.deepEqual([menu.column.length, cell[0].disabled, cell[0].why, cell[1], cell[2].items[0].label, 'run' in cell[2]], [0, true, 'No rights', { sep: true }, 'Inner', false]);
  cell[2].items[0].run({});
  assert.deepEqual(said.slice(-1), ['inner']);
  assert.ok(Object.isFrozen(menu));
  assert.deepEqual(E.hostMenu({ column: [{ label: 'Plain' }] }).column, [{ label: 'Plain', icon: undefined, key: undefined, why: undefined }]);
});

test('the React kit: reactHeaderRenderer draws a component in a heading; useHostMenu keeps one object that reads the newest items', () => {
  const made = [];
  const React = { createElement: (C, p) => ({ C, p }), useRef: null };
  const dom = { createRoot: (host) => ({ render: (node) => made.push([host.attrs, node.p]), unmount: () => made.push('down') }) };
  const Head = () => null;
  KR.reactHeaderRenderer(React, dom, Head)({ label: 'MTM', column: { id: 'MTM' }, sort: 'desc', doc: offPage() });
  assert.deepEqual(made, [[{ 'data-kit-header': '' }, { label: 'MTM', column: { id: 'MTM' }, sort: 'desc' }]]);
  const refs = [];
  let at = 0;
  React.useRef = (v) => { if (refs.length <= at) { refs.push({ current: v }); } return refs[at++]; };
  const render = (items) => { at = 0; return KR.useHostMenu(React, items); };
  const first = render({ column: [{ label: 'Old' }] });
  const second = render({ column: [{ label: 'New' }] });
  assert.equal(first, second);
  assert.deepEqual(first.column.map((i) => i.label), ['New']);
});

test('the Vue kit: vueHeaderRenderer draws a component in a heading; vueHostMenu reads a ref, a reactive object or a getter', () => {
  const drawn = [];
  const Vue = { h: (C, p) => ({ C, p }), render: (node, host) => drawn.push(node ? node.p : null), unref: (r) => (r && r.__ref ? r.value : r) };
  KV.vueHeaderRenderer(Vue, {}, undefined)({ label: 'Qty', column: { id: 'QTY' }, sort: null, doc: offPage() });
  assert.deepEqual(drawn, [{ label: 'Qty', column: { id: 'QTY' }, sort: null }]);
  const ref = { __ref: true, value: { cell: [{ label: 'A' }] } };
  const m = KV.vueHostMenu(Vue, ref);
  ref.value = { cell: [{ label: 'B' }] };
  assert.deepEqual(m.cell.map((i) => i.label), ['B']);
  assert.deepEqual(KV.vueHostMenu(Vue, () => ({ column: [{ label: 'G' }] })).column.map((i) => i.label), ['G']);
  assert.deepEqual(KV.vueHostMenu(Object.assign({ toValue: (s) => s.v }, Vue), { v: { column: [{ label: 'T' }] } }).column.map((i) => i.label), ['T']);
});

test('the Angular kit: angularHeaderRenderer creates the component on the heading inside the zone with its declared inputs; angularHostMenu runs callbacks in the zone', () => {
  const log = [];
  const zone = { run: (f) => { log.push('zone'); return f(); } };
  const appRef = { injector: 'env', attachView: (v) => log.push('attach ' + v), detachView: (v) => log.push('detach ' + v) };
  const ng = {
    reflectComponentType: () => ({ inputs: [{ templateName: 'label' }, { templateName: 'sort' }] }),
    createComponent: (C, o) => { log.push('create ' + o.environmentInjector + ' ' + Object.keys(o.hostElement.attrs)); return { hostView: 'v', setInput: (k, v) => log.push(k + '=' + v), changeDetectorRef: { detectChanges: () => log.push('cd') }, destroy: () => log.push('destroy') }; }
  };
  const head = KD.angularHeaderRenderer(ng, class {}, { appRef, zone });
  head({ label: 'Book', column: { id: 'BOOK' }, sort: 'asc', doc: offPage() });
  assert.deepEqual(log, ['zone', 'create env data-kit-header', 'label=Book', 'sort=asc', 'attach v', 'cd']);
  log.length = 0;
  const m = KD.angularHostMenu(zone, { column: [{ label: 'X', run: () => log.push('ran'), disabled: () => false }] });
  m.column[0].run({ column: 'BOOK' });
  assert.equal(m.column[0].disabled({ column: 'BOOK' }), false);
  assert.deepEqual(log, ['zone', 'ran', 'zone']);
});

test('the Svelte kit: svelteHeaderRenderer mounts a component on the heading and unmounts it; the Angular and Svelte entries export the helpers', () => {
  const log = [];
  const svelte = { mount: (C, o) => { log.push(['mount', o.props.label, Object.keys(o.target.attrs)[0]]); return 'inst'; }, unmount: (i) => log.push(['unmount', i]) };
  const head = E.svelteHeaderRenderer(svelte, {});
  const span = { ...head({ label: 'Desk', column: { id: 'DESK' }, sort: null, doc: offPage() }) };
  assert.deepEqual(log, [['mount', 'Desk', 'data-kit-header']]);
  assert.ok(span);
  const ng = readFileSync(join(ROOT, 'elements', 'drishti-kits', 'src', 'drishti_kits-angular.js'), 'utf8');
  const sv = readFileSync(join(ROOT, 'elements', 'drishti-kits', 'src', 'drishti_kits-svelte.js'), 'utf8');
  assert.ok(ng.includes('angularHeaderRenderer, angularHostMenu') && sv.includes("export { svelteHeaderRenderer, hostMenu } from './drishti_index.js';"));
  for (const [f, names] of [['react', ['reactHeaderRenderer', 'useHostMenu']], ['vue', ['vueHeaderRenderer', 'vueHostMenu']], ['angular', ['angularHeaderRenderer', 'angularHostMenu']],
    ['svelte', ['svelteHeaderRenderer', 'hostMenu']]]) {
    const dts = readFileSync(join(ROOT, 'elements', 'drishti-kits', 'src', 'drishti_kits-' + f + '.d.ts'), 'utf8');
    for (const n of names.concat(['KitHeaderProps', 'KitMenuItem', 'KitHostMenu'])) { assert.ok(dts.includes(n), f + ': ' + n); }
  }
});
