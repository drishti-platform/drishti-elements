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
/* Linked and live: the live-delta adapter. Row deltas are applied to the held rows, every aggregate is asked of the server again (never summed), Paused
   stops applying and asking and counts what waits, the server's staleSince drives the stale mark. Synthetic data only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../../elements/drishti-linked/src/drishti_index.js';
import { pillsOf } from '../../elements/drishti-linked/src/drishti_mark-pills.js';
import * as V from '../../elements/drishti-linked-live/src/drishti_live-entry.js';
import { makeDoc } from '../support/fake_dom.mjs';

const timers = () => { const t = { q: [], set: (fn) => { t.q.push(fn); return t.q.length; }, cancel: (h) => { t.q[h - 1] = null; }, fire: () => { const q = t.q; t.q = []; q.forEach((f) => f && f()); } }; return t; };
const row = (id, v, amt) => ({ id: id, version: v, doc: { id: id, amt: amt } });
const rig = (extra) => {
  const frame = new L.PageFrame().declare('t', { key: ['id'] }), clock = new L.PageClock(), tm = timers(), pt = timers(), at = timers();
  frame.ingest('t', { query: null, asOf: 'live' }, { rows: [{ id: 'a', amt: 1 }, { id: 'b', amt: 2 }], names: ['id', 'amt'], version: { epoch: 1, seq: 10 } });
  const co = new L.LinkCoordinator({ frame: frame, clock: clock, schedule: tm.set, cancel: tm.cancel, debounce: 0 });
  const asked = []; co.register({ id: 'total', kind: 'metric' }, { entry: 't', ask: (r) => { asked.push(r); return Promise.resolve({ count: 99, version: frame.snapshot().t, marks: {} }); } });
  const handlers = {}; const channel = { subscribe: (h) => { Object.assign(handlers, h); return () => { handlers.off = true; }; } };
  const a = new V.LiveDeltaAdapter(Object.assign({ frame: frame, coordinator: co, clock: clock, entry: 't', channel: channel, schedule: at.set, cancel: at.cancel, paint: (fn) => pt.set(fn), now: () => 5000 }, extra));
  a.load({ rows: [row('a', 1, 1), row('b', 1, 2)], names: ['id', 'amt'], version: { epoch: 1, seq: 10 } });
  const amts = () => { const s = frame.slotOf('t'); return Array.from({ length: s.table.length }, (_, i) => s.table.value('amt', i)); };
  return { frame, clock, co, a, tm, pt, at, asked, handlers, amts };
};

test('row deltas are applied to the held rows: upsert (newer version), insert, delete, one frame write per paint', () => {
  const r = rig(); const w0 = r.a.stats.writes;
  r.handlers.rows({ upserts: [row('a', 2, 10), row('c', 1, 3)], removes: ['b'], seq: 11, epoch: 1 });
  r.handlers.rows({ upserts: [row('a', 1, -5)], seq: 12, epoch: 1 });          // an older version of a row: ignored
  assert.deepEqual(r.amts(), [1, 2], 'nothing is written until the paint');
  r.pt.fire();
  assert.deepEqual(r.amts(), [10, 3]);
  assert.equal(r.a.stats.writes - w0, 1, 'two events, one write');
  assert.deepEqual(r.frame.snapshot().t, { epoch: 1, seq: 12 });
});

test('aggregates are asked of the server again, never summed, and throttled', async () => {
  const r = rig();
  r.handlers.rows({ upserts: [row('a', 2, 10)], seq: 11, epoch: 1 });
  r.handlers.rows({ upserts: [row('c', 1, 3)], seq: 12, epoch: 1 });
  assert.equal(r.at.q.length, 1, 'one throttled ask for two changes');
  r.at.fire(); r.tm.fire(); await r.co.flush();
  assert.equal(r.asked.length, 1, 'the metric panel asked the server');
  assert.equal(r.asked[0].entry, 't');
  assert.equal(r.co._counts.get('total'), 99, 'the figure is the server\'s count, not the rows held');
  assert.equal(r.a.stats.asks, 1);
});

test('Paused stops applying and asking, counts the waiting updates, and resume applies them as one batch with one re-ask', async () => {
  const r = rig(); const el = r.a.mount(makeDoc().body || makeDoc().createElement('div'));
  r.clock.pause(true);
  r.handlers.rows({ upserts: [row('a', 2, 10)], seq: 11, epoch: 1 });
  r.handlers.rows({ upserts: [row('c', 1, 3)], removes: ['b'], seq: 12, epoch: 1 });
  assert.equal(r.a.waiting, 3); assert.equal(r.a.waitingText(), '3 updates waiting'); assert.equal(el.textContent, '3 updates waiting'); assert.equal(el.hidden, false);
  assert.equal(r.pt.q.length + r.at.q.length, 0, 'nothing is scheduled while paused');
  assert.deepEqual(r.amts(), [1, 2]);
  r.clock.pause(false);
  assert.equal(r.a.waiting, 0); assert.equal(el.hidden, true);
  r.pt.fire(); r.tm.fire(); await r.co.flush();
  assert.deepEqual(r.amts(), [10, 3]);
  assert.equal(r.asked.length, 1, 'one re-ask for the whole catch-up');
});

test('a gap in seq, or a new epoch, is a resync from the snapshot, never a guess', async () => {
  const snaps = []; const r = rig({ resnap: () => { snaps.push(1); return Promise.resolve({ rows: [row('z', 1, 7)], names: ['id', 'amt'], version: { epoch: 1, seq: 20 } }); } });
  r.handlers.rows({ upserts: [row('a', 2, 10)], seq: 15, epoch: 1 });          // 11..14 missed
  await new Promise((s) => setImmediate(s));
  assert.equal(snaps.length, 1); assert.deepEqual(r.amts(), [7]); assert.deepEqual(r.frame.snapshot().t, { epoch: 1, seq: 20 });
  r.handlers.rows({ upserts: [row('q', 1, 1)], seq: 21, epoch: 2 });
  await new Promise((s) => setImmediate(s));
  assert.equal(snaps.length, 2, 'another epoch');
});

test('an overflowed pause reads the snapshot again on resume', async () => {
  const snaps = []; const r = rig({ maxQueue: 2, resnap: () => { snaps.push(1); return Promise.resolve({ rows: [row('z', 1, 7)], version: { epoch: 1, seq: 50 } }); } });
  r.clock.pause(true);
  for (let i = 0; i < 4; i++) { r.handlers.rows({ upserts: [row('c' + i, 1, i)], seq: 11 + i, epoch: 1 }); }
  r.clock.pause(false);
  await new Promise((s) => setImmediate(s));
  assert.equal(snaps.length, 1); assert.deepEqual(r.amts(), [7]);
});

test('staleSince from the server drives the stale mark; a fresh snapshot clears it', async () => {
  const r = rig({ resnap: () => Promise.resolve({ rows: [row('a', 3, 1)], version: { epoch: 1, seq: 30 } }) });
  r.handlers.stale({ staleSince: 4000 });
  let m = r.frame.slotOf('t').marks; assert.equal(m.stale, true); assert.equal(m.staleSince, 4000);
  assert.ok(pillsOf(m, { now: 5000 }).some((p) => p.key === 'stale'));
  await r.a.resync('test');
  m = r.frame.slotOf('t').marks; assert.equal(m.stale, false); assert.equal(m.staleSince, null);
  r.handlers.rows({ upserts: [], seq: 31, epoch: 1, staleSince: 4500 });
  assert.equal(r.frame.slotOf('t').marks.staleSince, 4500);
});

test('a page in the past closes the stream and applies nothing; dispose stops the adapter', () => {
  const r = rig();
  r.clock.set({ date: '2026-11-02' });
  assert.equal(r.handlers.off, true);
  r.handlers.rows({ upserts: [row('a', 2, 10)], seq: 11, epoch: 1 });
  assert.equal(r.pt.q.length, 0); assert.deepEqual(r.amts(), [1, 2]);
  r.a.dispose(); assert.equal(r.a.rows.size, 0);
});

test('a windowed entry takes no row writes: the figures and the windowed reads are asked again', () => {
  const r = rig(); r.frame.slotOf('t').mode = 'windowed';
  const w0 = r.frame.slotOf('t');
  r.handlers.rows({ upserts: [row('a', 2, 10)], seq: 11, epoch: 1 }); r.pt.fire();
  assert.equal(r.frame.slotOf('t'), w0, 'the slot is left alone'); assert.equal(r.at.q.length, 1);
});

// A slow server never starves the page: a tick while a question is in flight does not cancel it; its answer is drawn, then one more question follows.
for (const slow of ['slower than the interval', 'much slower than the interval']) {
  test('a live tick never cancels a question in flight (' + slow + ')', async () => {
    const r = rig(); const drawn = [], pending = [];
    let asks = 0, aborted = 0;
    r.co.register({ id: 'slow', kind: 'metric' }, { entry: 't', ask: () => { const n = ++asks; return new Promise((ok) => { pending.push(() => ok({ count: n, version: r.frame.snapshot().t, marks: {} })); }); }, onAnswer: (a) => drawn.push(a.count) });
    const before = r.co.stats.aborted;
    r.handlers.rows({ upserts: [row('a', 2, 10)], seq: 11, epoch: 1 }); r.at.fire(); r.tm.fire();       // ask 1 goes out (the "total" metric answers at once)
    await Promise.resolve(); await Promise.resolve();
    assert.equal(asks, 1);
    r.handlers.rows({ upserts: [row('c', 1, 3)], seq: 12, epoch: 1 }); r.at.fire();            // the 1 s timer fires while the answer is still on its way
    r.tm.fire();
    assert.equal(asks, 1, 'no second question while one is in flight');
    assert.equal(r.co.stats.aborted, before, 'nothing was aborted');
    pending.shift()();                                                                         // the slow answer arrives (later than the tick)
    for (let i = 0; i < 10; i++) { await Promise.resolve(); }
    assert.deepEqual(drawn, [1], 'the answer is drawn');
    r.tm.fire();
    for (let i = 0; i < 10; i++) { await Promise.resolve(); }
    assert.equal(asks, 2, 'then one more question with the newest state');
    pending.shift()(); for (let i = 0; i < 10; i++) { await Promise.resolve(); }
    assert.deepEqual(drawn, [1, 2]);
    assert.equal(aborted, 0);
  });
}
