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
/* drishti-graph, wave 2 (lane G) without a page: edge types and status words (look, legend, tables, SVG). */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G_0 from '../../elements/drishti-graph-core/src/drishti_index.js';
import * as G_1 from '../../elements/drishti-graph-table/src/drishti_index.js';
const G = { ...G_0, ...G_1 };
import { visualTheme } from '../../elements/drishti-visual/src/drishti_index.js';

const theme = visualTheme({});
const nodes = ['a', 'b', 'c'].map((id) => ({ id }));
const model = () => new G.GraphModel({ nodes, edges: [{ source: 'a', target: 'b', status: 'denied' }, { source: 'b', target: 'c', type: 'calls' }, { source: 'a', target: 'c' }] });
const EDGE_TYPES = { denied: { label: 'Denied', tone: 'bad', line: 'dashed', end: 'cross' }, calls: { label: 'Calls', line: 'dotted', flow: true } };

test('G1 encode: the look of an edge by status, then type; the legend lists the words in use with their count', () => {
  const m = model(), vis = G.visibleGraph(m, {}, {});
  const enc = G.encode(vis, {}, { theme, types: {}, typeOrder: [''], radius: [5, 18], measures: {}, format: String, edgeTypes: EDGE_TYPES });
  const look = (id) => enc.edges.get(m.edgeList().find((e) => e.id === id).id);
  assert.equal(look('a→b').line, 'dashed'); assert.equal(look('a→b').end, 'cross'); assert.ok(look('a→b').colour);
  assert.equal(look('b→c').line, 'dotted'); assert.equal(look('b→c').flow, true); assert.equal(look('b→c').colour, null);
  assert.equal(look('a→c').line, 'solid'); assert.equal(look('a→c').end, 'arrow');
  assert.deepEqual(enc.legend.edges.map((e) => [e.key, e.label, e.line, e.end, e.count]), [['denied', 'Denied', 'dashed', 'cross', 1], ['calls', 'Calls', 'dotted', 'arrow', 1]]);
});

test('G1: status wins over type; without edgeTypes the look is today\'s and the legend has no edge words', () => {
  const m = new G.GraphModel({ nodes, edges: [{ source: 'a', target: 'b', status: 'denied', type: 'calls' }] });
  const vis = G.visibleGraph(m, {}, {}), base = { theme, types: {}, typeOrder: [''], radius: [5, 18], measures: {}, format: String };
  assert.equal(G.encode(vis, {}, Object.assign({ edgeTypes: EDGE_TYPES }, base)).edges.get('a→b').line, 'dashed');
  const plain = G.encode(vis, {}, base);
  assert.deepEqual(plain.legend.edges, []);
  assert.deepEqual([plain.edges.get('a→b').line, plain.edges.get('a→b').end, plain.edges.get('a→b').colour], ['solid', 'arrow', null]);
});

test('G1: the SVG keeps the dash and the cross; the adjacency rows carry the words', () => {
  const m = model(), vis = G.visibleGraph(m, {}, {}), th = theme;
  const enc = G.encode(vis, {}, { theme: th, types: {}, typeOrder: [''], radius: [5, 18], measures: {}, format: String, edgeTypes: EDGE_TYPES });
  const pos = new Map([['a', { x: 0, y: 0 }], ['b', { x: 100, y: 0 }], ['c', { x: 50, y: 80 }]]);
  const svg = G.toSvg({ nodes: vis.nodes, edges: vis.edges, pos, look: enc.nodes, edgeLook: enc.edges, frames: [], selected: new Set(), path: null, directed: true, theme: th, labelSize: 11 }, { x: 0, y: 0, w: 100, h: 80 });
  assert.match(svg, /stroke-dasharray="6 4"/); assert.match(svg, /stroke-dasharray="2 3"/); assert.match(svg, /M[^"]*L[^"]*M[^"]*L/);
  const words = (e) => (EDGE_TYPES[e.status] || EDGE_TYPES[e.type] || {}).label || '';
  const rows = G.adjacencyRows(vis.nodes, vis.edges, true, words);
  assert.ok(rows.find((r) => r.id === 'a').out.some((t) => t.includes('Denied')));
  const csv = G.graphCsv(vis.nodes, vis.edges, [{ field: 'id', header: 'Id' }], words);
  assert.match(csv, /Denied/);
});

// ---- G3: the diff ------------------------------------------------------------------------------------------------------------------------
const DIFF = () => ({ added: { nodes: [{ id: 'd', label: 'D' }], edges: [{ source: 'c', target: 'd' }] }, removed: { nodes: [], edges: ['a→c'] }, changed: { nodes: [{ id: 'b', fields: ['label', 'risk'] }], edges: [] } });

test('G3 diffMarks: added, removed and changed with their fields; unknown ids are reported and left out', () => {
  const m = model(); m.applyTransaction({ addNodes: [{ id: 'd', label: 'D' }], addEdges: [{ source: 'c', target: 'd' }] });
  const d = DIFF(); d.removed.nodes = ['zz']; d.changed.edges = [{ id: 'nope', fields: ['x'] }];
  const r = G.diffMarks(m, d);
  assert.equal(r.nodes.get('d'), 'added'); assert.equal(r.nodes.get('b'), 'changed'); assert.equal(r.edges.get('c→d'), 'added'); assert.equal(r.edges.get('a→c'), 'removed');
  assert.deepEqual(r.unknown.sort(), ['nope', 'zz']);
  assert.equal(r.rows.find((x) => x.id === 'b').fields, 'label, risk'); assert.equal(r.nodes.has('zz'), false);
  assert.deepEqual(G.diffCounts(r), { added: 2, removed: 1, changed: 1 });
  assert.deepEqual(G.DIFF_MARKS.added, { tone: 'good', glyph: '+' }); assert.equal(G.DIFF_MARKS.removed.tone, 'bad'); assert.equal(G.DIFF_MARKS.changed.glyph, '~');
});

test('G3 quietNodes: unmarked nodes that touch no marked edge', () => {
  const m = model(); m.applyTransaction({ addNodes: [{ id: 'q' }, { id: 'r' }], addEdges: [{ source: 'q', target: 'r' }] });
  const marks = G.diffMarks(m, { removed: { edges: ['a→b'] }, changed: { nodes: [{ id: 'c', fields: ['x'] }] } });
  assert.deepEqual(G.quietNodes(m, marks).sort(), ['q', 'r']);
});

// ---- G4: the layout worker ----------------------------------------------------------------------------------------------------------
function bigGraph(n) {
  let seed = 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const nodes = Array.from({ length: n }, (_, i) => ({ id: 'n' + i, label: 'Node ' + i, type: 't' + (i % 4), group: 'g' + (i % 7), region: 'r' + (i % 3) }));
  const edges = []; for (let i = 0; i < n * 2; i++) { const a = Math.floor(rnd() * n), b = Math.floor(rnd() * n); if (a !== b) { edges.push({ id: 'e' + i, source: 'n' + a, target: 'n' + b, weight: 1 + (i % 3) }); } }
  return { nodes, edges };
}
/** A worker stand-in: the message crosses by structured clone (no Maps, no functions) and the real solveLayout answers. */
class FakeWorker {
  constructor(url, o) { FakeWorker.started.push([url, o]); }
  postMessage(m, t) { const c = structuredClone(m, { transfer: t || [] }); FakeWorker.posted.push(c); const r = structuredClone(G.solveLayout(c)); queueMicrotask(() => this.onmessage && this.onmessage({ data: r })); }
  terminate() { FakeWorker.terminated++; }
}
FakeWorker.started = []; FakeWorker.posted = []; FakeWorker.terminated = 0;
const same = (a, b) => { assert.equal(a.size, b.size); a.forEach((p, id) => { assert.deepEqual(p, b.get(id), id); }); };

test('G4 the client: positions through the worker equal the page\'s, for layered and force (seed 7) on 500 nodes; the rank function crosses as a number', async () => {
  const g = bigGraph(500), c = new G.LayoutClient({ Worker: FakeWorker, url: 'x.js' });
  const rank = (n) => Number(n.id.slice(1)) % 5, fixed = new Map([['n3', { x: 7, y: 9 }]]);
  for (const [name, lo] of [['layered', { rank, fixed }], ['layered', {}], ['force', { seed: 7 }], ['radial', {}], ['grouped', { groupBy: 'region' }]]) {
    const r = await c.run(name, g, lo), page = G.layout(name, g, lo);
    same(r.positions, page.positions); assert.deepEqual(r.frames, page.frames);
  }
  assert.equal(FakeWorker.started.length, 1);
  assert.ok(FakeWorker.posted.every((m) => !('rank' in m.options) && !m.nodes && !m.edges && m.wire.nk instanceof Int32Array && m.wire.xy instanceof Float64Array && m.wire.ek instanceof Int32Array));   // 3.6: typed arrays over one table of values, transferred, not 15,000 cloned objects
  assert.equal(FakeWorker.posted[0].options.hasRank, true);
  c.destroy();
});

test('G4 the client: a newer request supersedes an older (the stale answer is dropped); a failing worker rejects once and is given up', async () => {
  const g = bigGraph(60), c = new G.LayoutClient({ Worker: FakeWorker, url: 'x.js' });
  const a = c.run('circular', g, {}), b = c.run('radial', g, {});
  assert.equal(await a, null); same((await b).positions, G.layout('radial', g, {}).positions);
  class Broken { postMessage() { queueMicrotask(() => this.onerror && this.onerror(new Error('csp'))); } terminate() {} }
  const d = new G.LayoutClient({ Worker: Broken, url: 'x.js' });
  await assert.rejects(d.run('circular', g, {}), /stopped/); assert.equal(d.usable(), false);
  await assert.rejects(d.run('circular', g, {}));
});
