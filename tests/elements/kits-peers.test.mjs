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
/* drishti-kits with the real frameworks: React and Vue from the application's side (a local node_modules folder named by DRISHTI_KIT_PEERS; nothing
   is fetched and nothing of them is shipped), a real Elements custom element (<drishti-inert> of drishti-views-core) in a jsdom page, server
   rendering of both, and the kits' declarations with the starters in docs/kits compiled under strict TypeScript. Skipped when the folders are not
   named. DRISHTI_KIT_PEERS: node_modules folders (the system's path separator between them) holding react, react-dom, vue, @vue/server-renderer, jsdom, typescript,
   @types/react and @types/react-dom. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join, delimiter } from 'node:path';
import { tmpdir } from 'node:os';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const FOLDERS = (process.env.DRISHTI_KIT_PEERS || '').split(delimiter).filter(Boolean);
const NEEDED = ['react', 'react-dom', 'vue', '@vue/server-renderer', 'jsdom', 'typescript', '@types/react', '@types/react-dom'];
const home = (name) => FOLDERS.find((f) => existsSync(join(f, name, 'package.json'))) || null;
const missing = NEEDED.filter((n) => !home(n));
const why = 'DRISHTI_KIT_PEERS (node_modules folders, the system path separator between them) does not hold ' + missing.join(', ') + '; nothing is fetched';
/* On a machine without them the tests are skipped; in CI (which pins them as test tools) they must run. */
const skip = missing.length && !process.env.CI ? why : false;

test('the frameworks are there when CI runs (it pins them as test tools)', { skip: process.env.CI ? false : 'not CI' }, () => {
  assert.deepEqual(missing, [], why);
});
/* Each package from the folder that holds it (a package's own dependencies resolve from where it lives). */
const req = (name) => createRequire(join(home(name.startsWith('@') ? name.split('/').slice(0, 2).join('/') : name.split('/')[0]), 'drishti-kits-peers.cjs'))(name);
const where = (name) => join(home(name), name);

let page = null;
/* One jsdom page for the file, its window parts made global before React and Vue load (they read document when they load). */
function openPage() {
  if (page) { return page; }
  const { JSDOM } = req('jsdom');
  const dom = new JSDOM('<!DOCTYPE html><html><body><div id="react"></div><div id="vue"></div></body></html>', { pretendToBeVisual: true });
  for (const k of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'Text', 'CustomEvent', 'Event', 'MutationObserver', 'SVGElement', 'DocumentFragment']) {
    Object.defineProperty(globalThis, k, { value: k === 'window' ? dom.window : dom.window[k], configurable: true, writable: true });
  }
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  page = dom.window;
  return page;
}

const settle = () => new Promise((r) => setTimeout(r, 0));

test('React: attributes in the markup before the element is defined, properties once it is, events, updates and unmount', { skip }, async () => {
  const w = openPage();
  const React = req('react'), { createRoot } = req('react-dom/client');
  const act = React.act || req('react-dom/test-utils').act;
  const K = await import('../../elements/drishti-kits/src/drishti_kits-react.js');
  const V = await import('../../elements/drishti-views-core/src/drishti_index.js');
  const { DrishtiInert } = K.reactKit(React);
  const cut = [], ref = React.createRef();
  const host = w.document.getElementById('react'), root = createRoot(host);
  const view = (label, text, cls) => React.createElement(DrishtiInert, { ref: ref, label: label, max: 5, markup: 'plain', text: text, className: cls || 'note', 'data-k': 'v',
    onInertTruncated: (d) => cut.push(d) });
  await act(async () => { root.render(view('Note', 'hello world')); });
  const el = host.querySelector('drishti-inert');
  assert.equal(ref.current, el, 'the ref is the element');
  assert.deepEqual([el.getAttribute('label'), el.getAttribute('max'), el.className, el.getAttribute('data-k')], ['Note', '5', 'note', 'v']);
  assert.equal(Object.prototype.hasOwnProperty.call(el, 'text'), false, 'no own property set before the definition (it would hide the setter)');
  await act(async () => { V.install(w); await settle(); });
  assert.equal(el.text, 'hello world');
  assert.deepEqual(cut.at(-1), { length: 11, shown: 5 });
  assert.match(el.textContent, /hello/);
  assert.ok(el.classList.contains('dv-inert'), 'the element\'s own class');
  await act(async () => { root.render(view('Desk note', 'hi', 'memo')); });
  assert.deepEqual([el.getAttribute('label'), el.text, el.className.split(' ').sort()], ['Desk note', 'hi', ['dv-inert', 'memo']], 'a new className keeps the element\'s own class');
  const before = cut.length;
  await act(async () => { root.unmount(); });
  el.dispatchEvent(new w.CustomEvent('drishti:inert-truncated', { detail: {} }));
  assert.equal(cut.length, before, 'unmount takes the listener off');
});

test('React on a server: the element and its attributes are in the markup, no property is', { skip }, () => {
  openPage();
  const React = req('react'), { renderToString } = req('react-dom/server');
  return import('../../elements/drishti-kits/src/drishti_kits-react.js').then((K) => {
    const { DrishtiInert, DrishtiSelect } = K.reactKit(React);
    const html = renderToString(React.createElement('div', null,
      React.createElement(DrishtiInert, { label: 'Note', max: 5, text: 'words', className: 'n' }),
      React.createElement(DrishtiSelect, { label: 'Desk', native: true, readonly: false, asOf: '2026-12-29', options: { options: ['a'] }, onChange: () => {} })));
    assert.match(html, /<drishti-inert label="Note" max="5"><\/drishti-inert>/);
    assert.match(html, /<drishti-select label="Desk" native="" as-of="2026-12-29"><\/drishti-select>/);
    assert.doesNotMatch(html, /object Object|words|readonly/);
  });
});

test('Vue 3: props, emitted events, any other listener, updates and unmount on a real element', { skip }, async () => {
  const w = openPage();
  const Vue = req('vue');
  const K = await import('../../elements/drishti-kits/src/drishti_kits-vue.js');
  const V = await import('../../elements/drishti-views-core/src/drishti_index.js');
  V.install(w);
  const kit = K.vueKit(Vue);
  const cut = [], label = Vue.ref('Note'), text = Vue.ref('hello world');
  const app = Vue.createApp({ render: () => Vue.h(kit.DrishtiInert, { label: label.value, max: 5, markup: 'plain', text: text.value, class: 'note', onInertTruncated: (d) => cut.push(d) }) });
  app.mount(w.document.getElementById('vue'));
  const el = w.document.querySelector('#vue drishti-inert');
  assert.deepEqual([el.getAttribute('label'), el.getAttribute('max'), el.classList.contains('note'), el.classList.contains('dv-inert'), el.text], ['Note', '5', true, true, 'hello world']);
  assert.deepEqual(cut.at(-1), { length: 11, shown: 5 });
  label.value = 'Desk note'; text.value = 'hi';
  await Vue.nextTick(); await settle();
  assert.deepEqual([el.getAttribute('label'), el.text], ['Desk note', 'hi']);
  const before = cut.length;
  app.unmount();
  el.dispatchEvent(new w.CustomEvent('drishti:inert-truncated', { detail: {} }));
  assert.equal(cut.length, before);
});

test('Vue 3 on a server: the element and its attributes are in the markup', { skip }, async () => {
  openPage();
  const Vue = req('vue'), { renderToString } = req('@vue/server-renderer');
  const K = await import('../../elements/drishti-kits/src/drishti_kits-vue.js');
  const kit = K.vueKit(Vue);
  const html = await renderToString(Vue.createSSRApp({ render: () => Vue.h(kit.DrishtiInert, { label: 'Note', max: 5, text: 'words' }) }));
  assert.match(html, /<drishti-inert[^>]* label="Note"[^>]* max="5"[^>]*><\/drishti-inert>/);
  assert.doesNotMatch(html, /words/);
});

/* The TypeScript compiler of DRISHTI_KIT_PEERS, strict, the frameworks' own types; the kits' entries point at this tree's declarations and
   @drishti/elements/* at every library's declarations, written into a scratch folder as the release tree has them. */
let declared = null;
function declarations() {
  if (declared) { return declared; }
  declared = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'drishti-kits-dts-'));
  const r = spawnSync(process.env.DRISHTI_PYTHON || 'python3', [join(ROOT, 'tests', 'support', 'drishti_kits_declarations.py'), declared], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return declared;
}

function compile(files) {
  const ts = req('typescript');
  const kits = join(ROOT, 'elements', 'drishti-kits', 'src');
  const options = { strict: true, noImplicitAny: true, noEmit: true, skipLibCheck: false, types: [], jsx: ts.JsxEmit.ReactJSX,
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
    paths: { 'react': [where('@types/react')], 'react/*': [join(where('@types/react'), '*')], 'react-dom/*': [join(where('@types/react-dom'), '*')],
      'vue': [where('vue')], '@drishti/elements/kits/react': [join(kits, 'drishti_kits-react.d.ts')], '@drishti/elements/kits/vue': [join(kits, 'drishti_kits-vue.d.ts')],
      '@drishti/elements/*': [join(declarations(), 'pkg', '*')] } };
  const program = ts.createProgram(files, options);
  return ts.getPreEmitDiagnostics(program).map((d) => (d.file ? d.file.fileName.split('/').slice(-2).join('/') + ':' + (d.file.getLineAndCharacterOfPosition(d.start).line + 1) + ' ' : '')
    + 'TS' + d.code + ' ' + ts.flattenDiagnosticMessageText(d.messageText, ' '));
}

test('TypeScript strict: the kits\' declarations with the libraries\' own types, the React and Vue starters compile, and a wrong value is refused', { skip }, () => {
  const starters = ['react/src/App.tsx', 'react/src/main.tsx', 'vue/src/App.ts', 'vue/src/main.ts'].map((f) => join(ROOT, 'docs', 'kits', f));
  const dir = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'drishti-kits-ts-'));
  try {
    assert.deepEqual(compile(starters), []);
    const bad = join(dir, 'bad.tsx');
    writeFileSync(bad, "import * as React from 'react';\nimport { reactKit } from '@drishti/elements/kits/react';\nconst { DrishtiInert, DrishtiGrid } = reactKit(React);\n"
      + "export const a = <DrishtiInert label={{ no: 1 }} />;\nexport const b: HTMLElementTagNameMap['drishti-inert'] = document.createElement('div');\n"
      + "export const c = <DrishtiGrid options={{ columns: 'not columns' }} />;\n");
    const found = compile([bad]);
    assert.equal(found.length, 3, found.join('\n'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
    if (declared) { rmSync(declared, { recursive: true, force: true }); declared = null; }
  }
});

test('React in grid cells: a cell renderer draws a component per cell and takes it down when the cell leaves; an editor answers its value', { skip }, async () => {
  const w = openPage();
  const React = req('react'), { createRoot } = req('react-dom/client'), { flushSync } = req('react-dom');
  const act = React.act || req('react-dom/test-utils').act;
  const R = await import('../../elements/drishti-kits/src/drishti_kits-react.js');
  const Cell = (p) => React.createElement('b', { className: 'pnl' }, p.text + '/' + p.row.book);
  const render = R.reactCellRenderer(React, { createRoot }, Cell);
  let host;
  await act(async () => { host = render({ value: 1250000, text: '1,250,000', row: { book: 'Swaps' }, doc: w.document }); w.document.body.appendChild(host); });
  assert.equal(host.querySelector('b.pnl').textContent, '1,250,000/Swaps');
  host.remove();
  await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  assert.equal(host.childNodes.length, 0, 'a cell that left the page has its component taken down');
  const Editor = (p) => React.createElement('input', { defaultValue: String(p.value), 'aria-label': p.label, onChange: (e) => p.setValue(e.target.value) });
  const make = R.reactCellEditor(React, { createRoot, flushSync }, Editor);
  const box = w.document.createElement('div'); w.document.body.appendChild(box);
  let saved = 0, ed;
  await act(async () => { ed = make({ host: box, value: 'Rates', column: {}, label: 'Desk, row 1', commit: () => { saved += 1; }, cancel: () => {} }); });
  const input = box.querySelector('input');
  assert.equal(input.getAttribute('aria-label'), 'Desk, row 1');
  assert.equal(ed.getValue(), 'Rates');
  await act(async () => { const set = Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, 'value').set; set.call(input, 'Credit'); input.dispatchEvent(new w.Event('input', { bubbles: true })); });
  assert.equal(ed.getValue(), 'Credit');
  ed.destroy();
  await act(async () => { await new Promise((r) => setTimeout(r, 5)); });
  assert.equal(box.childNodes.length, 0);
});

test('Vue in grid cells: a cell renderer and an editor from a Vue component', { skip }, async () => {
  const w = openPage();
  const Vue = req('vue');
  const V = await import('../../elements/drishti-kits/src/drishti_kits-vue.js');
  const Cell = Vue.defineComponent({ props: ['value', 'text', 'row', 'pinned'], setup: (p) => () => Vue.h('b', { class: 'pnl' }, p.text + '/' + p.row.book) });
  const host = V.vueCellRenderer(Vue, Cell)({ value: 1, text: '1', row: { book: 'Bonds' }, doc: w.document });
  w.document.body.appendChild(host);
  assert.equal(host.querySelector('b.pnl').textContent, '1/Bonds');
  host.remove();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(host.childNodes.length, 0);
  const Editor = Vue.defineComponent({ props: ['value', 'row', 'column', 'label', 'initial', 'commit', 'cancel', 'setValue'],
    setup: (p) => () => Vue.h('input', { value: p.value, onInput: (e) => p.setValue(e.target.value) }) });
  const box = w.document.createElement('div'); w.document.body.appendChild(box);
  const ed = V.vueCellEditor(Vue, Editor)({ host: box, value: 'Rates', column: {}, label: 'Desk', commit: () => {}, cancel: () => {} });
  const input = box.querySelector('input');
  input.value = 'Credit'; input.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.equal(ed.getValue(), 'Credit');
  ed.destroy();
  assert.equal(box.querySelector('input'), null);
});
