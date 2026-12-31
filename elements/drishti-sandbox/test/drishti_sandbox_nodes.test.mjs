/*
 * Drishti Elements
 *
 * Copyright (c) 2026 Ashutosh Sinha.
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
/* The one node builder (S16-1b; contract 9.2 C8 in Node): the frame's renderer and the page's painter make nodes with the same code. The
   strict policy covers the render vocabulary exactly; the host policy (the painter's chrome) widens it and still refuses every barred
   element and attribute (W3 on the shared builder, host side); a widening cannot name a barred name or retype a vocabulary attribute; the
   page-side vocabulary module is the contract file as the frame document carries it; no markup sink anywhere in the shared code. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { Document, HTML_NS, SVG_NS } from './drishti_sandbox_fake_dom.mjs';
import { audit } from './drishti_sandbox_audit.mjs';
import { DrishtiNodes, HOST } from '../src/drishti_nodes.js';
import { VOCABULARY } from '../src/drishti_sandbox_vocabulary.js';
import { moduleText } from '../tools/drishti_sandbox_vocabulary.mjs';

const require = createRequire(import.meta.url);
const HERE = new URL('..', import.meta.url);
const F = require('../frame/drishti_sandbox_frame.js');
const NODES = require('../frame/drishti_sandbox_nodes.js');
const V = JSON.parse(readFileSync(new URL('contract/drishti_render-vocabulary-1.json', HERE), 'utf8'));
const TAGS = Object.keys(V.html).concat(Object.keys(V.svg));

test('one builder: the page side and the frame runtime share drishti_sandbox_nodes.js\'s createNodeBuilder, and the renderer makes its nodes with it', () => {
  assert.equal(globalThis.DrishtiSandboxNodes, NODES);
  assert.equal(F.createNodeBuilder, NODES.createNodeBuilder);
  assert.equal(F.compile, NODES.compile);
  assert.ok(Object.isFrozen(NODES) && Object.isFrozen(NODES.util));
  const nodesSrc = readFileSync(new URL('frame/drishti_sandbox_nodes.js', HERE), 'utf8');
  assert.equal((nodesSrc.match(/function createNodeBuilder\(/g) || []).length, 1);
  assert.equal((nodesSrc.match(/function compile\(/g) || []).length, 1);
  const src = readFileSync(new URL('frame/drishti_sandbox_frame.js', HERE), 'utf8');
  assert.doesNotMatch(src, /function (createNodeBuilder|compile|widen)\(/, 'the runtime defines no builder or compiler of its own');
  assert.match(src, /require\('\.\/drishti_sandbox_nodes\.js'\)/);
  const page = readFileSync(new URL('drishti_sandbox.js', HERE), 'utf8');      // the page bundle: the builder, never the runtime
  assert.ok(page.includes('__m["frame/drishti_sandbox_nodes.js"]') && !page.includes('drishti_sandbox_frame.js'));
  assert.doesNotMatch(page, /function (createRenderer|fromWorker|fromHost)\(|function start\(win\)|drishti-config/);
  const renderer = src.slice(src.indexOf('function createRenderer('));
  assert.match(renderer, /B = createNodeBuilder\(doc, C\)/);
  for (const sink of ['createElementNS', 'createTextNode', 'setAttribute(', 'style.setProperty']) {
    assert.equal(renderer.slice(0, renderer.indexOf('// ---', 10)).includes(sink), false, 'the renderer itself calls ' + sink);
  }
});

test('the page-side vocabulary is the contract file as the frame document carries it (generated, not stale)', () => {
  assert.equal(readFileSync(new URL('src/drishti_sandbox_vocabulary.js', HERE), 'utf8'), moduleText());
  const want = JSON.parse(JSON.stringify(V));
  for (const k of ['_comment', 'never', 'specialKinds']) { delete want[k]; }
  assert.deepEqual(VOCABULARY, want);
});

test('strict covers the vocabulary exactly: every element in its namespace, every listed attribute, nothing else', () => {
  const doc = new Document(), b = DrishtiNodes.strict(doc);
  assert.equal(DrishtiNodes.strict(doc), b, 'one builder per document');
  for (const t of Object.keys(V.html)) { const n = b.element(t); assert.equal(n.namespaceURI, HTML_NS, t); assert.equal(n.localName, t); }
  for (const t of Object.keys(V.svg)) { const n = b.element(t); assert.equal(n.namespaceURI, SVG_NS, t); assert.equal(n.localName, t); }
  for (const t of ['section', 'dl', 'elements-view', 'DIV', 'Svg', 'clippath', '__proto__', 'constructor', '', 'svg:path']) {
    assert.equal(typeof b.element(t), 'string', t + ' must be refused');
  }
  const attrs = Object.keys(V.attrTypes);
  for (const t of TAGS) {
    const n = b.element(t), listed = new Set(V.html[t] ? V.html[t].concat(V.htmlGlobal) : V.svg[t].concat(V.svgGlobal));
    for (const a of attrs) { assert.equal(b.allows(n, a), listed.has(a), t + ' ' + a); }
    for (const a of ['data-x', 'aria-current', 'open', 'onclick', 'style', 'href']) { assert.equal(b.allows(n, a), false, t + ' ' + a); }
  }
  for (const p of Object.keys(V.style)) { assert.notEqual(b.style(b.element('div'), p, null), 'style: property not in the vocabulary', p); }
  assert.equal(typeof b.listen(b.element('div'), 'click', () => {}), 'string', 'no listener outside the renderer');
  assert.throws(() => b.build('div', { class: 'rv-flow' }), /value refused/);
  assert.throws(() => b.build('div', { on: { click: () => {} } }), /listen/);
});

test('strict builds the same nodes the renderer makes for the same ops', () => {
  const ops = [['c', 1, 'div'], ['a', 1, 'class', 'dr-panel dr-row'], ['a', 1, 'id', 'main'], ['s', 1, 'gap', '8px'], ['i', 0, 1, 0],
    ['c', 2, 'svg'], ['a', 2, 'viewBox', '0 0 100 50'], ['i', 1, 2, 0], ['c', 3, 'path'], ['a', 3, 'fill', 'url(#g)'], ['i', 2, 3, 0],
    ['c', 4, 'canvas'], ['a', 4, 'alt', 'a chart'], ['i', 1, 4, 0], ['t', 5, 'hello'], ['i', 1, 5, 0]];
  const d1 = new Document(), r1 = d1.createElement('div'), R = F.createRenderer(d1, r1, F.compile(V), { canvas() {}, event() {} });
  for (const op of ops) { assert.equal(R.apply(op), true, JSON.stringify(op)); }
  const d2 = new Document(), b = DrishtiNodes.strict(d2), r2 = d2.createElement('div');
  const div = b.build('div', { class: 'dr-panel dr-row', id: 'main', style: { gap: '8px' } });
  const svg = b.build('svg', { viewBox: '0 0 100 50' }, [b.build('path', { fill: 'url(#g)' })]);
  div.appendChild(svg); div.appendChild(b.build('canvas', { alt: 'a chart' })); div.appendChild(b.text('hello'));
  r2.appendChild(div);
  const shape = (n) => n.nodeType === 3 ? JSON.stringify(n.data) : n.namespaceURI + ' ' + n.localName + JSON.stringify(n.attributes) + JSON.stringify(n.style.props) + '[' + n.childNodes.map(shape).join(',') + ']';
  assert.equal(shape(r2), shape(r1));
  assert.ok(audit(r2).ok);
});

const spellTags = (n) => [n, n.toLowerCase(), n.toUpperCase(), n[0].toUpperCase() + n.slice(1), 'svg:' + n, 'html:' + n];
const spellAttrs = (n) => [n, n.toUpperCase(), n[0].toUpperCase() + n.slice(1), 'xlink:' + n, 'svg:' + n];
const barredAttrs = V.never.attributes.concat(V.never.attributePrefixes.filter((p) => p !== 'data-').map((p) => /[:-]$/.test(p) ? p + 'x' : p === 'on' ? 'onclick' : p));

for (const kind of ['strict', 'host']) {
  test(kind + ': every barred element in every spelling is refused, by element and by build', () => {
    const b = DrishtiNodes[kind](new Document());
    for (const name of V.never.elements.concat(['dialog', 'noscript', 'frameset', 'html', 'body', 'font-face', 'annotation-xml'])) {
      for (const s of spellTags(name)) {
        assert.equal(typeof b.element(s), 'string', kind + ' element ' + s);
        assert.throws(() => b.build(s), TypeError, kind + ' build ' + s);
      }
    }
  });
  test(kind + ': every barred attribute and prefix in every spelling is refused on HTML, SVG and custom elements, and writes nothing', () => {
    const doc = new Document(), b = DrishtiNodes[kind](doc);
    const hosts = ['div', 'input', 'button', 'svg', 'path', 'canvas'].concat(kind === 'host' ? ['section', 'elements-view'] : []);
    for (const name of barredAttrs.concat(['onload', 'ONERROR', 'formAction', 'srcDoc', 'style'])) {
      for (const s of spellAttrs(name)) {
        for (const t of hosts) {
          const n = b.element(t), before = doc.log.length;
          assert.equal(typeof b.attr(n, s, 'x'), 'string', kind + ' ' + s + ' on ' + t);
          assert.equal(typeof b.attr(n, s, true), 'string', kind + ' ' + s + ' (true) on ' + t);
          assert.equal(doc.log.length, before, 'nothing written');
          assert.throws(() => b.build(t, { [s]: 'x' }), TypeError);
        }
      }
    }
  });
}

test('host: the painter\'s chrome builds (its classes, data-* hooks, roles, a button with its listener, custom elements), nodes only', () => {
  const doc = new Document(), b = DrishtiNodes.host(doc);
  let clicked = 0;
  const box = b.build('div', { class: 'rv-flow', 'data-flow': 'f1', 'data-status': 'open', 'data-step': '' }, [
    b.build('div', { class: 'rv-flow-head' }, [b.build('span', { class: 'rv-flow-status dv-chip dv-t-muted', text: 'Status: open' }), null]),
    b.build('ol', { class: 'rv-steps', 'aria-label': 'Onboarding' }, [b.build('li', { 'aria-current': 'step', text: 'One' })]),
    b.build('div', { class: 'rv-flow-problems', role: 'alert', hidden: true }),
    b.build('section', { class: 'rv-flow-section' }, [b.build('h4', { text: 'Step' }),
      b.build('dl', { class: 'rv-flow-values' }, [b.build('dt', { text: 'Name' }), b.build('dd', { 'data-field': 'name', text: '<b>x</b>' })])]),
    b.build('button', { type: 'button', class: 'dv-btn rv-flow-back', text: 'Back', on: { click: () => { clicked++; } } }),
    b.build('elements-view', { 'data-step-panels': 's1' }),
    'plain words',
  ]);
  assert.equal(box.getAttribute('data-flow'), 'f1');
  assert.equal(box.childNodes[2].getAttribute('role'), 'alert');
  assert.equal(box.childNodes[2].getAttribute('hidden'), '');
  const dd = box.childNodes[3].childNodes[1].childNodes[1];
  assert.equal(dd.childNodes.length, 1); assert.equal(dd.childNodes[0].nodeType, 3); assert.equal(dd.textContent, '<b>x</b>', 'markup stays text');
  box.childNodes[4].fire('click'); assert.equal(clicked, 1);
  assert.equal(box.childNodes[5].localName, 'elements-view'); assert.equal(box.childNodes[5].namespaceURI, HTML_NS);
  assert.equal(box.childNodes[6].nodeType, 3);
  assert.throws(() => b.build('div', { class: 'ok bad;class' }), /value refused/);
  assert.throws(() => b.build('div', { role: 'nonsense' }), /value refused/);
  assert.throws(() => b.build('div', { on: { 'click foo': () => {} } }), /listen/);
  assert.throws(() => b.build('div', { on: { click: 'alert(1)' } }), /listen/);
  assert.throws(() => b.build('div', { 'data-': 'x' }), /not allowed/);
  assert.throws(() => b.build('div', { style: { background: 'url(x)' } }), /style/);
});

test('a widening may not name a barred element or attribute, nor retype a vocabulary attribute; the frame never widens', () => {
  assert.throws(() => F.compile(V, null, { html: { script: [] } }), /may not name the element script/);
  assert.throws(() => F.compile(V, null, { html: { IFRAME: [] } }), /may not name the element/);
  assert.throws(() => F.compile(V, null, { attrTypes: { onclick: 'text' }, html: { section: ['onclick'] } }), /may not name the attribute onclick/);
  assert.throws(() => F.compile(V, null, { attrTypes: { href: 'text' }, htmlGlobal: ['href'] }), /may not name the attribute href/);
  assert.throws(() => F.compile(V, null, { attrTypes: { class: 'text' } }), /already types class/);
  assert.throws(() => F.compile(V, null, { html: { div: [] } }), /already has div/);
  assert.throws(() => F.compile(V, null, { html: { section: ['nope'] } }), /no type for nope/);
  const src = readFileSync(new URL('frame/drishti_sandbox_frame.js', HERE), 'utf8');
  assert.match(src, /C = compile\(V, CONFIG\.limits \|\| \{\}\);/, 'the frame compiles the vocabulary alone');
  assert.equal((src.match(/compile\(/g) || []).length, 1, 'the frame\'s one call (the definition is in drishti_sandbox_nodes.js)');
  const C = F.compile(V);
  assert.equal(C.custom, null); assert.equal(C.listeners, false); assert.equal(C.classRe, null); assert.equal(C.attrRe, null);
});

const deepFrozen = (o, path = 'x') => {
  if (!o || typeof o !== 'object') { return; }
  assert.ok(Object.isFrozen(o), path + ' is not frozen');
  for (const [k, v] of Object.entries(o)) { deepFrozen(v, path + '.' + k); }
};

test('HOST and the vocabulary are frozen all the way down, and a change after load widens nothing (S15 review 5.4)', () => {
  deepFrozen(HOST, 'HOST'); deepFrozen(VOCABULARY, 'VOCABULARY');
  assert.throws(() => { HOST.html.script = []; }, TypeError);
  assert.throws(() => { HOST.htmlGlobal.push('onclick'); }, TypeError);
  assert.throws(() => { VOCABULARY.html.div.push('href'); }, TypeError);
  assert.throws(() => { VOCABULARY.classes.push('evil'); }, TypeError);
});

test('the host policy\'s key sets are exactly these (a widening is a reviewed change: S15 review 5.4)', () => {
  const sorted = (a) => [...a].sort();
  assert.deepEqual(sorted(Object.keys(HOST)), ['attrPattern', 'attrTypes', 'classPattern', 'customElements', 'enums', 'html', 'htmlGlobal', 'limits', 'listeners']);
  assert.deepEqual(Object.fromEntries(Object.entries(HOST.html).sort()), {
    abbr: [], article: [], aside: [], blockquote: [], br: [], caption: [], code: [], dd: [], details: ['open'], dl: [], dt: [], em: [],
    fieldset: ['disabled'], figcaption: [], figure: [], footer: [], h5: [], h6: [], header: [], hr: [], kbd: [], legend: [], mark: [],
    meter: ['value', 'min', 'max', 'low', 'high', 'optimum'], nav: [], output: [], pre: [], progress: ['value', 'max'], s: [], section: [],
    small: [], strong: [], sub: [], summary: [], sup: [], tfoot: [], time: ['datetime'] });
  const ARIA = ['aria-atomic', 'aria-autocomplete', 'aria-busy', 'aria-colcount', 'aria-colindex', 'aria-current', 'aria-haspopup', 'aria-invalid',
    'aria-keyshortcuts', 'aria-modal', 'aria-multiselectable', 'aria-orientation', 'aria-placeholder', 'aria-posinset', 'aria-readonly',
    'aria-required', 'aria-roledescription', 'aria-rowcount', 'aria-rowindex', 'aria-setsize', 'aria-sort', 'aria-valuetext'];
  const GLOBAL = ARIA.concat(['autocomplete', 'dir', 'enterkeyhint', 'inputmode', 'lang', 'spellcheck', 'translate']);
  assert.deepEqual(sorted(HOST.htmlGlobal), sorted(GLOBAL));
  assert.deepEqual(sorted(Object.keys(HOST.attrTypes)), sorted(GLOBAL.concat(['datetime', 'high', 'low', 'open', 'optimum'])));
  assert.deepEqual(sorted(Object.keys(HOST.enums)), ['inputType', 'role']);
  assert.deepEqual(sorted(HOST.enums.inputType), sorted(['password', 'email', 'date', 'time', 'datetime-local', 'search', 'tel', 'url', 'radio', 'month',
    'week', 'color']));
  assert.deepEqual(sorted(HOST.enums.role), sorted(['alert', 'alertdialog', 'dialog', 'navigation', 'main', 'banner', 'contentinfo', 'complementary', 'toolbar', 'menu', 'menubar',
    'menuitem', 'menuitemcheckbox', 'menuitemradio', 'listbox', 'option', 'tree', 'treeitem', 'treegrid', 'progressbar', 'separator', 'search',
    'switch', 'radio', 'radiogroup', 'combobox', 'textbox', 'searchbox', 'spinbutton', 'log', 'timer', 'heading', 'article', 'document',
    'feed', 'form', 'link', 'math', 'none', 'rowgroup', 'scrollbar', 'definition', 'term', 'tooltip', 'application', 'meter']));
  assert.equal(HOST.attrPattern, '^data-[a-z][a-z0-9-]{0,62}$');
  assert.equal(HOST.classPattern, '^[A-Za-z_][A-Za-z0-9_-]{0,63}$');
  assert.deepEqual(HOST.limits, { text: 1000000, attrChars: 1000000 });
  assert.equal(HOST.customElements, true); assert.equal(HOST.listeners, true);
});

for (const kind of ['strict', 'host']) {
  test(kind + ': the invoker attributes (command, commandfor, interestfor) are barred, and no widening may name them', () => {
    const doc = new Document(), b = DrishtiNodes[kind](doc);
    for (const a of ['command', 'commandfor', 'interestfor', 'COMMANDFOR', 'Command']) {
      for (const t of ['button', 'div'].concat(kind === 'host' ? ['section', 'elements-view'] : [])) {
        assert.equal(typeof b.attr(b.element(t), a, 'x'), 'string', kind + ' ' + a + ' on ' + t);
        assert.throws(() => b.build(t, { [a]: 'x' }), TypeError);
      }
    }
  });
}
assert.throws(() => F.compile(V, null, { attrTypes: { commandfor: 'text' }, html: { section: ['commandfor'] } }), /may not name the attribute commandfor/);

test('HOST is data only and names nothing barred; its text limit applies to the host builder alone', () => {
  assert.ok(Object.isFrozen(HOST));
  const doc = new Document();
  assert.equal(typeof DrishtiNodes.strict(doc).text('x'.repeat(V.limits.text + 1)), 'string');
  assert.equal(DrishtiNodes.host(doc).text('x'.repeat(V.limits.text + 1)).nodeType, 3);
});

test('no markup sink in the shared code (contract 7.2 source rule, page side)', () => {
  for (const p of ['src/drishti_nodes.js', 'frame/drishti_sandbox_nodes.js', 'frame/drishti_sandbox_frame.js']) {
    const src = readFileSync(new URL(p, HERE), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    for (const bad of ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write', 'setAttributeNS', 'DOMParser', 'createContextualFragment',
      'cssText', 'eval(', 'Function(', 'createElement(', 'className']) {
      assert.equal(src.includes(bad), false, p + ' uses ' + bad);
    }
  }
});
