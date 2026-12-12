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
import * as D from '../../elements/drishti-data-rdp/src/drishti_index.js';
import * as C from '../../elements/drishti-values/src/drishti_index.js';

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
  const src = D.rdpSource({ base: 'http://h/rdp', origin: 'http://h', table: 'sales', form: 'arrow', arrow: A, fetch: (url, init) => {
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
  const src = D.rdpSource({ base: 'http://h/rdp', origin: 'http://h', table: 'sales', form: 'arrow', arrow: A, fetch: (url, init) => {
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
  const src = D.rdpSource({ base: 'http://h/rdp', origin: 'http://h', table: 'sales', form: 'ndjson', fetch: (url, init) => {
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
    if (url.endsWith('/changes') || url.includes('/changes?')) {
      state.body = init.body ? JSON.parse(init.body) : null; state.method = init.method; state.url = url;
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
  const src = D.rdpSource({ base: 'http://h/rdp', origin: 'http://h', table: 'sales', live: true, filter: filter, everyMs: 250, window: { keys: [['T1']], top: true },
    fetch: streamHost([{ t: 'subd', sub: 's9', table: 'sales' }, { t: 'msg', epoch: 'e1', seq: 6, data: { update: [{ id: 'T1' }], total: 8 } }, { t: 'msg', epoch: 'e1', seq: 7, data: { add: [{ id: 'T2' }] } }], state) });
  const got = await collect(src);
  assert.equal(state.method, 'POST');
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
    const got = await collect(D.rdpSource({ base: 'http://h/rdp', origin: 'http://h', table: 'sales', live: true, fetch: streamHost(frames, {}) }));
    assert.equal(got[got.length - 1].reason, reason);
  }
  const past = D.rdpSource({ base: 'http://h/rdp', origin: 'http://h', table: 'sales', asOf: '2026-01-01', fetch: streamHost([], {}) });
  const got = await collect(past);
  assert.equal(got[0].error.code, 'rdp.asof.live');
});

test('asOf: a page asked through page() carries it', async () => {
  let doc = null;
  const src = D.rdpSource({ base: 'http://h/rdp', origin: 'http://h', table: 'sales', asOf: '2026-01-01T00:00:00Z', form: 'json', fetch: (url, init) => {
    if (url.endsWith('/tables/sales')) { return Promise.resolve(json(200, SCHEMA)); }
    if (url.endsWith('/rdp')) { return Promise.resolve(json(200, {})); }
    doc = init.body ? JSON.parse(init.body) : Object.fromEntries(new URL(url).searchParams);       // a plain read is GET rows (PROTOCOL 4): asOf is a parameter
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
      if (m.t === 'hello') { reply({ rdp: 1, t: 'welcome', v: 1, maskReasons: { desk: 'not your desk' } }); }
      else if (m.t === 'schema') { reply({ rdp: 1, t: 'res', re: m.id, body: SCHEMA }); }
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
  const doc = await src.baseDocument();
  assert.deepEqual(doc.maskReasons, { desk: 'not your desk' }, 'the welcome is the bridge\'s base document');
  assert.equal(C.maskWords({ $masked: true, reason: 'desk' }), 'not your desk', 'its reasons are registered');
  b.reply({ rdp: 1, t: 'ping', ts: 42 });
  assert.deepEqual(b.sent[b.sent.length - 1], { rdp: 1, t: 'pong', ts: 42 }, 'a ping is answered');
  const ids = () => new Set(b.sent.filter((m) => m.id && m.t !== 'unsub').map((m) => m.id)).size;
  const before = ids(), requests = b.sent.filter((m) => m.id && m.t !== 'unsub').length;
  assert.equal(before, requests);
  const other = D.rdpSource({ bridge: b.ch, table: 'sales' });
  await other.schema();
  assert.equal(ids(), before + 1, 'request ids are unique per view, also with two sources on one channel');
  const silent = D.rdpSource({ bridge: { post: () => {}, listen: () => () => {} }, table: 'sales', welcomeMs: 5 });
  assert.equal(await silent.baseDocument(), null, 'no welcome: no base document');
});

/** An Arrow IPC page with every protocol fact of Wave 1: a reason column, at, historical and notices in the schema metadata. */
function arrowBytesWithReasons() {
  const reason = new A.Dictionary(new A.Utf8(), new A.Int32());
  const fields = [new A.Field('id', new A.Utf8(), true, new Map()), new A.Field('secret', new A.Utf8(), true, new Map()),
    new A.Field('secret$masked', new A.Bool(), true, new Map([['rachana.masked', 'secret']])),
    new A.Field('secret$reason', reason, true, new Map([['rachana.reason', 'secret']]))];
  const vecs = [A.vectorFromArray(['T0', 'T1', 'T2'], new A.Utf8()), A.vectorFromArray(['a', null, null], new A.Utf8()),
    A.vectorFromArray([false, true, true], new A.Bool()), A.vectorFromArray([null, 'desk', null], reason)];
  const notices = JSON.stringify([{ id: 'scope', text: 'Only your desks.', tone: 'ok' }]);
  const schema = new A.Schema(fields, new Map([['rachana.table', 'sales'], ['rachana.epoch', 'e1'], ['rachana.seq', '5'], ['rachana.at', 'p-77'],
    ['rachana.historical', 'true'], ['rachana.notices', notices]]));
  const t = new A.Table(schema, new A.RecordBatch(schema, A.makeData({ type: new A.Struct(fields), length: 3, children: vecs.map((v) => v.data[0]) })));
  return A.tableToIPC(t, 'stream');
}

test('Arrow page keeps every protocol fact: <name>$reason, rachana.at, rachana.historical, rachana.notices (PROTOCOL 3.2, 5.2)', () => {
  const p = D.rdpArrowPage(A, arrowBytesWithReasons());
  assert.deepEqual(p.columns, ['id', 'secret'], 'the mask and reason columns are no data columns');
  assert.equal(p.values[0][1], 'a');
  assert.deepEqual(p.values[1][1], { $masked: true, reason: 'desk' });
  assert.deepEqual(p.values[2][1], { $masked: true }, 'a mask without a reason is the plain mask');
  assert.deepEqual(p.version, { epoch: 'e1', seq: 5, at: 'p-77' });
  assert.equal(p.historical, true);
  assert.deepEqual(p.notices, [{ id: 'scope', text: 'Only your desks.', tone: 'ok' }]);
  const plain = D.rdpArrowPage(A, arrowBytes());
  assert.equal(plain.historical, undefined); assert.equal(plain.notices, undefined); assert.equal(plain.version.at, undefined);
});

test('follow: the plain stream is GET {base}/changes?table=&after= (PROTOCOL 8.2); CR LF events are read', async () => {
  const state = {};
  const src = D.rdpSource({ base: 'http://h/rdp', origin: 'http://h', table: 'sales', live: true, fetch: streamHost([{ t: 'msg', epoch: 'e1', seq: 6, data: { add: [{ id: 'A' }] } }], state) });
  const got = await collect(src);
  assert.equal(state.method, 'GET');
  assert.equal(state.url, 'http://h/rdp/changes?table=sales&after=e1%3A5');
  assert.equal(state.body, null);
  assert.deepEqual(got.map((m) => m.type), ['patch', 'resync']);
  const frames = [];
  const sse = D.sseFrames((f) => frames.push(f));
  sse.push(': hb\r\n\r\nevent: msg\r\ndata: {"t":"msg","seq":1}\r');
  sse.push('\n\r\nevent: msg\rdata:{"t":"msg","seq":2}\r\r');
  assert.deepEqual(frames.map((f) => f.seq), [1, 2]);
});

test('capabilities: asOf, follow options and writes a table does not declare are refused before the host is asked (PROTOCOL 2, 6.4)', async () => {
  const asked = [];
  const mk = (can, extra) => D.rdpSource(Object.assign({ base: 'http://h/rdp', origin: 'http://h', table: 'sales', fetch: (url, init) => {
    if (url.endsWith('/tables/sales')) { return Promise.resolve(json(200, Object.assign({}, SCHEMA, { can: can }))); }
    if (url.endsWith('/rdp')) { return Promise.resolve(json(200, {})); }
    asked.push(url);
    return Promise.resolve(json(200, { rows: [], version: { epoch: 'e1', seq: 5 } }));
  } }, extra));
  await assert.rejects(mk(['sort']).page({}).then(() => mk(['sort'], { asOf: '2026-01-01' }).page({})), (e) => e.code === 'rdp.query.unsupported' && e.error.operation === 'asof');
  const n = asked.length;
  const snap = mk(['snapshot'], { asOf: { epoch: 'e1', seq: 5 }, live: true });
  await assert.rejects(mk(['asof'], { asOf: { epoch: 'e1', seq: 5 } }).page({}), (e) => e.error.operation === 'snapshot');
  const p = await snap.page({});
  assert.equal(p.historical, false, 'a version read again is no historical answer');
  assert.equal(asked.length, n + 1);
  for (const [can, opt, op] of [[['changes'], { filter: { op: 'is-null', args: [{ col: 'id' }] } }, 'changes.filter'], [['changes'], { window: { keys: [] } }, 'changes.window'], [[], {}, 'changes']]) {
    const got = await collect(mk(can, Object.assign({ live: true }, opt)));
    assert.equal(got[0].error.error.operation, op);
  }
  await assert.rejects(mk(['changes']).write({ key: ['T1'], basedOn: 1, set: { rev: 1 } }), (e) => e.code === 'rdp.write.unsupported');
  assert.equal(asked.length, n + 1, 'nothing more was asked');
});

test('allow-list: only the base on the page\'s origin or an allowed one is called (PROTOCOL 9)', () => {
  assert.throws(() => D.rdpSource({ base: 'http://evil.example/rdp', origin: 'http://h', table: 'sales', fetch: () => assert.fail('asked') }), (e) => e.code === 'rdp.forbidden');
  assert.throws(() => D.rdpSource({ base: '/rdp', table: 'sales' }), (e) => e.code === 'rdp.forbidden', 'outside a page a relative base has no origin');
  assert.doesNotThrow(() => D.rdpSource({ base: 'https://data.example/rdp', origin: 'http://h', allow: ['https://data.example'], table: 'sales', fetch: () => null }));
  assert.doesNotThrow(() => D.rdpSource({ base: '/rdp', origin: 'http://h', table: 'sales', fetch: () => null }));
});

test('patches keep reset, top and a gap\'s expired (PROTOCOL 8.1, 16)', async () => {
  const frames = [{ t: 'msg', epoch: 'e1', seq: 6, data: { reset: [{ id: 'R' }], top: [['R']], total: 1 } }, { t: 'gap', recoverable: false, expired: true }];
  const got = await collect(D.rdpSource({ base: 'http://h/rdp', origin: 'http://h', table: 'sales', live: true, fetch: streamHost(frames, {}) }));
  assert.deepEqual(got[0].reset, [{ id: 'R' }]);
  assert.deepEqual(got[0].top, [['R']]);
  assert.deepEqual(got[1], { type: 'resync', reason: 'gap', expired: true });
});

// ---- G7: the events hub as the change stream (duck-typed: no import of drishti-events) -----------------------------------------------------
/** A fake hub: subscribe(topic, fn, options) and on(topic, fn), both returning their stop. */
function fakeHub() {
  const hub = { subs: [], listeners: {}, stopped: 0 };
  hub.subscribe = (topic, fn, options) => { const s = { topic, fn, options, off: () => { hub.stopped++; } }; hub.subs.push(s); return s; };
  hub.on = (topic, fn) => { (hub.listeners[topic] = hub.listeners[topic] || []).push(fn); return () => { hub.stopped++; }; };
  hub.emit = (topic, data) => (hub.listeners[topic] || []).forEach((fn) => fn({ topic, data }));
  return hub;
}
const hubSource = (hub, extra) => D.rdpSource(Object.assign({ base: 'http://h/rdp', origin: 'http://h', table: 'sales.region', live: true, events: hub, fetch: (url) => (url.endsWith('/tables/sales.region')
  ? Promise.resolve(json(200, { name: 'sales.region', key: ['id'], can, version: { epoch: 'e1', seq: 5 }, columns: [{ name: 'id', type: 'string' }] })) : Promise.resolve(json(200, {}))) }, extra));

test('events hub: patches in order on rdp.<table> (each dot part one segment), a gap resyncs, the hub wins over a subscribe hook', async () => {
  const hub = fakeHub(), got = [];
  let hooked = 0;
  const s = hubSource(hub, { subscribe: () => { hooked++; return () => {}; } });
  const stop = s.subscribe((m) => got.push(m));
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(hooked, 0); assert.equal(hub.subs.length, 1); assert.equal(hub.subs[0].topic, 'rdp.sales.region');
  assert.deepEqual([hub.subs[0].options.from, hub.subs[0].options.onGap], ['resume', 'resync']);
  const send = (seq, data, extra) => hub.subs[0].fn(Object.assign({ topic: 'rdp.sales.region', seq, data }, extra));
  send(6, { add: [{ id: 'a' }] }); send(7, { update: [{ id: 'a' }] }); send(7, { add: [{ id: 'dup' }] });
  assert.deepEqual(got.map((m) => [m.type, m.version.seq]), [['patch', 6], ['patch', 7]]);
  send(9, { add: [] });                                                             // 8 never came: missed changes
  assert.deepEqual(got.pop(), { type: 'resync', reason: 'missed changes' });
  stop();
  assert.ok(hub.stopped >= 1);
  const again = [], s2 = hubSource(hub), stop2 = s2.subscribe((m) => again.push(m));
  await new Promise((r) => setTimeout(r, 5));
  hub.emit('$events.resync', { streams: ['rdp.sales.region'], reason: 'recovered false' });
  assert.deepEqual(again.pop(), { type: 'resync', reason: 'gap' });
  stop2();
});

test('events hub: fidelity coalesced passes through as a notice, and full takes it away; the filter and everyMs go in the subscription', async () => {
  const hub = fakeHub(), got = [], seen = [];
  const s = hubSource(hub, { filter: { op: '==', args: [{ col: 'id' }, { lit: 'a' }] }, everyMs: 250, onNotices: (n) => seen.push(n) });
  s.subscribe((m) => got.push(m));
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(hub.subs[0].options.meta, { filter: { op: '==', args: [{ col: 'id' }, { lit: 'a' }] } }); assert.deepEqual(hub.subs[0].options.conflate, { everyMs: 250 });
  hub.emit('$events.fidelity', { pattern: 'rdp.sales.region', mode: 'coalesced', was: 'full', since: 1 });
  assert.equal(got[0].type, 'notice'); assert.equal(got[0].fidelity, 'coalesced'); assert.equal(got[0].notices[0].tone, 'warn'); assert.match(got[0].notices[0].text, /Reduced detail/);
  assert.equal(s.notices().length, 1);
  hub.emit('$events.fidelity', { pattern: 'rdp.other', mode: 'coalesced' });                // another table's: not ours
  hub.emit('$events.fidelity', { pattern: 'rdp.sales.region', mode: 'full' });
  assert.equal(got.length, 2); assert.equal(got[1].fidelity, 'full'); assert.equal(s.notices().length, 0); assert.equal(seen.length, 2);
});
