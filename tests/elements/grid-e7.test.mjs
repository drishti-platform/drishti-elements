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
 */
/* Grid parity E07, server row model II: the server-side model over the Data Protocol host fixture (levels asked lazily at any depth, a sort re-asks only
   the open levels, select-all as all-except, Arrow and JSON pages draw the same, transactions, members) and serverSideSource over answers built from the
   shapes of Drishti's /api/v1/pivot/blocks (PivotBlocksController, BlockForm, ArrowAnswers.encode): a JSON answer and an Arrow answer, no server. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as D from '../../elements/drishti-data/src/drishti_index.js';
import * as S from '../../elements/drishti-grid-server/src/drishti_index.js';
import * as G from '../../elements/drishti-grid-model/src/drishti_index.js';

const A = createRequire(import.meta.url)('../../vendor/apache-arrow/21.1.0/Arrow.es2015.min.js');

// ---- the reference Data Protocol host: a table, its schema, query (filter tree, sort, group, offset, distinct), JSON or Arrow pages ----------------------

const ROWS = Array.from({ length: 48 }, (_, i) => ({ id: 'T' + String(i).padStart(2, '0'), region: ['N', 'S'][i % 2], desk: ['FX', 'IR', 'EQ'][Math.floor(i / 2) % 3], book: 'B' + (Math.floor(i / 6) % 4), qty: i }));
const SCHEMA = (can) => ({ name: 'trades', key: ['id'], can: can, columns: [{ name: 'id', type: 'string' }, { name: 'region', type: 'string' }, { name: 'desk', type: 'string' }, { name: 'book', type: 'string' }, { name: 'qty', type: 'int' }] });
const val = (n, r) => (n.col !== undefined ? r[n.col] : n.lit);
function holds(n, r) {
  switch (n.op) {
    case '&&': return n.args.every((a) => holds(a, r));
    case '==': return val(n.args[0], r) === val(n.args[1], r);
    case 'in': return n.args[1].list.some((x) => x.lit === r[n.args[0].col]);
    case '!': return !holds(n.args[0], r);
    default: throw new Error('the fixture host does not know ' + n.op);
  }
}
function host(opts) {
  opts = opts || {};
  const can = ['sort', 'filter', 'group', 'offset', 'count', 'distinct'].concat(opts.arrow ? ['arrow'] : []), calls = [];
  const json = (status, body) => ({ status: status, text: () => Promise.resolve(JSON.stringify(body)) });
  const arrow = (cols, meta) => {
    const t = A.tableFromArrays(cols), schema = new A.Schema(t.schema.fields, new Map(Object.entries(meta)));
    const bytes = A.tableToIPC(new A.Table(schema, t.batches.map((b) => new A.RecordBatch(schema, b.data))), 'stream');
    return { status: 200, arrayBuffer: () => Promise.resolve(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)) };
  };
  const fetch = (url, init) => {
    let path = url.replace('http://h/rdp', ''), body = init.body ? JSON.parse(init.body) : null;
    const plain = path.match(/^(\/tables\/[^/?]+)\/rows(?:\?(.*))?$/);
    if (plain) { path = plain[1] + '/query'; body = {}; new URLSearchParams(plain[2] || '').forEach((v, k) => { body[k] = k === 'limit' || k === 'offset' ? Number(v) : v; }); }
    if (path === '') { return Promise.resolve(json(200, { protocol: 'rdp', v: 1 })); }
    if (path === '/tables/trades') { return Promise.resolve(json(200, SCHEMA(can))); }
    if (path !== '/tables/trades/query') { return Promise.resolve(json(404, { error: { code: 'rdp.table.unknown' } })); }
    calls.push({ body: body, accept: (init.headers || {}).Accept });
    let rows = body.filter ? ROWS.filter((r) => holds(body.filter, r)) : ROWS.slice();
    const wantArrow = /arrow/.test((init.headers || {}).Accept || '');
    const reply = (columns, list) => (wantArrow
      ? arrow(Object.fromEntries(columns.map((c, i) => [c, list.map((v) => v[i])])), { 'rachana.table': 'trades' })
      : json(200, { table: 'trades', columns: columns, values: list, total: body.__total }));
    if (body.distinct) { const vs = Array.from(new Set(rows.map((r) => r[body.distinct.col]))).sort(); return Promise.resolve(reply([body.distinct.col], vs.map((v) => [v]))); }
    if (body.group) {
      const g = body.group.by[0], m = new Map();
      rows.forEach((r) => m.set(r[g], (m.get(r[g]) || 0) + 1));
      let list = Array.from(m.entries());
      if (body.sort && body.sort[0].col === 'childCount') { list.sort((a, b) => (body.sort[0].dir === 'desc' ? b[1] - a[1] : a[1] - b[1]) || (a[0] < b[0] ? -1 : 1)); } else { list.sort((a, b) => (a[0] < b[0] ? -1 : 1)); }
      return Promise.resolve(reply([g, 'childCount'], list.map((x) => [x[0], x[1]])));
    }
    if (body.sort) { const s = body.sort[0]; rows = rows.slice().sort((a, b) => (s.dir === 'desc' ? -1 : 1) * (a[s.col] < b[s.col] ? -1 : a[s.col] > b[s.col] ? 1 : 0)); }
    const total = rows.length, off = body.offset || 0, page = rows.slice(off, off + body.limit), cols = ['id', 'region', 'desk', 'book', 'qty'];
    if (wantArrow) { return Promise.resolve(arrow(Object.fromEntries(cols.map((c) => [c, page.map((r) => r[c])])), { 'rachana.table': 'trades', 'rachana.total': String(total) })); }
    return Promise.resolve(json(200, { table: 'trades', columns: cols, values: page.map((r) => cols.map((c) => r[c])), total: total }));
  };
  return { fetch, calls, groups: () => calls.filter((c) => c.body.group) };
}
const source = (h) => D.rdpSource({ base: 'http://h/rdp', origin: 'http://h', table: 'trades', fetch: h.fetch, arrow: A });
const GROUPS = { rowGroupCols: ['region', 'desk', 'book'], valueCols: [] };

/** Asks for every row on show until no level is waiting for a block. */
async function settle(m) { for (let i = 0; i < 12; i++) { const was = m.rowCount(); await m.ensureRange(0, Math.max(0, was - 1)); if (m.rowCount() === was && !m.cacheStats().inFlight) { break; } } }
const shownKeys = (m) => Array.from({ length: m.rowCount() }, (_, i) => m.rowAt(i)).map((r) => (r.kind === 'group' ? r.keys.join('/') : r.id));

test('three group levels open lazily, one request each, the parents\' keys as a filter (any depth)', async () => {
  const h = host(), m = new S.BlockServerRowModel({ datasource: source(h), blockSize: 10, fullBelow: 0 });
  m.setGrouping(GROUPS);
  await settle(m);
  assert.equal(h.groups().length, 1, 'only the top level is asked until a group opens');
  assert.deepEqual(h.groups()[0].body.group.by, ['region']);
  m.setExpanded(['N'], true);
  await settle(m);
  m.setExpanded(['N', 'FX'], true);
  await settle(m);
  const g = h.groups();
  assert.equal(g.length, 3, 'one request per level opened');
  assert.deepEqual(g.map((c) => c.body.group.by), [['region'], ['desk'], ['book']]);
  assert.deepEqual(g[1].body.filter, { op: '==', args: [{ col: 'region' }, { lit: 'N' }] });
  assert.deepEqual(g[2].body.filter, { op: '&&', args: [{ op: '==', args: [{ col: 'region' }, { lit: 'N' }] }, { op: '==', args: [{ col: 'desk' }, { lit: 'FX' }] }] });
  assert.equal(shownKeys(m)[0], 'N');
  assert.equal(m.rowAt(0).kind, 'group');
  assert.equal(m.rowAt(0).depth, 0);
  assert.ok(shownKeys(m).some((k) => k.split('/').length === 3), 'a third level is on show');
  const fr = m.blockFrame(['N'], 0);
  assert.ok(fr && typeof fr.rows === 'function' && fr.length > 0, 'a block is held as a frame');
});

test('a sort asks again only the open levels', async () => {
  const h = host(), m = new S.BlockServerRowModel({ datasource: source(h), blockSize: 10, fullBelow: 0 });
  m.setGrouping(GROUPS);
  await settle(m);
  m.setExpanded(['N'], true); await settle(m);
  m.setExpanded(['N', 'FX'], true); await settle(m);
  const before = h.groups().length;
  m.setSortModel([{ colId: 'region', sort: 'desc' }]);
  await settle(m);
  const again = h.groups().slice(before);
  assert.equal(again.length, 3, 'the top level and the two open ones, nothing else');
  assert.deepEqual(again.map((c) => c.body.group.by[0]).sort(), ['book', 'desk', 'region']);
  assert.deepEqual(again.find((c) => c.body.group.by[0] === 'region').body.sort, [{ col: 'region', dir: 'desc' }], 'the sort is pushed down to the level it orders');
  assert.ok(again.every((c) => !JSON.stringify(c.body.filter || '').includes('"S"')), 'the closed group S was not asked');
});

test('a small level is read whole and sorted here: the sort asks nothing; a leaf level read unfiltered is filtered here', async () => {
  const h = host(), m = new S.BlockServerRowModel({ datasource: source(h), blockSize: 10, fullBelow: 100 });
  m.setGrouping({ rowGroupCols: ['region'], valueCols: [] });
  await settle(m);
  assert.ok(m.isFull([]));
  const n = h.calls.length;
  m.setSortModel([{ colId: 'childCount', sort: 'desc' }]);
  await settle(m);
  assert.equal(h.calls.length, n, 'sorted here');
  const flat = new S.BlockServerRowModel({ datasource: source(h), blockSize: 10, fullBelow: 100 });
  await settle(flat);
  assert.ok(flat.isFull([]), 'the 48 rows were read whole (the first block, then the rest in one request)');
  assert.equal(flat.rowCount(), 48);
  const k = h.calls.length;
  flat.setSortModel([{ colId: 'qty', sort: 'desc' }]);
  flat.setFilterModel({ region: { type: 'set', values: ['N'] } });
  await settle(flat);
  assert.equal(h.calls.length, k, 'sorted and filtered here');
  assert.equal(flat.rowCount(), 24);
  assert.equal(flat.rowAt(0).row.qty, 46);
  flat.setFilterModel({});
  assert.equal(flat.rowCount(), 48);
  assert.equal(h.calls.length, k);
  const members = await flat.members('desk');
  assert.deepEqual(members, ['EQ', 'FX', 'IR']);
});

test('select-all then deselect two reports "all except 2", counting rows that are not loaded', async () => {
  const h = host(), m = new S.BlockServerRowModel({ datasource: source(h), blockSize: 10, fullBelow: 0 });
  await settle(m);
  assert.ok(m.cacheStats().blocks >= 1 && m.cacheStats().blocks <= 5);
  m.selectAll();
  assert.equal(m.selectionState().label, 'all');
  m.setSelected('T03', false);
  m.setSelected('T41', false);                     // a row in a block that was never loaded
  const s = m.selectionState();
  assert.equal(s.label, 'all except 2');
  assert.deepEqual(s.except.sort(), ['T03', 'T41']);
  assert.equal(s.count, 46);
  assert.ok(m.isSelected('T47') && !m.isSelected('T41'));
  m.setSelected('T41', true);
  assert.equal(m.selectionState().label, 'all except 1');
  m.deselectAll();
  m.setSelected('T05', true);
  assert.deepEqual(m.selectionState(), { all: false, ids: ['T05'], except: [], count: 1, label: '1 selected' });
});

test('an Arrow page and a JSON page draw the same rows; Arrow is asked of a table whose can has it', async () => {
  const hj = host(), ha = host({ arrow: true });
  const mj = new S.BlockServerRowModel({ datasource: source(hj), blockSize: 10, fullBelow: 0 }), ma = new S.BlockServerRowModel({ datasource: source(ha), blockSize: 10, fullBelow: 0 });
  for (const m of [mj, ma]) { m.setSortModel([{ colId: 'qty', sort: 'desc' }]); await settle(m); }
  assert.ok(ha.calls.some((c) => /arrow/.test(c.accept || '')), 'the host was asked for Arrow');
  assert.ok(!hj.calls.some((c) => /arrow/.test(c.accept || '')));
  const draw = (m) => Array.from({ length: 10 }, (_, i) => m.rowAt(i).row.toObject());
  assert.deepEqual(draw(ma), draw(mj));
  assert.equal(draw(ma)[0].qty, 47);
  for (const m of [mj, ma]) { m.setGrouping({ rowGroupCols: ['desk'], valueCols: [] }); await settle(m); }
  assert.deepEqual(Array.from({ length: 3 }, (_, i) => ma.rowAt(i).row.toObject()), Array.from({ length: 3 }, (_, i) => mj.rowAt(i).row.toObject()));
  assert.equal(ma.rowAt(0).count, 16);
});

test('transactions change the loaded blocks; members() is asked of the source under the other filters', async () => {
  const h = host(), m = new S.BlockServerRowModel({ datasource: source(h), blockSize: 10, fullBelow: 0 });
  await settle(m);
  const r = m.applyTransaction({ update: [{ id: 'T02', qty: 999 }], remove: ['T15'], add: [] });
  assert.equal(r.update.length, 1);
  assert.deepEqual(r.remove, ['T15']);
  assert.equal(m.rowAt(2).row.qty, 999, 'the loaded row changed');
  assert.equal(m.rowCount(), 47);
  assert.ok(m.blockFrame([], 0), 'the block before the removed row is kept as it is');
  assert.equal(m.blockFrame([], 1), null, 'the removed row\'s block and the later ones are asked again (their rows move up)');
  const added = m.applyTransaction({ add: [{ id: 'T99', qty: 1 }] });
  assert.equal(added.add.length, 0, 'a row past the loaded end is counted, not held');
  assert.equal(m.rowCount(), 48);
  m.setFilterModel({ region: { type: 'set', values: ['N'] }, desk: { type: 'set', values: ['FX'] } });
  const vals = await m.members('region');
  assert.deepEqual(vals, ['N', 'S'], 'the column\'s own filter is left out');
  const q = h.calls.filter((c) => c.body.distinct).pop().body;
  assert.equal(q.distinct.col, 'region');
  assert.ok(JSON.stringify(q.filter).includes('"desk"') && !JSON.stringify(q.filter).includes('"region"'));
});

// ---- serverSideSource over the shapes of Drishti's /api/v1/pivot/blocks ------------------------------------------------------------------------------------

const GROUP_ANSWER = { kind: 'group', level: 0, dim: 'productType', rowCount: 3, startRow: 0,
  rows: [{ productType: 'Bond', childCount: 12, notional: 1500.5 }, { productType: 'Swap', childCount: 7, notional: 910.25 }, { productType: 'Future', childCount: 2, notional: 40 }],
  totals: { childCount: 21, notional: 2450.75 }, exactness: 'exact', provenance: { engine: 'pivot' }, asOfNotices: [{ id: 'asof', text: 'as of close' }] };
const LEAF_ANSWER = { kind: 'leaf', level: 1, dim: null, rowCount: 5, startRow: 0,
  rows: [{ id: 'T1', productType: 'Swap', qty: 5, dv01: 1.5 }, { id: 'T2', productType: 'Swap', qty: 7 }, { id: 'T3', productType: 'Swap', qty: 9, dv01: 2.5 }], exactness: 'exact' };

/** The stream ArrowAnswers.encode writes for a `records` table: a column per key, text repeated as a dictionary, 64-bit integers, doubles; the rest of the answer in drishti.answer, the table in drishti.table. */
function d1Arrow(answer, absent) {
  const rest = Object.assign({}, answer); delete rest.rows;
  const keys = []; answer.rows.forEach((r) => Object.keys(r).forEach((k) => { if (!keys.includes(k)) { keys.push(k); } }));
  const cols = {};
  keys.forEach((k) => {
    const v = answer.rows.map((r) => (r[k] === undefined ? null : r[k]));
    const ints = v.every((x) => x === null || Number.isInteger(x)) && k !== 'dv01' && k !== 'notional', text = v.some((x) => typeof x === 'string');
    cols[k] = ints ? A.vectorFromArray(v.map((x) => (x === null ? null : BigInt(x))), new A.Int64()) : text ? A.vectorFromArray(v, new A.Dictionary(new A.Utf8(), new A.Int32())) : A.vectorFromArray(v, new A.Float64());
  });
  const t = A.tableFromArrays(cols), schema = new A.Schema(t.schema.fields, new Map([['drishti.answer', JSON.stringify(rest)], ['drishti.table', JSON.stringify({ shape: 'records', at: 'rows', absent: absent })]]));
  const bytes = A.tableToIPC(new A.Table(schema, t.batches.map((b) => new A.RecordBatch(schema, b.data))), 'stream');
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}
function d1Fetch(answer, absent, seen) {
  return (url, init) => {
    seen.push({ url: url, init: init, body: JSON.parse(init.body) });
    if (/arrow/.test(init.headers.Accept) && !seen.noArrow) {
      const buf = d1Arrow(answer, absent);
      return Promise.resolve({ ok: true, status: 200, headers: { get: (k) => (k.toLowerCase() === 'content-type' ? 'application/vnd.apache.arrow.stream' : null) }, arrayBuffer: () => Promise.resolve(buf) });
    }
    return Promise.resolve({ ok: true, status: 200, headers: { get: () => 'application/json' }, text: () => Promise.resolve(JSON.stringify(answer)) });
  };
}

test('serverSideSource: a D1-shaped JSON answer and a D1-shaped Arrow answer give the same block', async () => {
  for (const [answer, absent] of [[GROUP_ANSWER, []], [LEAF_ANSWER, ['dv01']]]) {
    const sa = [], sj = [];
    sj.noArrow = true;
    const req = { startRow: 0, endRow: 100, sortModel: [], filterModel: {}, quickFilter: '', rowGroupCols: answer.kind === 'group' ? ['productType'] : ['productType', 'id'], groupKeys: answer.kind === 'group' ? [] : ['Swap'], valueCols: [{ colId: 'notional', aggFunc: 'sum' }] };
    const ja = await D.serverSideSource('http://h/api/v1/pivot/blocks', { fetch: d1Fetch(answer, absent, sj), source: 'trade', arrow: false }).getRows(req);
    const aa = await D.serverSideSource('http://h/api/v1/pivot/blocks', { fetch: d1Fetch(answer, absent, sa), source: 'trade', Arrow: A }).getRows(req);
    assert.ok(/vnd\.apache\.arrow\.stream/.test(sa[0].init.headers.Accept) && !/arrow/.test(sj[0].init.headers.Accept));
    assert.equal(sa[0].body.source, 'trade');
    assert.deepEqual(sa[0].body.valueCols, [{ colId: 'notional', aggFunc: 'sum' }]);
    assert.equal(aa.frame.format, 'arrow');
    assert.deepEqual(aa.rows.map((r) => r.toObject()).map((o) => JSON.parse(JSON.stringify(o))), ja.rows.map((r) => JSON.parse(JSON.stringify(r))));
    ['rowCount', 'kind', 'level', 'dim', 'startRow', 'totals', 'exactness', 'provenance', 'asOfNotices'].forEach((k) => assert.deepEqual(aa[k], ja[k], k));
    if (absent.length) { assert.ok(!('dv01' in JSON.parse(JSON.stringify(aa.rows[1].toObject()))) && aa.rows[1].dv01 === undefined, 'a key the record left out stays left out'); }
    const draw = async (src) => { const m = new S.BlockServerRowModel({ datasource: src, blockSize: 10, fullBelow: 0 }); m.setGrouping({ rowGroupCols: req.rowGroupCols.slice(0, 1), valueCols: req.valueCols }); await settle(m); return Array.from({ length: m.rowCount() }, (_, i) => { const r = m.rowAt(i); return [r.kind, r.id, JSON.parse(JSON.stringify(r.row))]; }); };
    const sj2 = [], sa2 = [];
    sj2.noArrow = true;
    assert.deepEqual(await draw(D.serverSideSource('u', { fetch: d1Fetch(GROUP_ANSWER, [], sa2), source: 'trade', Arrow: A })), await draw(D.serverSideSource('u', { fetch: d1Fetch(GROUP_ANSWER, [], sj2), source: 'trade', arrow: false })));
  }
});

test('serverSideSource: a problem answer rejects with the server\'s words', async () => {
  const f = () => Promise.resolve({ ok: false, status: 403, statusText: 'Forbidden', headers: { get: () => 'application/json' }, text: () => Promise.resolve(JSON.stringify({ code: 'DRS-1', message: 'column masked' })) });
  await assert.rejects(D.serverSideSource('u', { fetch: f }).getRows({}), (e) => e.status === 403 && /column masked/.test(e.message));
});

test('the server-blocks row model is registered and the plain server model is untouched', () => {
  assert.ok(G.rowModelNames().includes('server-blocks'));
  assert.ok(G.rowModelNames().includes('server'));
  assert.equal(G.rowModelProblems(new S.BlockServerRowModel({ datasource: { getRows: () => Promise.resolve({ rows: [] }) } })).length, 0);
});
