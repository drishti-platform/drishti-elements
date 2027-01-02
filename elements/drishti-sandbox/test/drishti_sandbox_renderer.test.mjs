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
/* drishti-sandbox's render-tree checker under Node (contract 7.2, invariants I1, I2, I3): every refusal row of the op table, every name the
   vocabulary bars in every spelling, the controls that must work, 100 000 schema-driven random patches audited apart from the renderer,
   and the source test of the frame runtime. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { createRequire } from 'node:module';
import { Document, HTML_NS, SVG_NS } from './drishti_sandbox_fake_dom.mjs';
import { audit } from './drishti_sandbox_audit.mjs';

const require = createRequire(import.meta.url);
const HERE = new URL('..', import.meta.url);
const F = require('../frame/drishti_sandbox_frame.js');
const V = JSON.parse(readFileSync(new URL('contract/drishti_render-vocabulary-1.json', HERE), 'utf8'));

function fresh(limits) {
  const doc = new Document(), root = doc.createElement('div');
  doc.body.appendChild(root);
  const canvases = [], events = [];
  const R = F.createRenderer(doc, root, F.compile(V, limits), { canvas: (id, oc) => canvases.push([id, oc]), event: (ev, id) => events.push([id, ev.type]) });
  return { doc, root, R, canvases, events };
}
function run(R, ops) { for (const op of ops) { const r = R.apply(op); if (r !== true) { return r; } } return true; }
function snapshot(root) {
  const s = (n) => n.nodeType === 3 ? JSON.stringify(n.data) : n.localName + JSON.stringify(n.attributes) + JSON.stringify(n.style.props) + '[' + n.childNodes.map(s).join(',') + ']';
  return s(root);
}
/** The op must be refused, and leave the document exactly as it was. */
function refused(t, ops, op, why) {
  assert.equal(run(t.R, ops), true, 'setup of ' + why);
  const before = snapshot(t.root), log = t.doc.log.length;
  const r = t.R.apply(op);
  assert.notEqual(r, true, why + ': ' + JSON.stringify(op).slice(0, 120));
  assert.equal(typeof r, 'string');
  assert.equal(snapshot(t.root), before, why + ': the document changed');
  assert.equal(t.doc.log.length, log, why + ': something was written');
}

const DIV = [['c', 1, 'div'], ['i', 0, 1, 0]];

test('the controls work: a tree of HTML and SVG, prefixed ids, local references, typed styles, form properties, text', () => {
  const t = fresh();
  assert.equal(run(t.R, [
    ['c', 1, 'div'], ['a', 1, 'class', 'dr-panel dr-row'], ['a', 1, 'id', 'main'], ['s', 1, 'gap', '8px'], ['s', 1, 'opacity', 0.5], ['i', 0, 1, 0],
    ['c', 2, 'svg'], ['a', 2, 'viewBox', '0 0 100 50'], ['i', 1, 2, 0],
    ['c', 3, 'linearGradient'], ['a', 3, 'id', 'g1'], ['i', 2, 3, 0],
    ['c', 4, 'path'], ['a', 4, 'd', 'M0 0 L10 10 Z'], ['a', 4, 'fill', 'url(#g1)'], ['a', 4, 'stroke', '#0b6bcb'], ['i', 2, 4, 0],
    ['c', 5, 'input'], ['a', 5, 'type', 'range'], ['a', 5, 'value', 42], ['a', 5, 'disabled', true], ['i', 1, 5, 0],
    ['t', 6, '<b>markup stays text</b>'], ['i', 1, 6, 0], ['x', 6, 'changed'],
    ['c', 7, 'canvas'], ['a', 7, 'alt', 'A drawing'], ['a', 7, 'width', 300], ['i', 1, 7, 0], ['v', 7], ['f', 5],
    ['l', 1, ['click', 'keydown'], 2], ['c', 8, 'button'], ['a', 8, 'type', 'button'], ['i', 1, 8, 5],
  ]), true);
  const div = t.root.firstChild, svg = div.firstChild, path = svg.childNodes[1];
  assert.equal(div.namespaceURI, HTML_NS); assert.equal(svg.namespaceURI, SVG_NS);
  assert.equal(div.getAttribute('id'), 'u-main');
  assert.equal(path.getAttribute('fill'), 'url(#u-g1)');
  assert.equal(div.style.props.opacity, '0.5');
  const input = div.childNodes.find((n) => n.localName === 'input');
  assert.equal(input.value, '42'); assert.equal(input.hasAttribute('disabled'), true);
  assert.equal(t.doc.activeElement, input);
  const canvas = div.childNodes.find((n) => n.localName === 'canvas');
  assert.equal(canvas.getAttribute('role'), 'img'); assert.equal(canvas.getAttribute('aria-label'), 'A drawing'); assert.equal(canvas.hasAttribute('alt'), false);
  assert.equal(t.canvases.length, 1);
  assert.equal(div.childNodes.find((n) => n.nodeType === 3).data, 'changed');
  assert.ok(div.childNodes.indexOf(div.childNodes.find((n) => n.localName === 'button')) < div.childNodes.indexOf(input), 'inserted before');
  assert.deepEqual(div.listeners.map((l) => [l.type, l.capture, l.passive]), [['click', true, false], ['keydown', true, false]]);
  assert.equal(run(t.R, [['l', 1, ['click'], 0]]), true);
  assert.deepEqual(div.listeners.map((l) => [l.type, l.passive]), [['click', true]], 'listen replaces the set');
  assert.equal(audit(t.root).ok, true);
  assert.equal(run(t.R, [['r', 1]]), true);
  assert.equal(t.root.childNodes.length, 0);
  assert.equal(run(t.R, [['c', 1, 'span'], ['i', 0, 1, 0]]), true, 'a removed id is forgotten and may be used again');
});

test('I1: every refusal row of the op table (7.2), and the document is unchanged after each', () => {
  const rows = [
    [[], ['c', 1, 'div', 'x'], 'op of the wrong length'],
    [[], ['c', 1], 'op too short'],
    [[], 'c', 'not an array'],
    [[], ['z', 1], 'unknown op'],
    [[], ['C', 1, 'div'], 'op name case'],
    [[], ['c', 0, 'div'], 'id 0'],
    [[], ['c', -1, 'div'], 'negative id'],
    [[], ['c', 1.5, 'div'], 'fractional id'],
    [[], ['c', 2147483647, 'div'], 'id over the range'],
    [[], ['c', '1', 'div'], 'string id'],
    [DIV, ['c', 1, 'span'], 'create: id in use'],
    [[], ['c', 1, 'DIV'], 'create: tag case'],
    [[], ['c', 1, 'constructor'], 'create: a prototype name'],
    [[], ['c', 1, '__proto__'], 'create: __proto__'],
    [[], ['c', 1, 'toString'], 'create: toString'],
    [DIV, ['t', 1, 'x'], 'text: id in use'],
    [[], ['t', 1, 'x'.repeat(2001)], 'text: too long'],
    [[], ['t', 1, 5], 'text: not a string'],
    [DIV, ['x', 1, 'x'], 'set text on an element'],
    [[['t', 1, 'a'], ['i', 0, 1, 0]], ['x', 1, 'y'.repeat(2001)], 'set text too long'],
    [[], ['x', 9, 'x'], 'set text of no node'],
    [[['c', 1, 'div']], ['i', 1, 2, 0], 'insert: parent not attached'],
    [[['c', 1, 'div'], ['c', 2, 'span']], ['i', 1, 2, 0], 'insert into a fresh parent'],
    [[['t', 1, 'a'], ['i', 0, 1, 0], ['c', 2, 'span']], ['i', 1, 2, 0], 'insert into a text node'],
    [[['c', 1, 'canvas'], ['i', 0, 1, 0], ['c', 2, 'span']], ['i', 1, 2, 0], 'insert into a canvas'],
    [[...DIV, ['c', 2, 'span'], ['i', 1, 2, 0]], ['i', 0, 2, 0], 'move: re-insert an attached node'],
    [[...DIV], ['i', 0, 1, 0], 'insert the same node twice'],
    [[...DIV], ['i', 0, 7, 0], 'insert a node never created'],
    [[...DIV, ['c', 2, 'span'], ['c', 3, 'span'], ['i', 0, 3, 0]], ['i', 1, 2, 3], 'before is not a child of parent'],
    [[...DIV, ['c', 2, 'span']], ['i', 1, 2, 9], 'before does not exist'],
    [[...DIV, ['c', 2, 'span']], ['i', -1, 2, 0], 'parent negative'],
    [[], ['r', 5], 'remove a node that does not exist'],
    [[], ['r', 0], 'remove the root'],
    [DIV, ['a', 1, 'href', 'x'], 'attribute not on the element'],
    [DIV, ['a', 1, 'ID', 'x'], 'attribute name case'],
    [DIV, ['a', 1, 'd', 'M0 0'], 'an SVG attribute on HTML'],
    [[['c', 1, 'path'], ['i', 0, 1, 0]], ['a', 1, 'title', 'x'], 'an HTML global on SVG'],
    [DIV, ['a', 1, 'id', '1abc'], 'ident pattern'],
    [DIV, ['a', 1, 'id', 'a b'], 'ident with a space'],
    [DIV, ['a', 1, 'class', 'dr-panel evil'], 'a class outside the list'],
    [DIV, ['a', 1, 'class', 'dr-row '.repeat(80)], 'classes over classChars'],
    [DIV, ['a', 1, 'class', 5], 'classes not a string'],
    [DIV, ['a', 1, 'role', 'link'], 'role outside the enum'],
    [DIV, ['a', 1, 'hidden', 'yes'], 'flag not a boolean'],
    [DIV, ['a', 1, 'aria-hidden', 'maybe'], 'bool outside true/false'],
    [DIV, ['a', 1, 'tabindex', '1.5'], 'int pattern'],
    [DIV, ['a', 1, 'title', 'x'.repeat(2001)], 'text over the limit'],
    [DIV, ['a', 1, 'title', Infinity], 'text: not a finite number'],
    [DIV, ['a', 1, 'title', { a: 1 }], 'an object value'],
    [[['c', 1, 'button'], ['i', 0, 1, 0]], ['a', 1, 'type', 'submit'], 'a button type other than button'],
    [[['c', 1, 'input'], ['i', 0, 1, 0]], ['a', 1, 'type', 'file'], 'an input type outside the enum'],
    [[['c', 1, 'input'], ['i', 0, 1, 0]], ['a', 1, 'type', 'image'], 'input type image'],
    [[['c', 1, 'path'], ['i', 0, 1, 0]], ['a', 1, 'd', 'M0 0 url(x)'], 'path pattern'],
    [[['c', 1, 'path'], ['i', 0, 1, 0]], ['a', 1, 'fill', 'url(https://x.test/a)'], 'paint with an address'],
    [[['c', 1, 'path'], ['i', 0, 1, 0]], ['a', 1, 'fill', 'url(#a b)'], 'paint with a bad local id'],
    [[['c', 1, 'path'], ['i', 0, 1, 0]], ['a', 1, 'clip-path', 'red'], 'localref takes only url(#id)'],
    [[['c', 1, 'path'], ['i', 0, 1, 0]], ['a', 1, 'transform', 'translate(1,2) url(x)'], 'transform pattern'],
    [[['c', 1, 'path'], ['i', 0, 1, 0]], ['a', 1, 'opacity', 'NaN'], 'num pattern'],
    [[['c', 1, 'path'], ['i', 0, 1, 0]], ['a', 1, 'opacity', true], 'num from a boolean'],
    [[['c', 1, 'stop'], ['i', 0, 1, 0]], ['a', 1, 'stop-color', 'url(#a)'], 'color takes no url'],
    [[['c', 1, 'canvas'], ['i', 0, 1, 0]], ['a', 1, 'width', 4097], 'canvas side over the limit'],
    [[['c', 1, 'canvas'], ['i', 0, 1, 0]], ['a', 1, 'height', 0], 'canvas side 0'],
    [[['c', 1, 'canvas'], ['a', 1, 'alt', 'x'], ['i', 0, 1, 0], ['v', 1]], ['a', 1, 'width', 10], 'canvas width after the hand-over'],
    [[['t', 1, 'a'], ['i', 0, 1, 0]], ['a', 1, 'title', 'x'], 'attribute on a text node'],
    [DIV, ['s', 1, 'background-image', 'none'], 'style property outside the list'],
    [DIV, ['s', 1, 'Color', 'red'], 'style property case'],
    [DIV, ['s', 1, 'color', 'red; background: url(x)'], 'styleRefuse: semicolon'],
    [DIV, ['s', 1, 'width', 'calc(1px)'], 'length pattern'],
    [DIV, ['s', 1, 'color', 'var(--x)'], 'styleRefuse: var('],
    [DIV, ['s', 1, 'color', 'url(x)'], 'styleRefuse: url('],
    [DIV, ['s', 1, 'color', 're\\64'], 'styleRefuse: escape'],
    [DIV, ['s', 1, 'display', 'contents'], 'style enum'],
    [DIV, ['s', 1, 'position', 'fixed'], 'position fixed'],
    [DIV, ['s', 1, 'transform', 'translate(1px) url(x)'], 'cssTransform'],
    [DIV, ['s', 1, 'width', '1'.repeat(201)], 'style over styleChars'],
    [DIV, ['s', 1, 'width', true], 'style from a boolean'],
    [DIV, ['s', 1, 'z-index', '1.5'], 'z-index int'],
    [[['t', 1, 'a'], ['i', 0, 1, 0]], ['s', 1, 'color', 'red'], 'style on a text node'],
    [DIV, ['l', 1, ['click', 'mouseover'], 0], 'listen: an event outside the list'],
    [DIV, ['l', 1, ['click', 'click'], 0], 'listen: twice the same event'],
    [DIV, ['l', 1, ['click'], 4], 'listen: flags over 3'],
    [DIV, ['l', 1, 'click', 0], 'listen: events not a list'],
    [DIV, ['l', 1, V.events.concat(['click']), 0], 'listen: more than listenEvents'],
    [DIV, ['l', 1, ['Click'], 0], 'listen: event case'],
    [DIV, ['v', 1], 'canvas op on a div'],
    [[['c', 1, 'canvas'], ['i', 0, 1, 0]], ['v', 1], 'a canvas without alt'],
    [[['c', 1, 'canvas'], ['a', 1, 'alt', 'x'], ['i', 0, 1, 0], ['v', 1]], ['v', 1], 'a canvas handed over twice'],
    [[['c', 1, 'div']], ['f', 1], 'focus a fresh element'],
    [[['t', 1, 'a'], ['i', 0, 1, 0]], ['f', 1], 'focus a text node'],
  ];
  for (const [setup, op, why] of rows) { refused(fresh(), setup, op, why); }
});

test('I1: the node and depth limits', () => {
  const t = fresh({ nodes: 10 });
  const ops = [];
  for (let i = 1; i <= 10; i++) { ops.push(['c', i, 'span'], ['i', 0, i, 0]); }
  refused(t, ops, ['c', 11, 'span'], 'node limit (element)');
  refused(t, [], ['t', 11, 'x'], 'node limit (text)');
});

test('I1: depth 32 is the deepest', () => {
  const d = fresh();
  const chain = [];
  for (let i = 1; i <= 32; i++) { chain.push(['c', i, 'div'], ['i', i - 1, i, 0]); }
  assert.equal(run(d.R, chain), true);
  assert.equal(d.R.apply(['c', 33, 'div']), true);
  refused(d, [], ['i', 32, 33, 0], 'depth 33');
});

test('I1: every barred element, in lower, upper and mixed case and with a namespace prefix', () => {
  const spell = (n) => [n, n.toLowerCase(), n.toUpperCase(), n[0].toUpperCase() + n.slice(1), 'svg:' + n, 'html:' + n, 'xlink:' + n, n + ' ', ' ' + n];
  for (const name of V.never.elements) {
    for (const s of spell(name)) { refused(fresh(), [], ['c', 1, s], 'element ' + s); }
  }
});

test('I1: every barred attribute and prefix, in every spelling, on an HTML and an SVG element', () => {
  const spell = (n) => [n, n.toUpperCase(), n[0].toUpperCase() + n.slice(1), 'xlink:' + n, 'svg:' + n];
  const names = V.never.attributes.concat(V.never.attributePrefixes.map((p) => /[:-]$/.test(p) ? p + 'x' : p === 'on' ? 'onclick' : p));
  for (const name of names) {
    for (const s of spell(name)) {
      for (const tag of ['div', 'input', 'svg', 'path', 'canvas']) {
        refused(fresh(), [['c', 1, tag], ['i', 0, 1, 0]], ['a', 1, s, 'x'], 'attribute ' + s + ' on ' + tag);
        refused(fresh(), [['c', 1, tag], ['i', 0, 1, 0]], ['a', 1, s, true], 'attribute ' + s + ' (true) on ' + tag);
      }
    }
  }
});

test('the site may lower a limit, never raise it', () => {
  const C = F.compile(V, { nodes: 100, depth: 999, text: -5 });
  assert.equal(C.limits.nodes, 100); assert.equal(C.limits.depth, 32); assert.equal(C.limits.text, 2000);
});

// ---------------------------------------------------------------------------------------------------- I2: the fuzz
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

test('I2: 100 000 schema-driven random patches; refused ops change nothing; the independent audit is clean after every 5 000', () => {
  const rand = rng(20261229), pick = (a) => a[Math.floor(rand() * a.length)];
  const tags = Object.keys(V.html).concat(Object.keys(V.svg)), hostileTags = V.never.elements.concat(['DIV', 'Svg', '__proto__', 'constructor', 'svg:a', '']);
  const attrs = Object.keys(V.attrTypes), hostileAttrs = V.never.attributes.concat(['onclick', 'onload', 'ONERROR', 'xlink:href', 'data-x', 'aria-owns', '__proto__', 'hasOwnProperty']);
  const styles = Object.keys(V.style), hostileStyles = ['background', 'background-image', 'content', 'behavior', '-moz-binding', 'list-style-image', 'mask', 'cssText'];
  const values = ['10', 10, 0.5, -3, 'red', '#fff', 'url(#a)', 'url(#u-a)', 'url(https://x.test/)', 'url(//x)', 'javascript:alert(1)', 'data:text/html,x',
    'dr-panel', 'dr-row dr-gap', 'evil', 'button', 'range', 'text', 'none', 'auto', '10px', 'calc(1px)', 'var(--x)', 'expression(1)', '@import x', '\\75rl(x)',
    'M0 0 L10 10', 'translate(1,2)', 'true', true, false, null, '<script>', 'a'.repeat(2500), Infinity, NaN, {}, [], 'img', 'polite', '0 0 10 10'];
  let t = fresh();
  let next = 1, accepted = 0, refusedOps = 0, audits = 0;
  const known = [0], attached = [0], why = {};
  const parent = () => (rand() < 0.7 ? attached[attached.length - 1 - Math.floor(rand() * Math.min(8, attached.length))] : pick(attached));
  for (let p = 1; p <= 100000; p++) {
    const n = 1 + Math.floor(rand() * 6);
    for (let k = 0; k < n; k++) {
      const r = rand();
      let op;
      if (r < 0.32 && t.R.count() > 2500) { op = ['r', pick(known)]; }       // keep under the node limit: remove as often as create
      else if (r < 0.22) { op = ['c', rand() < 0.95 ? next++ : pick(known), rand() < 0.8 ? pick(tags) : pick(hostileTags)]; }
      else if (r < 0.32) { op = ['t', next++, rand() < 0.95 ? 'text ' + p : 'x'.repeat(2100)]; }
      else if (r < 0.55) { op = ['i', rand() < 0.9 ? parent() : pick(known), next - 1 - Math.floor(rand() * 3), rand() < 0.8 ? 0 : pick(known)]; }
      else if (r < 0.75) { op = ['a', pick(known), rand() < 0.8 ? pick(attrs) : pick(hostileAttrs), pick(values)]; }
      else if (r < 0.88) { op = ['s', pick(known), rand() < 0.85 ? pick(styles) : pick(hostileStyles), pick(values)]; }
      else if (r < 0.92) { op = ['l', pick(known), rand() < 0.8 ? [pick(V.events)] : ['mouseover'], Math.floor(rand() * 5)]; }
      else if (r < 0.94) { op = ['r', t.R.count() > 3000 ? pick(attached) : pick(known)]; }
      else if (r < 0.96) { op = ['x', pick(known), 'set ' + p]; }
      else if (r < 0.97) { op = ['f', pick(known)]; }
      else if (r < 0.98) { op = ['v', pick(known)]; }
      else { op = pick([['c'], ['i', 0], 'c', null, ['c', 1, 'div', 1], ['a', 1, 'id'], { 0: 'c' }, ['q', 1]]); }
      const log = t.doc.log.length;
      const res = t.R.apply(op); if (process.env.FUZZ_WHY && res !== true) { why[res] = (why[res] || 0) + 1; }
      if (res === true) {
        accepted++;
        if ((op[0] === 'c' || op[0] === 't') && known.indexOf(op[1]) < 0) { known.push(op[1]); if (known.length > 400) { known.splice(1, 1); } }
        if (op[0] === 'i' && t.R.node(op[2]).nodeType === 1) { attached.push(op[2]); if (attached.length > 400) { attached.splice(1, 1); } }
        if (op[0] === 'r') { [attached, known].forEach((list) => { const k = list.indexOf(op[1]); if (k > 0) { list.splice(k, 1); } }); }
      } else {
        refusedOps++;
        assert.equal(t.doc.log.length, log, 'a refused op wrote: ' + JSON.stringify(op).slice(0, 100));
      }
    }
    if (p % 5000 === 0) {
      const a = audit(t.root);
      audits++;
      assert.ok(a.ok, 'audit after ' + p + ' patches: ' + a.bad.join('; '));
      if (p % 20000 === 0 && p < 100000) { t = fresh(); known.length = 1; attached.length = 1; }   // five documents of 20 000 patches each
    }
  }
  assert.equal(audits, 20);
  if (process.env.FUZZ_WHY) { console.log(JSON.stringify(why), accepted, t.R.count()); }
  assert.ok(accepted > 50000 && refusedOps > 50000, `accepted ${accepted}, refused ${refusedOps}`);
  if (process.env.FUZZ_WHY) { console.log(JSON.stringify(why)); }
  console.log(`fuzz: ${accepted} ops accepted, ${refusedOps} refused, ${audits} audits clean, ${t.R.count()} nodes at the end`);
});

// ---------------------------------------------------------------------------------------------------- I3: the source test
test('I3: the frame runtime uses no markup parser, no style text and no code from text, and cannot close its own script element', () => {
  for (const f of ['frame/drishti_sandbox_nodes.js', 'frame/drishti_sandbox_frame.js']) {     // the frame document's two scripts
    const code = readFileSync(new URL(f, HERE), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    for (const bad of ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write', 'setAttributeNS', 'DOMParser', 'createContextualFragment',
      'cssText', 'eval(', 'Function(', 'setTimeout(', 'importScripts', 'srcdoc', '.src =', 'createElement(']) {
      assert.ok(code.indexOf(bad) < 0, f + ' holds ' + bad);
    }
  }
  for (const f of ['frame/drishti_sandbox_nodes.js', 'frame/drishti_sandbox_frame.js', 'frame/drishti_sandbox_frame.css', 'frame/drishti_sandbox_worker.js',
    'frame/drishti_sandbox_audit.js']) {
    const text = readFileSync(new URL(f, HERE), 'utf8');
    assert.ok(!/<\/(script|style)/i.test(text) && text.indexOf('<!--') < 0, f + ' could end its element in the frame document');
  }
  assert.ok(!/url\(|@import|@font-face/i.test(readFileSync(new URL('frame/drishti_sandbox_frame.css', HERE), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')), 'the frame sheet names no address');
});

test('the audit is not empty: it finds a barred element, an address, an id without the prefix and a resource in a style', () => {
  const doc = new Document(), root = doc.createElement('div');
  const a = doc.createElementNS(HTML_NS, 'a'); a.setAttribute('href', 'https://x.test/'); root.appendChild(a);
  const d = doc.createElementNS(HTML_NS, 'div'); d.setAttribute('id', 'raw'); d.style.setProperty('color', 'url(x)'); root.appendChild(d);
  const p = doc.createElementNS(SVG_NS, 'path'); p.setAttribute('fill', 'url(#raw)'); root.appendChild(p);
  const r = audit(root);
  assert.equal(r.ok, false);
  assert.equal(r.bad.length, 6, r.bad.join('; '));
});

// ---------------------------------------------------------------------------------------------------- the containment audit ships with the frame files
test('the containment audit is one file: the release ships frame/drishti_sandbox_audit.js with its manifest hash, and the Node tests judge with it', async () => {
  const manifest = JSON.parse(readFileSync(new URL('drishti_sandbox_manifest.json', HERE), 'utf8'));
  const text = readFileSync(new URL('frame/drishti_sandbox_audit.js', HERE));
  assert.equal(manifest.files['drishti_sandbox_audit.js'], createHash('sha256').update(text).digest('hex'), 'the manifest pins the audit file');
  const m = await import('./drishti_sandbox_audit.mjs');
  assert.equal(m.AUDIT_FILE.href, new URL('frame/drishti_sandbox_audit.js', HERE).href, 'the test auditor is the shipped file, not a copy');
  const code = text.toString('utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const bad of ['fetch', 'XMLHttpRequest', 'postMessage', 'addEventListener', 'setInterval', 'setTimeout', 'import(', 'eval(', 'Function(']) {
    assert.ok(code.indexOf(bad) < 0, 'the audit does nothing by itself: it holds ' + bad);
  }
  const scope = {};
  runInNewContext(text.toString('utf8'), { window: scope });
  assert.deepEqual(Object.keys(scope), ['__drishtiAudit'], 'it defines one function and nothing else');
  assert.equal(JSON.stringify(scope.__drishtiAudit()), JSON.stringify({ ok: null, nodes: 0, bad: ['no root'] }), 'no document, no root: no verdict');
});
