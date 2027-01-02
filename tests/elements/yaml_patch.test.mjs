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
// The patch primitives of yaml-write: only the touched lines change, in the document's own line ending, BOM and last line.
import test from 'node:test';
import { yamlScalar } from '../../elements/drishti-designer/src/drishti_yaml-write.js';
import assert from 'node:assert/strict';
import * as KPublic from '../../elements/drishti-designer/src/drishti_index.js';
const K = { ...KPublic, yamlScalar };

const DOC = ['# a page', 'title: T', 'pages:', '  - id: one   # first', '    panels:', '      - { id: a, kind: metric }', '      - id: b', '        kind: table', '        wells:', '          columns: [x, y]',
  '      # a note', '      - id: c', '        kind: chart', '  - id: two', '    panels: []', 'tail: 1'];
const shapes = {
  LF: (t) => t,
  CRLF: (t) => t.replace(/\n/g, '\r\n'),
  'no final newline': (t) => t.replace(/\n$/, ''),
  BOM: (t) => '\uFEFF' + t,
  'CRLF+BOM+no final': (t) => '\uFEFF' + t.replace(/\n/g, '\r\n').replace(/\r\n$/, ''),
};
const base = DOC.join('\n') + '\n';
const lf = (t) => t.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
const value = (t) => K.readYaml(lf(t)).value;

for (const [name, shape] of Object.entries(shapes)) {
  test('patch primitives keep the other lines as found: ' + name, () => {
    const t = shape(base);
    const sameOutside = (out, a, b) => { // lines before a and after b of the old text are untouched
      const o = lf(t).split('\n'), n = lf(out).split('\n');
      assert.deepEqual(n.slice(0, a), o.slice(0, a));
      assert.deepEqual(n.slice(n.length - (o.length - b - 1)), o.slice(b + 1));
    };
    const noBareLf = (out) => { if (/\r\n/.test(t)) { assert.ok(!/(^|[^\r])\n/.test(out.replace(/^\uFEFF/, '')), 'a bare LF in a CRLF text'); } };
    let r = K.setKey(t, 'pages[0].panels[2]', 'title', 'Hello');
    assert.ok(r.text, r.error); noBareLf(r.text); sameOutside(r.text, 12, 12);
    assert.equal(value(r.text).pages[0].panels[2].title, 'Hello');
    r = K.setKey(t, 'pages[0].panels[2]', 'kind', 'table');           // an existing key: its lines are replaced
    assert.equal(value(r.text).pages[0].panels[2].kind, 'table'); noBareLf(r.text);
    r = K.setKey(t, '', 'owner', 'me');
    assert.equal(value(r.text).owner, 'me'); noBareLf(r.text);
    assert.equal(r.text.endsWith('\n') || r.text.endsWith('\r\n'), /\n$/.test(t));
    r = K.removeKey(t, 'pages[0].panels[2]', 'kind');
    assert.equal(value(r.text).pages[0].panels[2].kind, undefined); noBareLf(r.text);
    r = K.insertItem(t, 'pages[0].panels', 1, { id: 'n', kind: 'markdown', text: 'hi' });
    assert.deepEqual(value(r.text).pages[0].panels.map((p) => p.id), ['a', 'n', 'b', 'c']); noBareLf(r.text);
    r = K.insertItem(t, 'pages[0].panels', 3, { id: 'z', kind: 'metric' });
    assert.deepEqual(value(r.text).pages[0].panels.map((p) => p.id), ['a', 'b', 'c', 'z']); noBareLf(r.text);
    r = K.insertItem(t, 'pages[1].panels', 0, { id: 'y', kind: 'metric' });     // an empty [] becomes a block list
    assert.deepEqual(value(r.text).pages[1].panels, [{ id: 'y', kind: 'metric' }]); assert.equal(value(r.text).tail, 1);
    r = K.insertItem(t, 'pages[0].extra', 0, { id: 'q' });                       // a missing list is made
    assert.deepEqual(value(r.text).pages[0].extra, [{ id: 'q' }]);
    r = K.removeItem(t, 'pages[0].panels', 1);
    assert.deepEqual(value(r.text).pages[0].panels.map((p) => p.id), ['a', 'c']); noBareLf(r.text);
    r = K.removeItem(t, 'pages[0].panels', 2);
    assert.deepEqual(value(r.text).pages[0].panels.map((p) => p.id), ['a', 'b']);
    r = K.moveItem(t, 'pages[0].panels', 0, 2);
    assert.deepEqual(value(r.text).pages[0].panels.map((p) => p.id), ['b', 'c', 'a']); noBareLf(r.text);
    r = K.moveItem(t, 'pages[0].panels', 2, 0);
    assert.deepEqual(value(r.text).pages[0].panels.map((p) => p.id), ['c', 'a', 'b']);
    assert.equal(lf(r.text).split('\n').length, lf(t).split('\n').length, 'a move changes no line count');
    assert.equal(lf(K.moveItem(K.moveItem(t, 'pages[0].panels', 0, 2).text, 'pages[0].panels', 2, 0).text), lf(t), 'move and move back = the bytes');
    // undo = the bytes: the old text is the one the host keeps (a command holds whole texts)
    assert.equal(K.removeItem(K.insertItem(t, 'pages[0].panels', 1, { id: 'n' }).text, 'pages[0].panels', 1).text.length, t.length);
  });
}

test('a target the primitives cannot patch by lines is refused in words, and nothing is written', () => {
  const flowItem = 'pages:\n  - id: p\n    panels:\n      - { id: a, kind: metric }\n';
  assert.match(K.setKey(flowItem, 'pages[0].panels[0]', 'title', 'x').error, /inline.*Advanced/);
  assert.match(K.insertItem('panels: [ { id: a } ]\n', 'panels', 1, { id: 'b' }).error, /inline.*Advanced/);
  assert.match(K.insertItem('a: &x\n  - 1\nb: *x\n', 'a', 0, 5).error || '', /anchor|alias|inline|list/);
  assert.match(K.removeItem('x: 1\n---\ny: 2\n', 'a', 0).error, /document|list/);
  assert.match(K.setKey('x: 1\n---\ny: 2\n', '', 'z', 1).error, /more than one YAML document/);
  assert.match(K.removeItem('a:\n  - &k 1\n  - 2\n', 'a', 0).error, /anchor/);
  assert.match(K.setKey('a: 1\n', 'nope', 'k', 1).error, /no mapping/);
  assert.match(K.removeItem('a:\n  - 1\n', 'a', 5).error, /no item/);
});

test('the same text comes back when nothing changes, and a missing document is a new one', () => {
  assert.equal(K.moveItem(base, 'pages[0].panels', 1, 1).text, base);
  assert.equal(K.setKey('', '', 'a', 1).text, 'a: 1\n');
});

test('a scalar that starts with @ is quoted (a plain @ is not YAML), and dumped values read back', () => {
  assert.equal(K.yamlScalar('@.ORDER_ID'), '"@.ORDER_ID"');
  assert.equal(K.yamlScalar('$.rows'), '$.rows');
  const t = K.insertItem('panels:\n  - id: a\n', 'panels', 1, { id: 'b', bind: '@.X', rows: '$.orders' }).text;
  assert.deepEqual(K.readYaml(t).value.panels[1], { id: 'b', bind: '@.X', rows: '$.orders' });
});
