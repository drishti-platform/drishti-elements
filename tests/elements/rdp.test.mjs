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
/* The Data Protocol client (drishti-data's rdpSource): the filter model as a filter tree, rows by offset and by cursor, groups, restricted
   columns refused in words, notices, as-of and historical answers, mask reasons registered, keyed patches in order with a resync on a gap,
   writes with an id. A fake host answers over fetch. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../../elements/drishti-data-rdp/src/drishti_index.js';
import * as C from '../../elements/drishti-values/src/drishti_index.js';

const SCHEMA = { name: 'sales', key: ['id'], can: ['sort', 'filter', 'group', 'offset', 'count', 'changes', 'asof', 'write'], version: { epoch: 'e1', seq: 5 },
  columns: [{ name: 'id', type: 'string' }, { name: 'region', type: 'string' }, { name: 'rev', type: 'decimal' }, { name: 'secret', type: 'string', masked: true, maskReason: 'entitlement' }] };

/** A fake host: records every request; answers by the table's rows. */
function host(opts) {
  opts = opts || {};
  const calls = [];
  const rows = Array.from({ length: 25 }, (_, i) => ({ id: 'T' + i, region: ['N', 'S'][i % 2], rev: i }));
  const json = (status, body) => ({ status: status, text: () => Promise.resolve(JSON.stringify(body)) });
  const fetch = (url, init) => {
    let path = url.replace('http://h/rdp', ''), body = init.body ? JSON.parse(init.body) : null;
    const plain = path.match(/^(\/tables\/[^/?]+)\/rows(?:\?(.*))?$/);        // PROTOCOL 4: GET rows carries limit, cursor, offset and asOf; read here as the same query
    if (plain) { path = plain[1] + '/query'; body = {}; new URLSearchParams(plain[2] || '').forEach((v, k) => { body[k] = k === 'limit' || k === 'offset' ? Number(v) : v; }); }
    calls.push({ path: path, method: init.method, body: body, headers: init.headers, plain: !!plain });
    if (path === '') return Promise.resolve(json(200, { protocol: 'rdp', v: 1, maskReasons: { entitlement: 'no entitlement to this desk' } }));
    if (path === '/tables/sales') return Promise.resolve(json(200, Object.assign({}, SCHEMA, opts.schema)));
    if (path === '/tables/sales/query') {
      if (body.group) return Promise.resolve(json(200, { table: 'sales', columns: ['region', 'childCount'], values: [['N', 13], ['S', 12]] }));
      const off = body.offset || 0;
      if (opts.cursor) {
        const at = body.cursor ? Number(body.cursor) : 0, page = rows.slice(at, at + body.limit);
        return Promise.resolve(json(200, { table: 'sales', rows: page, next: at + body.limit < 25 ? String(at + body.limit) : undefined }));
      }
      return Promise.resolve(json(200, { table: 'sales', columns: ['id', 'region', 'rev', 'secret'], values: rows.slice(off, off + body.limit).map((r) => [r.id, r.region, r.rev, { $masked: true, reason: 'entitlement' }]),
        total: 25, version: { epoch: 'e1', seq: 5 }, historical: !!body.asOf, notices: [{ id: 'scope', text: 'Counts only the desks you may see.', tone: 'muted' }] }));
    }
    if (path === '/tables/sales/write') return Promise.resolve(json(body.set.rev < 0 ? 422 : 200, body.set.rev < 0 ? { error: { code: 'rdp.write.invalid', message: 'no' } } : { change: body.id, state: 'applied' }));
    return Promise.resolve(json(404, { error: { code: 'rdp.table.unknown' } }));
  };
  return { fetch, calls, rows };
}

test('toRdpFilter is also the ONE converter of a linked page\'s neutral tree: every op, an or of ands, typed literals', () => {
  const c = (n) => ({ col: n }), l = (v, type) => (type ? { lit: v, type: type } : { lit: v });
  const ops = { eq: '==', ne: '!=', lt: '<', lte: '<=', gt: '>', gte: '>=' };
  Object.keys(ops).forEach((k) => assert.deepEqual(D.toRdpFilter({ field: 'qty', op: k, value: 3 }), { op: ops[k], args: [c('qty'), l(3)] }, k));
  assert.deepEqual(D.toRdpFilter({ field: 'desk', op: 'in', value: ['FX', 'Rates'] }), { op: 'in', args: [c('desk'), { list: [l('FX'), l('Rates')] }] });
  assert.deepEqual(D.toRdpFilter({ field: 'desk', op: 'nin', value: ['FX'] }), { op: '!', args: [{ op: 'in', args: [c('desk'), { list: [l('FX')] }] }] });
  assert.deepEqual(D.toRdpFilter({ field: 'desk', op: 'in', value: [] }), l(false), 'a pick of nothing selects nothing');
  assert.equal(D.toRdpFilter({ field: 'desk', op: 'nin', value: [] }), null, 'excluding nothing keeps every row');
  assert.deepEqual(D.toRdpFilter({ field: 'desk', op: 'in', value: ['FX', null] }), { op: '||', args: [{ op: 'in', args: [c('desk'), { list: [l('FX')] }] }, { op: 'is-null', args: [c('desk')] }] });
  assert.deepEqual(D.toRdpFilter({ field: 'desk', op: 'eq', value: null }), { op: 'is-null', args: [c('desk')] });
  assert.deepEqual(D.toRdpFilter({ field: 'desk', op: 'ne', value: null }), { op: '!', args: [{ op: 'is-null', args: [c('desk')] }] });
  const t = D.toRdpFilter({ or: [{ and: [{ field: 'desk', op: 'eq', value: 'FX' }, { field: 'n', op: 'eq', value: 1 }] }, { and: [{ field: 'desk', op: 'eq', value: 'Rates' }, { field: 'n', op: 'eq', value: 2 }] }] });
  assert.equal(t.op, '||');
  assert.equal(t.args.length, 2);
  assert.deepEqual(t.args[1], { op: '&&', args: [{ op: '==', args: [c('desk'), l('Rates')] }, { op: '==', args: [c('n'), l(2)] }] });
  assert.deepEqual(D.toRdpFilter({ and: [{ field: 'a', op: 'eq', value: 1 }] }), { op: '==', args: [c('a'), l(1)] }, 'a single child is not wrapped');
  assert.deepEqual(D.toRdpFilter({ field: 'd', op: 'gte', value: '2026-01-05T00:00' }, { kinds: { d: 'date' } }), { op: '>=', args: [c('d'), l('2026-01-05', 'date')] });
  assert.deepEqual(D.toRdpFilter({ field: 'p', op: 'gt', value: '1.50' }, { kinds: { p: 'decimal' } }), { op: '>', args: [c('p'), l('1.50', 'decimal')] });
  assert.throws(() => D.toRdpFilter({ field: 'x', op: 'like', value: 1 }), (e) => e.code === 'rdp.query.unsupported');
  assert.deepEqual(D.toRdpFilter({ region: { type: 'set', values: ['N'] } }), { op: 'in', args: [c('region'), { list: [l('N')] }] }, 'the grid model is told apart and unchanged');
  assert.equal(D.toRdpFilter(null), null);
});

test('toRdpFilter: the grid filter model becomes the protocol filter tree, never text', () => {
  assert.equal(D.toRdpFilter({}), null);
  const t = D.toRdpFilter({ region: { type: 'set', values: ['N', 'S'] }, rev: { type: 'number', op: 'between', value: 2, valueTo: 9 }, id: { op: 'startsWith', value: 'T1' } });
  assert.equal(t.op, '&&');
  assert.deepEqual(t.args[0], { op: 'in', args: [{ col: 'region' }, { list: [{ lit: 'N' }, { lit: 'S' }] }] });
  assert.deepEqual(t.args[1], { op: '&&', args: [{ op: '>=', args: [{ col: 'rev' }, { lit: 2 }] }, { op: '<=', args: [{ col: 'rev' }, { lit: 9 }] }] });
  assert.deepEqual(t.args[2], { op: 'starts_with', args: [{ op: 'lower', args: [{ col: 'id' }] }, { lit: 't1' }] });
  assert.deepEqual(D.toRdpFilter({ d: { type: 'date', op: 'gte', value: '2026-01-05T00:00' } }), { op: '>=', args: [{ col: 'd' }, { lit: '2026-01-05', type: 'date' }] });
  const ex = D.toRdpFilter({ r: { type: 'set', excluded: ['N', null] } });
  assert.equal(ex.op, '&&');
  const q = D.toRdpFilter({}, { quickFilter: 'fx new', quickColumns: ['a', 'b'] });
  assert.equal(q.op, '&&');
  assert.equal(q.args[0].op, '||');
  assert.throws(() => D.toRdpFilter({ x: { type: 'number', op: 'weird', value: 1 } }), (e) => e.code === 'rdp.query.unsupported');
  assert.deepEqual(D.toRdpSort([{ colId: 'rev', sort: 'desc' }, { colId: 'id', sort: 'asc' }]), [{ col: 'rev', dir: 'desc' }, { col: 'id', dir: 'asc' }]);
});

test('rdpSource: offset windows, push-down, restricted values and reasons, notices, capabilities from can', async () => {
  C.clearMaskReasons();
  const h = host(), seen = [];
  const s = D.rdpSource({ base: 'http://h/rdp', origin: 'http://h', table: 'sales', fetch: h.fetch, onNotices: (n) => seen.push(n) });
  const a = await s.getRows({ startRow: 10, endRow: 15, sortModel: [{ colId: 'rev', sort: 'desc' }], filterModel: { region: { type: 'set', values: ['N'] } } });
  assert.equal(a.rows.length, 5);
  assert.equal(a.rowCount, 25);
  assert.deepEqual(s.capabilities, { sort: true, filter: true, group: true, pivot: false, live: false });
  const q = h.calls.find((c) => c.path.endsWith('/query')).body;
  assert.equal(q.offset, 10);
  assert.equal(q.limit, 5);
  assert.deepEqual(q.sort, [{ col: 'rev', dir: 'desc' }]);
  assert.equal(q.filter.op, 'in');
  assert.equal(C.isMasked(a.rows[0].secret), true);
  assert.equal(C.maskReason(a.rows[0].secret), 'entitlement');
  assert.equal(C.maskWords(a.rows[0].secret), 'no entitlement to this desk', 'the host\'s reason words are registered');
  assert.deepEqual(s.notices(), [{ id: 'scope', text: 'Counts only the desks you may see.', tone: 'info' }]);
  assert.equal(seen.length, 1);
  assert.equal(s.historical(), false);
  assert.deepEqual(await s.restrictedColumns(), ['secret']);
});

test('rdpSource: a restricted column is refused for sort, filter and group in words, before the host is asked', async () => {
  const h = host(), said = [];
  const s = D.rdpSource({ base: 'http://h/rdp', origin: 'http://h', table: 'sales', fetch: h.fetch, onRefused: (w) => said.push(w) });
  await s.schema();
  const n = h.calls.length;
  await assert.rejects(s.getRows({ sortModel: [{ colId: 'secret', sort: 'asc' }] }), (e) => e.code === 'rdp.forbidden' && /Cannot sort by secret: the column is restricted/.test(e.message));
  await assert.rejects(s.getRows({ filterModel: { secret: { op: 'equals', value: 'x' } } }), (e) => /Cannot filter on secret/.test(e.message));
  await assert.rejects(s.getRows({ rowGroupCols: ['secret'] }), (e) => /Cannot group by secret/.test(e.message));
  assert.equal(h.calls.length, n, 'no request left');
  assert.equal(said.length, 3);
});

test('rdpSource: a table without a capability says so; one without offset is paged by cursors; groups push down', async () => {
  const h = host({ cursor: true, schema: { can: ['page', 'group'] } });
  const s = D.rdpSource({ base: 'http://h/rdp', origin: 'http://h', table: 'sales', fetch: h.fetch });
  const a = await s.getRows({ startRow: 12, endRow: 16 });
  assert.deepEqual(a.rows.map((r) => r.id), ['T12', 'T13', 'T14', 'T15']);
  const b = await s.getRows({ startRow: 16, endRow: 20 });
  assert.deepEqual(b.rows.map((r) => r.id), ['T16', 'T17', 'T18', 'T19']);
  await assert.rejects(s.getRows({ sortModel: [{ colId: 'rev', sort: 'asc' }] }), (e) => e.code === 'rdp.query.unsupported' && e.error.operation === 'sort');
  const g = await s.getRows({ rowGroupCols: ['region'], valueCols: [{ colId: 'rev', aggFunc: 'sum' }] });
  assert.deepEqual(g.rows.map((r) => r.region), ['N', 'S']);
  const gq = h.calls.filter((c) => c.body && c.body.group).pop().body.group;
  assert.deepEqual(gq.by, ['region']);
  assert.deepEqual(gq.values[1], { name: 'rev', agg: 'sum', col: 'rev' });
});

test('rdpSource: as of a date is a historical answer: not followed, not written', async () => {
  const h = host();
  const s = D.rdpSource({ base: 'http://h/rdp', origin: 'http://h', table: 'sales', fetch: h.fetch, asOf: '2026-01-31', live: true });
  const a = await s.getRows({ startRow: 0, endRow: 3 });
  assert.equal(h.calls.find((c) => c.path.endsWith('/query')).body.asOf, '2026-01-31');
  assert.equal(a.historical, true);
  assert.equal(s.capabilities.live, false);
  const ev = [];
  s.subscribe((m) => ev.push(m));
  assert.equal(ev[0].error.code, 'rdp.asof.live');
  await assert.rejects(s.write({ key: ['T1'], basedOn: 1, set: { rev: 1 } }), (e) => e.code === 'rdp.write.forbidden');
});

function stream(frames) {
  const enc = new TextEncoder(), text = frames.map((f) => 'event: msg\ndata: ' + JSON.stringify(f) + '\n\n').join('');
  let done = false;
  return { status: 200, body: { getReader: () => ({ read: () => (done ? Promise.resolve({ done: true }) : (done = true, Promise.resolve({ done: false, value: enc.encode(text) }))) }) } };
}

test('rdpSource.subscribe: patches in order, a duplicate dropped, a seq jump or another epoch resyncs', async () => {
  const h = host();
  const base = h.fetch;
  const frames = [{ t: 'msg', epoch: 'e1', seq: 6, data: { update: [{ id: 'T1', rev: 99 }] } }, { t: 'msg', epoch: 'e1', seq: 6, data: { update: [] } }, { t: 'msg', epoch: 'e1', seq: 7, data: { add: [{ id: 'N' }], remove: [['T2']] } }, { t: 'msg', epoch: 'e1', seq: 9, data: {} }];
  const f = (url, init) => (url.includes('/changes?') ? Promise.resolve(stream(frames)) : base(url, init));
  const s = D.rdpSource({ base: 'http://h/rdp', origin: 'http://h', table: 'sales', fetch: f, live: true });
  await s.getRows({ startRow: 0, endRow: 3 });
  const ev = [];
  await new Promise((resolve) => { s.subscribe((m) => { ev.push(m); if (m.type === 'resync') resolve(); }); });
  assert.deepEqual(ev.map((m) => m.type), ['patch', 'patch', 'resync']);
  assert.equal(ev[0].update[0].rev, 99);
  assert.deepEqual(ev[1].remove, [['T2']]);
  assert.equal(ev[2].reason, 'missed changes');
  assert.equal(D.rdpKeyId(['id'], { id: 'T2' }), 'T2');
});

test('rdpSource.write: an id is made (a ULID), the CSRF token goes along, a refusal rejects with the host\'s code', async () => {
  const h = host();
  const s = D.rdpSource({ base: 'http://h/rdp', origin: 'http://h', table: 'sales', fetch: h.fetch, csrf: () => 'tok' });
  const ok = await s.write({ key: ['T1'], basedOn: 1, set: { rev: 5 } });
  assert.equal(ok.state, 'applied');
  const c = h.calls.find((x) => x.path.endsWith('/write'));
  assert.match(c.body.id, /^[0-9A-HJKMNP-TV-Z]{26}$/);
  assert.equal(c.headers['X-Rachana-CSRF'], 'tok');
  await assert.rejects(s.write({ key: ['T1'], basedOn: 1, set: { rev: -1 } }), (e) => e instanceof D.RdpError && e.code === 'rdp.write.invalid' && e.status === 422);
});

test('rdpSource: a decimal filter is exact text (type decimal), a null group key is is-null, an expired cursor starts the walk again (PROTOCOL 6.2, 7)', async () => {
  assert.deepEqual(D.toRdpFilter({ rev: { op: 'gte', value: '1250.50' } }, { kinds: { rev: 'decimal' } }), { op: '>=', args: [{ col: 'rev' }, { lit: '1250.50', type: 'decimal' }] });
  assert.deepEqual(D.toRdpFilter({ rev: { type: 'number', op: 'lt', value: 3 } }), { op: '<', args: [{ col: 'rev' }, { lit: 3 }] }, 'a number column stays a number');
  const h = host({ schema: { can: ['sort', 'filter', 'group', 'offset', 'count'] } });
  const s = D.rdpSource({ base: 'http://h/rdp', origin: 'http://h', table: 'sales', fetch: h.fetch });
  await s.getRows({ startRow: 0, endRow: 5, filterModel: { rev: { op: 'gt', value: '0.10' } } });
  assert.deepEqual(h.calls.filter((c) => c.path.endsWith('/query')).pop().body.filter, { op: '>', args: [{ col: 'rev' }, { lit: '0.10', type: 'decimal' }] }, 'the schema says rev is decimal');
  await s.getRows({ startRow: 0, endRow: 5, rowGroupCols: ['region', 'id'], groupKeys: [null] });
  assert.deepEqual(h.calls.filter((c) => c.path.endsWith('/query')).pop().body.filter, { op: 'is-null', args: [{ col: 'region' }] });
  // cursors: the second ask resumes from a held cursor the host no longer knows (410), and the walk starts again from the first page
  const c = host({ cursor: true, schema: { can: ['page'] } });
  let expire = false;
  const f = (url, init) => {
    const body = init.body ? JSON.parse(init.body) : null;
    if (expire && body && body.cursor) { expire = false; return Promise.resolve({ status: 410, text: () => Promise.resolve(JSON.stringify({ error: { code: 'rdp.cursor.invalid', message: 'expired' } })) }); }
    return c.fetch(url, init);
  };
  const cs = D.rdpSource({ base: 'http://h/rdp', origin: 'http://h', table: 'sales', fetch: f });
  await cs.getRows({ startRow: 8, endRow: 12 });
  expire = true;
  const again = await cs.getRows({ startRow: 12, endRow: 16 });
  assert.deepEqual(again.rows.map((r) => r.id), ['T12', 'T13', 'T14', 'T15']);
});

test('rdpSource.baseDocument: read once, however often it is asked', async () => {
  const h = host();
  const s = D.rdpSource({ base: 'http://h/rdp', origin: 'http://h', table: 'sales', fetch: h.fetch });
  await s.baseDocument(); await s.baseDocument(); await s.schema();
  assert.equal(h.calls.filter((c) => c.path === '').length, 1);
});

test('G7 transport: a plain read (no filter, sort, group, columns, params) is GET rows; anything else is the query document by POST (PROTOCOL 4)', async () => {
  const h = host(), s = D.rdpSource({ base: 'http://h/rdp', origin: 'http://h', table: 'sales', fetch: h.fetch });
  await s.getRows({ startRow: 0, endRow: 10, sortModel: [], filterModel: {}, rowGroupCols: [], groupKeys: [], valueCols: [] });
  const first = h.calls.filter((c) => c.path.endsWith('/query')).pop();
  assert.equal(first.plain, true); assert.equal(first.method, 'GET'); assert.deepEqual(first.body, { limit: 10, offset: 0 });
  await s.getRows({ startRow: 0, endRow: 10, sortModel: [{ colId: 'rev', sort: 'desc' }], filterModel: {}, rowGroupCols: [], groupKeys: [], valueCols: [] });
  const second = h.calls.filter((c) => c.path.endsWith('/query')).pop();
  assert.equal(second.plain, false); assert.equal(second.method, 'POST'); assert.equal(second.body.sort[0].col, 'rev');
});

test('toRdpFilter: an "is in a list" / "is not in a list" filter (a set of values / excluded) reaches the wire as in / not in, numbers as written', () => {
  const c = { col: 'cpty' };
  assert.deepEqual(D.toRdpFilter({ cpty: { type: 'set', values: ['A1', 'B2'] } }), { op: 'in', args: [c, { list: [{ lit: 'A1' }, { lit: 'B2' }] }] });
  assert.deepEqual(D.toRdpFilter({ cpty: { type: 'set', excluded: ['A1', 'B2'] } }), { op: '!', args: [{ op: 'in', args: [c, { list: [{ lit: 'A1' }, { lit: 'B2' }] }] }] });
  assert.deepEqual(D.toRdpFilter({ cpty: { type: 'set', excluded: ['A1'] }, desk: { type: 'set', values: ['FX'] } }).op, '&&', 'with another column the two are anded');
  assert.deepEqual(D.toRdpFilter({ and: [{ field: 'cpty', op: 'nin', value: ['A1', 'B2'] }] }), { op: '!', args: [{ op: 'in', args: [c, { list: [{ lit: 'A1' }, { lit: 'B2' }] }] }] }, 'the neutral tree: the same node');
});
