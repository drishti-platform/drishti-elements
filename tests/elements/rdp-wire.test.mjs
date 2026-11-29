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
/* The wire of the Data Protocol client (rdpSource): Arrow pages, NDJSON pages, the bridge, and the change stream (filtered, conflated,
   windowed), as-of. One fake host answers over fetch or over the bridge channel. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as D from '../../elements/drishti-data/src/drishti_index.js';

const A = createRequire(import.meta.url)('../../vendor/apache-arrow/21.1.0/Arrow.es2015.min.js');
const can = ['sort', 'filter', 'offset', 'count', 'changes', 'changes.filter', 'changes.window', 'asof', 'write', 'arrow'];
const SCHEMA = { name: 'sales', key: ['id'], can: can, version: { epoch: 'e1', seq: 5 }, columns: [{ name: 'id', type: 'string' }, { name: 'rev', type: 'decimal' }] };
const json = (status, body) => ({ status: status, text: () => Promise.resolve(JSON.stringify(body)) });

/** An Arrow IPC page: id, rev (decimal 2), secret masked in row 1; total 7 and next in the schema metadata. */
function arrowBytes() {
  const fields = [new A.Field('id', new A.Utf8(), true, new Map()), new A.Field('rev', new A.Decimal(2, 12, 128), true, new Map()),
    new A.Field('secret', new A.Utf8(), true, new Map()), new A.Field('secret$masked', new A.Bool(), true, new Map([['rachana.masked', 'secret']]))];
  const cols = { id: A.vectorFromArray(['T0', 'T1'], new A.Utf8()), secret: A.vectorFromArray(['a', ''], new A.Utf8()), 'secret$masked': A.vectorFromArray([false, true], new A.Bool()) };
  const dec = A.vectorFromArray([new Uint32Array([1250, 0, 0, 0]), new Uint32Array([5, 0, 0, 0])].map((u) => u), new A.Decimal(2, 12, 128));
  const schema = new A.Schema(fields, new Map([['rachana.table', 'sales'], ['rachana.epoch', 'e1'], ['rachana.seq', '5'], ['rachana.total', '7'], ['rachana.next', 'c2']]));
  const data = fields.map((f, i) => (i === 1 ? dec.data[0] : cols[f.name].data[0]));
  const t = new A.Table(schema, new A.RecordBatch(schema, A.makeData({ type: new A.Struct(fields), length: 2, children: data })));
  return A.tableToIPC(t, 'stream');
}

test('Arrow page: cells in their JSON form, masked cells, version, total and next', async () => {
  const seen = [];
  const bytes = arrowBytes();
  const src = D.rdpSource({ base: 'http://h/rdp', table: 'sales', form: 'arrow', arrow: A, fetch: (url, init) => {
    seen.push(init.headers.Accept);
    if (url.endsWith('/tables/sales')) { return Promise.resolve(json(200, SCHEMA)); }
    if (url.endsWith('/rdp')) { return Promise.resolve(json(200, {})); }
    return Promise.resolve({ status: 200, arrayBuffer: () => Promise.resolve(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)) });
  } });
  const p = await src.page({ limit: 2 });
  assert.ok(seen.includes('application/vnd.apache.arrow.stream'));
  assert.deepEqual(p.rows.map((r) => r.id), ['T0', 'T1']);
  assert.equal(p.rows[0].rev, '12.50');
  assert.equal(p.rows[0].secret, 'a');
  assert.deepEqual(p.rows[1].secret, { $masked: true });
  assert.equal(p.total, 7); assert.equal(p.next, 'c2'); assert.deepEqual(p.version, { epoch: 'e1', seq: 5 });
});

test('Arrow asked of a table without arrow in can is read as JSON', async () => {
  const seen = [];
  const src = D.rdpSource({ base: 'http://h/rdp', table: 'sales', form: 'arrow', arrow: A, fetch: (url, init) => {
    if (url.endsWith('/tables/sales')) { return Promise.resolve(json(200, Object.assign({}, SCHEMA, { can: ['sort'] }))); }
    if (url.endsWith('/rdp')) { return Promise.resolve(json(200, {})); }
    seen.push(init.headers.Accept);
    return Promise.resolve(json(200, { rows: [{ id: 'x' }] }));
  } });
  assert.deepEqual((await src.page({})).rows, [{ id: 'x' }]);
  assert.deepEqual(seen, ['application/json']);
});

test('NDJSON page: a header object, then one array of cells per line', async () => {
  assert.deepEqual(D.rdpNdjsonPage('{"table":"sales","columns":["id","rev"],"total":3,"next":"n"}\n["a",1]\n["b",2]\n'),
    { table: 'sales', columns: ['id', 'rev'], total: 3, next: 'n', values: [['a', 1], ['b', 2]] });
  const src = D.rdpSource({ base: 'http://h/rdp', table: 'sales', form: 'ndjson', fetch: (url, init) => {
    if (url.endsWith('/tables/sales')) { return Promise.resolve(json(200, SCHEMA)); }
    if (url.endsWith('/rdp')) { return Promise.resolve(json(200, {})); }
    assert.equal(init.headers.Accept, 'application/x-ndjson');
    return Promise.resolve({ status: 200, text: () => Promise.resolve('{"columns":["id"],"total":2}\n["a"]\n["b"]\n') });
  } });
  const p = await src.page({});
  assert.deepEqual(p.rows, [{ id: 'a' }, { id: 'b' }]); assert.equal(p.total, 2);
});

/** A fake host's change stream: the request body is kept; the frames are served as one SSE body. */
function streamHost(frames, state) {
  return (url, init) => {
    if (url.endsWith('/tables/sales')) { return Promise.resolve(json(200, SCHEMA)); }
    if (url.endsWith('/rdp')) { return Promise.resolve(json(200, {})); }
    if (url.includes('/window')) { state.windowBody = JSON.parse(init.body); state.windowUrl = url; return Promise.resolve({ status: 204, text: () => Promise.resolve('') }); }
    if (url.endsWith('/changes')) {
      state.body = JSON.parse(init.body);
      const enc = new TextEncoder(), chunks = frames.map((f) => enc.encode('data: ' + JSON.stringify(f) + '\n\n'));
      let i = 0;
      return Promise.resolve({ status: 200, body: { getReader: () => ({ read: () => Promise.resolve(i < chunks.length ? { value: chunks[i++], done: false } : { done: true }) }) } });
    }
    return Promise.resolve(json(404, {}));
  };
}
const collect = (src) => new Promise((ok) => { const got = []; src.subscribe((m) => { got.push(m); if (m.type === 'resync' || m.type === 'error') { ok(got); } }); });

test('follow: the filter, the conflation and the window go in the request body; patches in order', async () => {
  const state = {};
  const filter = { op: '>', args: [{ col: 'rev' }, { lit: 3 }] };
  const src = D.rdpSource({ base: 'http://h/rdp', table: 'sales', live: true, filter: filter, everyMs: 250, window: { keys: [['T1']], top: true },
    fetch: streamHost([{ t: 'subd', sub: 's9', table: 'sales' }, { t: 'msg', epoch: 'e1', seq: 6, data: { update: [{ id: 'T1' }], total: 8 } }, { t: 'msg', epoch: 'e1', seq: 7, data: { add: [{ id: 'T2' }] } }], state) });
  const got = await collect(src);
  assert.deepEqual(state.body, { table: 'sales', after: 'e1:5', filter: filter, conflate: { everyMs: 250 }, window: { keys: [['T1']], top: true } });
  assert.deepEqual(got.filter((m) => m.type === 'patch').map((m) => m.version.seq), [6, 7]);
  assert.equal(got[0].total, 8);
  assert.equal(got[got.length - 1].reason, 'the stream ended');
  await src.setWindow([['T2']], false);
  assert.ok(state.windowUrl.endsWith('/changes/s9/window'));
  assert.deepEqual(state.windowBody, { keys: [['T2']], top: false });
});

test('follow: a gap, a missed seq and another epoch resync; asOf is never followed', async () => {
  for (const [frames, reason] of [[[{ t: 'gap' }], 'gap'], [[{ t: 'msg', epoch: 'e1', seq: 8, data: {} }], 'missed changes'], [[{ t: 'msg', epoch: 'e2', seq: 6, data: {} }], 'another epoch']]) {
    const got = await collect(D.rdpSource({ base: 'http://h/rdp', table: 'sales', live: true, fetch: streamHost(frames, {}) }));
    assert.equal(got[got.length - 1].reason, reason);
  }
  const past = D.rdpSource({ base: 'http://h/rdp', table: 'sales', asOf: '2026-01-01', fetch: streamHost([], {}) });
  const got = await collect(past);
  assert.equal(got[0].error.code, 'rdp.asof.live');
});

test('asOf: a page asked through page() carries it', async () => {
  let doc = null;
  const src = D.rdpSource({ base: 'http://h/rdp', table: 'sales', asOf: '2026-01-01T00:00:00Z', fetch: (url, init) => {
    if (url.endsWith('/tables/sales')) { return Promise.resolve(json(200, SCHEMA)); }
    if (url.endsWith('/rdp')) { return Promise.resolve(json(200, {})); }
    doc = JSON.parse(init.body);
    return Promise.resolve(json(200, { rows: [], historical: true }));
  } });
  const p = await src.page({ limit: 1 });
  assert.equal(doc.asOf, '2026-01-01T00:00:00Z'); assert.equal(p.historical, true);
});

/** A fake bridge host: answers each request message by its table. */
function bridgeHost(arrow) {
  const sent = [], listeners = [];
  const reply = (m) => listeners.forEach((l) => l(m));
  return { sent, reply, ch: {
    listen: (h) => { listeners.push(h); return () => {}; },
    post: (m) => {
      sent.push(m);
      if (m.t === 'schema') { reply({ rdp: 1, t: 'res', re: m.id, body: SCHEMA }); }
      else if (m.t === 'query') { if (m.accept === 'arrow') { reply({ rdp: 1, t: 'res.arrow', re: m.id, buffer: arrow }); } else { reply({ rdp: 1, t: 'res', re: m.id, body: { rows: [{ id: 'b' }], total: 1 } }); } }
      else if (m.t === 'sub') { reply({ rdp: 1, t: 'res', re: m.id, body: { recovered: true } }); setTimeout(() => { reply({ rdp: 1, t: 'msg', sub: m.id, epoch: 'e1', seq: 6, data: { add: [{ id: 'n' }] } }); reply({ rdp: 1, t: 'gap', sub: m.id, epoch: 'e1', seq: 9 }); }, 0); }
      else if (m.t === 'win' || m.t === 'write') { reply({ rdp: 1, t: 'res', re: m.id, body: m.t === 'write' ? { change: m.body.id, state: 'applied' } : {} }); }
    } } };
}

test('bridge: schema, JSON and Arrow pages, changes with a window, window moves and a write, all as bridge messages', async () => {
  const b = bridgeHost(Buffer.from(arrowBytes()).toString('base64'));
  const src = D.rdpSource({ bridge: b.ch, table: 'sales', live: true, form: 'arrow', arrow: A, window: { keys: [], top: true } });
  assert.equal(b.sent[0].t, 'hello');
  const p = await src.page({ limit: 2 });
  assert.equal(p.rows[0].rev, '12.50');
  const got = await collect(src);
  assert.deepEqual(got.map((m) => m.type), ['patch', 'resync']);
  const sub = b.sent.find((m) => m.t === 'sub');
  assert.deepEqual(sub.window, { keys: [], top: true }); assert.deepEqual(sub.after, { epoch: 'e1', seq: 5 });
  await src.setWindow([['n']], false);
  assert.deepEqual(b.sent.find((m) => m.t === 'win').keys, [['n']]);
  const w = await src.write({ key: ['n'], basedOn: { epoch: 'e1', seq: 6 }, set: { rev: 1 } });
  assert.equal(w.state, 'applied');
  const none = D.rdpSource({ bridge: b.ch, table: 'sales' });
  assert.equal(await none.baseDocument(), null);
});
