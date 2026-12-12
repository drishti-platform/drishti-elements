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
/* The Data Protocol client's graph reads (lane G, PROTOCOL 6.5 and 6.6): sample, around and distinct are sent only when the table declares
   them; hidden and more are carried; nodes are read by id in chunks of 500; an unknown node answers nothing. The fake host is written from
   the protocol's text (the query fields, the answer's hidden and more), not from the client's code. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as D from '../../elements/drishti-data-rdp/src/drishti_index.js';

const A = createRequire(import.meta.url)('../../vendor/apache-arrow/21.1.0/Arrow.es2015.min.js');
const json = (status, body) => ({ status, text: () => Promise.resolve(JSON.stringify(body)) });
const NODE_SCHEMA = (can) => ({ name: 'g.nodes', key: ['id'], can, columns: [{ name: 'id', type: 'string' }, { name: 'label', type: 'string' }, { name: 'secret', type: 'string', masked: true }], graph: { role: 'nodes', pair: 'g.edges' } });
const EDGE_SCHEMA = (can) => ({ name: 'g.edges', key: ['id'], can, columns: [{ name: 'id', type: 'string' }, { name: 'source', type: 'string' }, { name: 'target', type: 'string' }, { name: 'w', type: 'float' }],
  graph: { role: 'edges', pair: 'g.nodes', weight: 'w' } });

/** A host with n nodes and edges i -> i+1; queries recorded; its `sample` and `around` answers as PROTOCOL 6.5 words them. */
function host(opts) {
  opts = opts || {};
  const n = opts.nodes || 8, calls = [];
  const nodes = Array.from({ length: n }, (_, i) => ({ id: 'n' + i, label: 'Node ' + i }));
  const edges = Array.from({ length: n - 1 }, (_, i) => ({ id: 'e' + i, source: 'n' + i, target: 'n' + (i + 1), w: i }));
  const fetch = (url, init) => {
    let path = url.replace('http://h/rdp', ''), body = init.body ? JSON.parse(init.body) : null;
    const plain = path.match(/^(\/tables\/[^/?]+)\/rows(?:\?(.*))?$/);      // PROTOCOL 4: the plain read, as the same query
    if (plain) { path = plain[1] + '/query'; body = {}; new URLSearchParams(plain[2] || '').forEach((v, k) => { body[k] = k === 'limit' || k === 'offset' ? Number(v) : v; }); }
    calls.push({ path, method: init.method, body });
    if (path === '') { return Promise.resolve(json(200, { protocol: 'rdp', v: 1 })); }
    if (path === '/tables/g.nodes') { return Promise.resolve(json(200, NODE_SCHEMA(opts.nodeCan || ['filter', 'distinct']))); }
    if (path === '/tables/g.edges') { return Promise.resolve(json(200, EDGE_SCHEMA(opts.edgeCan || ['filter', 'sample', 'around', 'distinct']))); }
    if (path === '/tables/g.nodes/query') {
      const ids = body.filter && body.filter.op === 'in' ? body.filter.args[1].list.map((x) => x.lit) : null;
      if (body.distinct) { return Promise.resolve(json(200, { table: 'g.nodes', columns: ['label', 'count'], values: [['Node 0', 1], ['Node 1', 1]], more: true })); }
      return Promise.resolve(json(200, { table: 'g.nodes', rows: nodes.filter((x) => !ids || ids.includes(x.id)).filter((x) => !(opts.hide || []).includes(x.id)) }));
    }
    if (path === '/tables/g.edges/query') {
      if (body.around) {
        const at = body.around.node, hit = edges.filter((e) => e.source === at || e.target === at);
        return Promise.resolve(json(200, { table: 'g.edges', rows: hit, total: hit.length }));          // an unknown node: empty rows, 200
      }
      if (body.sample) { const kept = edges.slice().sort((a, b) => b.w - a.w).slice(0, body.sample.top); return Promise.resolve(json(200, { table: 'g.edges', rows: kept, total: edges.length, hidden: edges.length - kept.length })); }
      return Promise.resolve(json(200, { table: 'g.edges', rows: edges.slice(body.cursor ? Number(body.cursor) : 0, (body.cursor ? Number(body.cursor) : 0) + Math.min(3, body.limit)),
        next: (body.cursor ? Number(body.cursor) : 0) + 3 < edges.length ? String((body.cursor ? Number(body.cursor) : 0) + 3) : undefined }));
    }
    return Promise.resolve(json(404, { error: { code: 'rdp.table.unknown' } }));
  };
  return { fetch, calls };
}
const src = (h, table) => D.rdpSource({ base: 'http://h/rdp', origin: 'http://h', table, fetch: h.fetch });
const queries = (h) => h.calls.filter((c) => c.path.endsWith('/query'));

test('sample, around and distinct are never sent for a table that does not declare them (rdp.query.unsupported, nothing asked)', async () => {
  const h = host({ edgeCan: ['filter'] }), s = src(h, 'g.edges');
  for (const [name, call] of [['sample', () => s.sample({ top: 5, by: 'w' })], ['around', () => s.sample({ around: { node: 'n1' } })], ['distinct', () => s.distinct('source')]]) {
    await assert.rejects(call(), (e) => e.code === 'rdp.query.unsupported' && e.error.operation === name, name);
  }
  assert.equal(queries(h).length, 0);
});

test('sample sends {top, by, keep} with the filter as a tree and returns the host\'s hidden and total', async () => {
  const h = host(), s = src(h, 'g.edges');
  const r = await s.sample({ top: 3, by: 'w', keep: { source: { op: 'equals', value: 'n0' } }, filter: { op: '>=', args: [{ col: 'w' }, { lit: 0 }] } });
  const q = queries(h)[0].body;
  assert.equal(q.sample.top, 3); assert.equal(q.sample.by, 'w'); assert.equal(q.sample.keep.op, '==');
  assert.deepEqual(q.filter, { op: '>=', args: [{ col: 'w' }, { lit: 0 }] });
  assert.ok(!('sort' in q) && !('limit' in q) && !('offset' in q));
  assert.equal(r.rows.length, 3); assert.equal(r.hidden, 4); assert.equal(r.total, 7);
  await assert.rejects(s.sample({ top: 0, by: 'w' }), (e) => e.code === 'rdp.query.invalid');
});

test('rdpGraph.load: the heaviest edges, then their nodes by id in chunks of 500; hidden is the host\'s', async () => {
  const h = host({ nodes: 1200, edgeCan: ['filter', 'sample'] }), g = D.rdpGraph({ base: 'http://h/rdp', origin: 'http://h', name: 'g', fetch: h.fetch });
  const r = await g.load({ top: 1100, by: 'w' });
  assert.equal(r.edges.length, 1100); assert.equal(r.hidden, 1199 - 1100);
  const chunks = queries(h).filter((c) => c.path === '/tables/g.nodes/query');
  assert.ok(chunks.length >= 3 && chunks.every((c) => c.body.filter.op === 'in' && c.body.filter.args[0].col === 'id' && c.body.filter.args[1].list.length <= 500), chunks.length);
  assert.equal(new Set(r.nodes.map((x) => x.id)).size, r.nodes.length);
  assert.deepEqual(Object.keys(r.edges[0]).sort(), ['id', 'source', 'target', 'w']);
});

test('rdpGraph.load reads every edge when the table has no sample (hidden is then null); an edge whose node the host did not send is dropped and counted', async () => {
  const h = host({ edgeCan: ['filter'], hide: ['n3'] }), g = D.rdpGraph({ base: 'http://h/rdp', origin: 'http://h', name: 'g', fetch: h.fetch });
  const r = await g.load({ top: 2, by: 'w' });
  assert.equal(r.hidden, null); assert.equal(r.edges.length + r.dropped, 7); assert.equal(r.dropped, 2);
  assert.ok(queries(h).filter((c) => c.path === '/tables/g.edges/query').every((c) => !c.body.sample));
});

test('rdpGraph.expand: around a node (hops, dir), sampled inside when top and by are given; an unknown node answers nothing', async () => {
  const h = host(), g = D.rdpGraph({ base: 'http://h/rdp', origin: 'http://h', name: 'g', fetch: h.fetch });
  const r = await g.expand({ id: 'n2', hops: 2, dir: 'out' });
  const q = queries(h)[0].body;
  assert.deepEqual(q.around, { node: 'n2', hops: 2, dir: 'out' }); assert.ok(!q.sample);
  assert.deepEqual(r.edges.map((e) => e.id).sort(), ['e1', 'e2']); assert.deepEqual(r.nodes.map((x) => x.id).sort(), ['n1', 'n2', 'n3']);
  const none = await g.expand({ id: 'nope' });
  assert.deepEqual([none.nodes.length, none.edges.length], [0, 0]);
  const s = await g.expand({ id: 'n2', top: 1, by: 'w' });
  assert.deepEqual(queries(h).filter((c) => c.path === '/tables/g.edges/query').pop().body.sample, { top: 1, by: 'w' }); assert.ok(s.edges.length >= 0);
});

test('distinct: {col, limit, search, counts} with only filter beside it, values with counts, more; a masked column is refused in words', async () => {
  const h = host(), s = src(h, 'g.nodes');
  const r = await s.distinct('label', { limit: 2, search: 'node', counts: true, filter: { label: { op: 'startsWith', value: 'N' } } });
  const q = queries(h)[0].body;
  assert.deepEqual(q.distinct, { col: 'label', limit: 2, search: 'node', counts: true });
  assert.deepEqual(Object.keys(q).sort(), ['distinct', 'filter']);
  assert.deepEqual(r.values, [{ value: 'Node 0', count: 1 }, { value: 'Node 1', count: 1 }]); assert.equal(r.more, true);
  let said = ''; const t = D.rdpSource({ base: 'http://h/rdp', origin: 'http://h', table: 'g.nodes', fetch: h.fetch, onRefused: (w) => { said = w; } });
  await assert.rejects(t.distinct('secret'), (e) => e.code === 'rdp.forbidden'); assert.match(said, /restricted/);
  assert.equal(queries(h).length, 1);
});

test('Arrow pages carry rachana.hidden and rachana.more (PROTOCOL 5.2)', () => {
  const f = [new A.Field('id', new A.Utf8(), true, new Map())];
  const schema = new A.Schema(f, new Map([['rachana.table', 'g.edges'], ['rachana.hidden', '12'], ['rachana.more', 'true']]));
  const t = new A.Table(schema, new A.RecordBatch(schema, A.makeData({ type: new A.Struct(f), length: 1, children: [A.vectorFromArray(['e1'], new A.Utf8()).data[0]] })));
  const p = D.rdpArrowPage(A, A.tableToIPC(t, 'stream'));
  assert.equal(p.hidden, 12); assert.equal(p.more, true);
});
