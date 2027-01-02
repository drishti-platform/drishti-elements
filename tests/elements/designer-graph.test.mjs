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
/* drishti-designer-graph (ELM-023), the document under Node: typed ports and what refuses a connection, every operation one undoable step on the
   designer's own CommandStack, the operations told to the host (and their inverses on undo and redo) replayed onto a copy of the document, align and
   auto layout through the shared rules, markers keyed by id, the outline. The drawn canvas is tested in a browser (test_elements_designer_graph_browser.py). */
import test from 'node:test';
import { parseYamlTree } from '../../elements/drishti-designer/src/drishti_yaml-read.js';
import { NODE_FOOT, NODE_HEAD, NODE_W, PORT_ROW, nodeSize, portPoint, splitEnd } from '../../elements/drishti-designer-graph/src/drishti_graph-doc.js';
import assert from 'node:assert/strict';
import * as KPublic from '../../elements/drishti-designer/src/drishti_index.js';
import { CommandStack } from '../../elements/drishti-designer/src/drishti_index.js';
import * as GPublic from '../../elements/drishti-designer-graph/src/drishti_graph-entry.js';
const K = { ...KPublic, parseYamlTree };
const G = { ...GPublic, NODE_W, NODE_HEAD, PORT_ROW, NODE_FOOT, nodeSize, portPoint, splitEnd };

const KINDS = {
  role: { label: 'Role', ports: [{ id: 'in', dir: 'in', type: 'message', label: 'In' }, { id: 'out', dir: 'out', type: 'message', label: 'Out' }, { id: 'log', dir: 'out', type: 'log', label: 'Log' }] },
  board: { label: 'Board', ports: [{ id: 'in', dir: 'in', type: 'message', label: 'In' }, { id: 'any', dir: 'in', type: 'any', label: 'Anything' }] },
  topic: { label: 'Topic', ports: [{ id: 'in', dir: 'in', type: 'log', label: 'In' }, { id: 'out', dir: 'out', type: 'message', label: 'Out' }] }
};
const make = (extra) => {
  const stack = new CommandStack({ now: () => 0 });
  const doc = new G.GraphDoc(Object.assign({ kinds: KINDS, stack }, extra));
  const told = [];
  doc.on('ops', (e) => told.push(e));
  return { doc, stack, told };
};
const seed = (d) => { d.load({ nodes: [{ id: 'a', kind: 'role', label: 'Planner', at: { x: 0, y: 0 } }, { id: 'b', kind: 'role', label: 'Writer', at: { x: 300, y: 0 } }, { id: 'c', kind: 'board', label: 'Board', at: { x: 600, y: 80 } }], edges: [] }); };

/** replays told operations onto a plain copy of the document (the stand-in of the text patcher) */
const replay = (base, events) => {
  const d = JSON.parse(JSON.stringify(base));
  events.forEach((e) => e.ops.forEach((o) => {
    const m = /^(nodes|edges)(?:\[(\d+)\])?$/.exec(o.path), list = d[m[1]];
    if (o.op === 'insertItem') { list.splice(o.at, 0, JSON.parse(JSON.stringify(o.value))); }
    else if (o.op === 'removeItem') { list.splice(o.at, 1); }
    else if (o.op === 'setKey') { list[+m[2]][o.key] = JSON.parse(JSON.stringify(o.value)); }
    else if (o.op === 'removeKey') { delete list[+m[2]][o.key]; }
  }));
  return d;
};

test('a connection joins an output to an input of one type, and says why it is refused', () => {
  const { doc } = make(); seed(doc);
  assert.match(doc.refuse('a.out', 'a.in'), /cannot send to itself/);
  assert.match(doc.refuse('a.in', 'b.in'), /output to an input/);
  assert.match(doc.refuse('a.log', 'b.in'), /carries log but In takes message/);
  assert.equal(doc.refuse('a.log', 'c.any'), null, 'any takes every type');
  const r = doc.connect('a.out', 'b.in');
  assert.deepEqual([r.ok, doc.edges.length], [true, 1]);
  assert.match(doc.connect('a.out', 'b.in').why, /Already connected/);
  assert.equal(doc.edges.length, 1);
  assert.match(doc.refuse('x.out', 'b.in'), /no such port/);
});

test('the host rule refuses in its own words', () => {
  const { doc } = make({ rule: (c) => (c.toNode.kind === 'board' && c.fromNode.kind === 'topic' ? 'A topic never feeds a board directly.' : null) });
  doc.load({ nodes: [{ id: 't', kind: 'topic', label: 'Topic', at: { x: 0, y: 0 } }, { id: 'b', kind: 'board', label: 'Board', at: { x: 300, y: 0 } }], edges: [] });
  assert.equal(doc.connect('t.out', 'b.in').why, 'A topic never feeds a board directly.');
});

test('every operation is one undoable step, and undo and redo restore the document exactly', () => {
  const { doc, stack } = make(); seed(doc);
  const start = doc.toDocument();
  const n = doc.addNode('topic', { x: 300, y: 200 });
  doc.connect('a.out', 'b.in'); doc.connect('b.out', 'c.in');
  doc.move(['a', 'b'], 24, 48);
  doc.rename('c', 'Review board');
  assert.ok(doc.reconnect(doc.edges[1].id, 'to', 'c.any').ok); assert.ok(n);
  assert.equal(stack.state().size, 6);
  const end = doc.toDocument();
  for (let i = 0; i < 6; i++) { stack.undo(); }
  assert.deepEqual(doc.toDocument(), start);
  for (let i = 0; i < 6; i++) { stack.redo(); }
  assert.deepEqual(doc.toDocument(), end);
  assert.equal(doc.node('c').label, 'Review board');
});

test('deleting a node takes its edges as one step; undo brings back every edge at its place', () => {
  const { doc, stack } = make(); seed(doc);
  doc.connect('a.out', 'b.in'); doc.connect('b.out', 'c.in'); doc.connect('a.log', 'c.any');
  const before = doc.toDocument(), size = stack.state().size;
  assert.equal(doc.remove(['b']), 3);
  assert.deepEqual([doc.nodes.length, doc.edges.length], [2, 1]);
  assert.equal(stack.state().size, size + 1);
  stack.undo();
  assert.deepEqual(doc.toDocument(), before);
  assert.equal(doc.remove([doc.edges[1].id]), 1);
  assert.equal(doc.edges.length, 2);
});

test('the keys that move a node in a row are one step (merged)', () => {
  const { doc, stack } = make(); seed(doc);
  for (let i = 0; i < 4; i++) { doc.move(['a'], 24, 0, { merge: true }); }
  assert.equal(stack.state().size, 1);
  assert.equal(doc.node('a').at.x, 96);
  stack.undo();
  assert.equal(doc.node('a').at.x, 0);
});

test('operations told to the host replay onto the document, and so do their inverses on undo and redo', () => {
  const { doc, stack, told } = make(); seed(doc);
  const base = doc.toDocument();
  doc.addNode('topic', { x: 10, y: 10 }); doc.connect('a.out', 'b.in'); doc.move(['b'], 5, 7); doc.rename('a', 'Lead'); doc.remove(['b']);
  assert.deepEqual(replay(base, told), doc.toDocument());
  const ins = told.find((e) => e.ops[0].op === 'insertItem');
  assert.deepEqual([ins.how, ins.ops[0].path, ins.ops[0].at], ['run', 'nodes', 3]);
  const setKey = told.find((e) => e.ops[0].op === 'setKey' && e.ops[0].key === 'at');
  assert.deepEqual([setKey.ops[0].path, setKey.ops[0].value], ['nodes[1]', { x: 305, y: 7 }]);
  stack.undo(); stack.undo();
  assert.deepEqual(replay(base, told), doc.toDocument());
  assert.equal(told[told.length - 1].how, 'undo');
  stack.redo();
  assert.deepEqual(replay(base, told), doc.toDocument());
  assert.equal(told[told.length - 1].how, 'redo');
});

test('applyOps drives the yaml-write patch primitives (a stand-in records the calls) and stops at a refusal', () => {
  const calls = [], ok = (n) => (...a) => { calls.push([n].concat(a.slice(1))); return { text: a[0] + '|' + n }; };
  const write = { setKey: ok('setKey'), removeKey: ok('removeKey'), insertItem: ok('insertItem'), removeItem: ok('removeItem'), moveItem: ok('moveItem') };
  const { doc, told } = make(); seed(doc);
  doc.connect('a.out', 'b.in'); doc.move(['a'], 5, 0); doc.remove(['a']);
  const r = G.applyOps('T', told.flatMap((e) => e.ops), write);
  assert.ok(r.text.startsWith('T|insertItem|setKey|'));
  assert.deepEqual(calls[0], ['insertItem', 'edges', 0, { id: 'e1', from: 'a.out', to: 'b.in' }]);
  assert.deepEqual(calls[1], ['setKey', 'nodes[0]', 'at', { x: 5, y: 0 }]);
  const bad = G.applyOps('T', [{ op: 'removeItem', path: 'edges', at: 0 }, { op: 'setKey', path: 'x', key: 'k', value: 1 }], Object.assign({}, write, { setKey: () => ({ error: 'edit it in Advanced' }) }));
  assert.equal(bad.error, 'edit it in Advanced');
  assert.match(G.applyOps('T', [{ op: 'moveItem', path: 'a' }], {}).error, /not there/);
});

test('align uses the layout rules of the grid canvas; auto layout puts a layered graph left to right in one step', () => {
  const { doc, stack } = make(); seed(doc);
  doc.connect('a.out', 'b.in'); doc.connect('b.out', 'c.in');
  const size = stack.state().size;
  assert.equal(doc.align(['a', 'b', 'c'], 'top'), true);
  assert.deepEqual(doc.nodes.map((n) => n.at.y), [0, 0, 0]);
  assert.equal(doc.align(['a', 'b', 'c'], 'top'), false, 'nothing moved: no step');
  doc.autoLayout('layered', { direction: 'LR' });
  assert.equal(stack.state().size, size + 2);
  const x = (id) => doc.node(id).at.x;
  assert.ok(x('a') < x('b') && x('b') < x('c'), 'the chain runs left to right');
  assert.ok(x('b') - x('a') >= 168 + 24, 'with room for an edge between the nodes');
  stack.undo();
  assert.deepEqual(doc.nodes.map((n) => n.at.y), [0, 0, 0]);
  assert.equal(doc.align(['a'], 'left'), false, 'one node cannot be aligned');
});

test('ports sit on the node edges: inputs on the left, outputs on the right, rows below the head', () => {
  const { doc } = make(); seed(doc);
  const a = doc.node('a'), out = G.portPoint(a, 'out', KINDS), log = G.portPoint(a, 'log', KINDS), inn = G.portPoint(a, 'in', KINDS);
  assert.deepEqual([inn.x, out.x, log.x], [0, G.NODE_W, G.NODE_W]);
  assert.equal(log.y - out.y, G.PORT_ROW);
  assert.equal(inn.y, G.NODE_HEAD + G.PORT_ROW / 2);
  assert.equal(G.nodeSize(a, KINDS).h, G.NODE_HEAD + 2 * G.PORT_ROW + G.NODE_FOOT);
  assert.deepEqual(G.splitEnd('role-1.out'), { node: 'role-1', port: 'out' });
  assert.deepEqual(doc.candidates('a.out', 'c').map((c) => c.end), ['c.in', 'c.any']);
  assert.deepEqual(doc.candidates('a.log', 'c').map((c) => c.end), ['c.any']);
});

test('markers are kept by node and edge id, counted, and ids that are gone are dropped; the outline lists each node with its sends', () => {
  const { doc } = make(); seed(doc);
  const e = doc.connect('a.out', 'b.in').id;
  let told = null; doc.on('markers', (c) => { told = c; });
  const c = doc.setMarkers({ a: { level: 'error', text: 'No receiver of its log.' }, [e]: [{ level: 'warning', text: 'Unused.' }, { level: 'warning', text: 'Slow.' }], nope: { level: 'error', text: 'x' } });
  assert.deepEqual(c, { errors: 1, warnings: 2 });
  assert.deepEqual(told, c);
  assert.equal(doc.markers.nope, undefined);
  const o = doc.outline();
  assert.deepEqual(o.map((n) => n.id), ['a', 'b', 'c']);
  assert.deepEqual([o[0].children[0].id, o[0].children[0].label], [e, '→ Writer']);
  assert.deepEqual(doc.setMarkers({}), { errors: 0, warnings: 0 });
});

test('a document that is loaded is not a step; a node of an unknown kind is not added; ids never clash', () => {
  const { doc, stack, told } = make(); seed(doc);
  assert.deepEqual([stack.state().size, told.length], [0, 0]);
  assert.equal(doc.addNode('nope', { x: 0, y: 0 }), null);
  const ids = [doc.addNode('role', { x: 0, y: 0 }), doc.addNode('role', { x: 0, y: 0 })];
  assert.notEqual(ids[0], ids[1]);
  assert.throws(() => new G.GraphDoc({ kinds: KINDS }), /command stack/);
});

test('the operations patch the text of an unedited document with the real yaml-write primitives: comments, key order and unknown keys survive', () => {
  const text = ['# formation of the review team', 'formation: review   # not ours', 'nodes:', '  # the planner', '  - id: a', '    kind: role', '    label: Planner', '    at: {x: 0, y: 0}', '    owner: ana   # extension key',
    '  - id: b', '    kind: role', '    label: Writer', '    at:', '      x: 300', '      y: 0', 'edges: []', 'extra: keep'].join('\n') + '\n';
  const { doc, stack, told } = make();
  // the document the host holds is the text's own values
  const model = { nodes: [{ id: 'a', kind: 'role', label: 'Planner', at: { x: 0, y: 0 }, owner: 'ana' }, { id: 'b', kind: 'role', label: 'Writer', at: { x: 300, y: 0 } }], edges: [] };
  doc.load(model); told.length = 0;
  doc.move(['b'], 24, 0); doc.connect('a.out', 'b.in'); doc.rename('a', 'Lead');
  const r = G.applyOps(text, told.flatMap((e) => e.ops), K);
  assert.equal(r.error, undefined, r.error);
  assert.ok(r.text.includes('# formation of the review team') && r.text.includes('formation: review   # not ours') && r.text.includes('# the planner') && r.text.includes('owner: ana   # extension key'));
  assert.ok(r.text.includes('extra: keep'));
  assert.ok(/label: Lead/.test(r.text) && /x: 324/.test(r.text) && /from: a\.out/.test(r.text) && /to: b\.in/.test(r.text));
  assert.ok(r.text.includes('    label: Writer'), 'the node nobody renamed keeps its bytes');
  // undo is the inverse operations: the text comes back
  stack.undo(); stack.undo(); stack.undo();
  const back = G.applyOps(r.text, told.slice(told.length - 3).flatMap((e) => e.ops), K);
  assert.equal(back.error, undefined, back.error);
  assert.ok(back.text.includes('label: Planner') && back.text.includes('x: 300') && !back.text.includes('from: a.out'));
  const parsed = K.parseYamlTree(back.text);
  assert.ok(parsed);
});
