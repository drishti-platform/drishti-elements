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
/* drishti-events under Node, step 3 (the connection): the state machine on the test clock, the WebSocket, EventSource and fetch
/* drishti-events under Node, live state: the server's clock (hlc) and latencyFrom, the resume token, the resync position, "Gap healed at"
   and "Caught up at" on the badge, and the reduced-detail (fidelity) state. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E_0 from '../../elements/drishti-events-core/src/drishti_index.js';
import * as E_1 from '../../elements/drishti-events-link/src/drishti_index.js';
const E = { ...E_0, ...E_1 };
import { EventBus } from '../../elements/drishti-kernel/src/drishti_index.js';

const flush = async () => { for (let i = 0; i < 3; i++) { await new Promise((r) => setImmediate(r)); } };
class FakeWS extends EventTarget {
  constructor(url) { super(); this.url = url; this.sent = []; this.bufferedAmount = 0; FakeWS.all.push(this); }
  send(t) { this.sent.push(JSON.parse(t)); }
  close() {}
  open() { this.dispatchEvent(new Event('open')); }
  recv(x) { this.dispatchEvent(Object.assign(new Event('message'), { data: JSON.stringify(x) })); }
  drop() { this.dispatchEvent(Object.assign(new Event('close'), { code: 1006 })); }
  frames(t) { return this.sent.flat().filter((f) => !t || f.t === t); }
  static last() { return FakeWS.all[FakeWS.all.length - 1]; }
}
FakeWS.all = [];
const T0 = 1794000000000;
const WELCOME = { t: 'welcome', v: 1, session: 's-1', time: T0, heartbeatMs: 15000, can: ['replay', 'retained', 'hlc', 'fidelity'], limits: {}, resumed: false };
const msg = (seq, extra) => Object.assign({ t: 'msg', id: 'm' + seq, topic: 'prices.fx.USDCAD', stream: 'prices.fx', seq: seq, time: 1, source: 's', data: { seq: seq } }, extra);

async function open(streams) {
  FakeWS.all = [];
  const clock = E.testClock({ seed: 3 });
  const ev = E.connect('wss://example.org/events', { bus: new EventBus(), clock: clock, env: { WebSocket: FakeWS, window: {} } });
  const got = [], notices = [], own = [];
  const sub = ev.subscribe('prices.fx.*', (m) => (m.kind === 'resync' ? notices.push(m) : got.push(m)));
  ['$events.healed', '$events.resync', '$events.fidelity'].forEach((t) => ev.on(t, (m) => own.push([t, m.data])));
  await flush();
  const ws = FakeWS.last();
  ws.open(); ws.recv(WELCOME);
  ws.recv({ t: 'subd', id: 1, streams: streams || { 'prices.fx': { epoch: 'a1', seq: 10 } }, recovered: true });
  return { ev, clock, got, notices, own, ws, sub };
}

test('hlc: a message carries it, a bad one is ignored, and it reads and orders by wall clock then counter', async () => {
  const { got, ws } = await open();
  ws.recv([msg(11, { hlc: T0 + '-0003' }), msg(12, { hlc: { no: 1 } }), msg(13, { hlc: 'x'.repeat(65) })]);
  assert.equal(got[0].hlc, T0 + '-0003');
  assert.equal(got[1].hlc, undefined);
  assert.equal(got[2].hlc, undefined);
  assert.equal(E.hlcWall(T0 + '-0003'), T0);
  assert.equal(E.hlcWall(T0 + ':4:node-a'), T0);
  assert.equal(E.hlcWall(T0), T0);
  assert.equal(E.hlcWall('2026-11-28T10:15:00.123Z'), Date.parse('2026-11-28T10:15:00.123Z'));
  assert.equal(E.hlcWall('soon'), null);
  assert.equal(E.hlcCounter(T0 + '-0003'), 3);
  assert.ok(E.compareHlc(T0 + '-0002', T0 + '-0010') < 0);
  assert.ok(E.compareHlc(T0 + 1, T0 + '-0099') > 0);
  assert.equal(E.compareHlc(T0, T0), 0);
});

test('latencyFrom: from the hlc when there is one, else the time; never negative; the offset corrects the page clock', () => {
  const m = { receivedAt: T0 + 40, time: T0 - 1000, hlc: T0 + '-0001' };
  assert.equal(E.latencyFrom(m), 40);
  assert.equal(E.latencyFrom({ receivedAt: T0 + 40, time: T0 + 10 }), 30);
  assert.equal(E.latencyFrom({ receivedAt: T0, hlc: (T0 + 500) + '-0' }), 0);
  assert.equal(E.latencyFrom(m, 10), 50);
  assert.equal(E.latencyFrom({ hlc: T0 }), null);
  assert.equal(E.latencyFrom(null), null);
});

test('a resume token from subd goes back in `after` while nothing newer was heard, and is left out after', async () => {
  const { ws, clock } = await open({ 'prices.fx': { epoch: 'a1', seq: 10, token: 'tok-10' } });
  ws.drop(); clock.runAll(3); await flush();
  const ws2 = FakeWS.last();
  ws2.open(); ws2.recv(WELCOME);
  assert.deepEqual(ws2.frames('sub')[0].after, { 'prices.fx': { epoch: 'a1', seq: 10, token: 'tok-10' } });
  ws2.recv({ t: 'subd', id: 1, streams: { 'prices.fx': { epoch: 'a1', seq: 10, token: 'tok-10' } }, recovered: true });
  ws2.recv(msg(11));
  ws2.drop(); clock.runAll(3); await flush();
  const ws3 = FakeWS.last();
  ws3.open(); ws3.recv(WELCOME);
  assert.deepEqual(ws3.frames('sub')[0].after, { 'prices.fx': { epoch: 'a1', seq: 11 } });
});

test('resync carries the server position (at) from subd, on the notice and on $events.resync', async () => {
  const { ws, clock, notices, own } = await open();
  ws.drop(); clock.runAll(3); await flush();
  const ws2 = FakeWS.last();
  ws2.open(); ws2.recv(WELCOME);
  ws2.recv({ t: 'subd', id: 1, streams: { 'prices.fx': { epoch: 'a1', seq: 40, at: T0 + '-0007' } }, recovered: false });
  assert.equal(notices[0].data.reason, 'unrecovered');
  assert.equal(notices[0].data.at, T0 + '-0007');
  assert.deepEqual(own.find((o) => o[0] === '$events.resync')[1], { streams: ['prices.fx'], reason: 'unrecovered', at: T0 + '-0007' });
});

test('a gap the replay fills is reported on $events.healed with the position of the last message', async () => {
  const { ws, own, got } = await open();
  ws.recv([msg(11), msg(14, { hlc: T0 + '-0014' }), msg(15, { hlc: T0 + '-0015' })]);
  assert.equal(own.filter((o) => o[0] === '$events.healed').length, 0);
  ws.recv([msg(12, { replayed: true }), msg(13, { replayed: true, hlc: T0 + '-0013' })]);
  assert.deepEqual(own.filter((o) => o[0] === '$events.healed').map((o) => o[1]), [{ stream: 'prices.fx', from: 12, to: 15, at: T0 + '-0015' }]);
  assert.equal(got.length, 5);
});

test('a recoverable gap frame, then the replay, heals; a lost range does not', async () => {
  const { ws, own, clock } = await open();
  ws.recv([msg(11)]);
  ws.recv({ t: 'gap', stream: 'prices.fx', from: 12, to: 13, recoverable: true });
  assert.equal(ws.frames('replay').length, 1);
  ws.recv([msg(12, { replayed: true }), msg(13, { replayed: true, time: T0 })]);
  ws.recv([msg(14)]);
  assert.equal(own.filter((o) => o[0] === '$events.healed').length, 1);
  ws.recv([msg(17)]);
  clock.tick(5000);
  assert.equal(own.filter((o) => o[0] === '$events.healed').length, 1);
});

test('fidelity: a reduced mode moves the subscription to coalesced, full moves it back; resync and resubscribe keep it honest', async () => {
  const { ws, sub, own, clock } = await open();
  assert.equal(sub.state, 'active');
  ws.recv({ t: 'fidelity', id: 1, mode: 'coalesced', since: T0 + 5 });
  assert.equal(sub.state, 'coalesced');
  assert.deepEqual(sub.fidelity, { mode: 'coalesced', since: T0 + 5 });
  assert.deepEqual(own.find((o) => o[0] === '$events.fidelity')[1], { pattern: 'prices.fx.*', mode: 'coalesced', was: 'full', since: T0 + 5 });
  ws.recv([msg(11), msg(14)]);                                 // a resync while reduced returns to coalesced, not active
  clock.tick(2000);
  assert.equal(sub.state, 'coalesced');
  ws.recv({ t: 'fidelity', id: 1, mode: 'full' });
  assert.equal(sub.state, 'active');
  assert.equal(sub.fidelity, null);
  ws.recv({ t: 'fidelity', id: 1, mode: 'coalesced', since: T0 });
  ws.recv({ t: 'subd', id: 1, streams: { 'prices.fx': { epoch: 'a1', seq: 14 } }, recovered: true });
  assert.equal(sub.state, 'active');                           // a new answer starts at full detail
  assert.equal(E.checkFrame({ t: 'fidelity', id: 1 }), 'a fidelity frame names no mode');
  assert.equal(E.checkFrame({ t: 'fidelity', id: 1, mode: 'coalesced' }), true);
  ws.recv({ t: 'fidelity', id: 99, mode: 'coalesced' });       // an unknown subscription is ignored
  assert.equal(sub.state, 'active');
});

test('the badge words: Gap healed at, Caught up at, Reduced detail, and the notice', () => {
  assert.equal(E.timeWords(T0 + '-0001'), '21:20:00 UTC');
  assert.equal(E.timeWords('soon'), null);
  assert.equal(E.healedWords(T0), 'Gap healed at 21:20:00 UTC');
  assert.equal(E.healedWords(null), 'Gap healed');
  assert.equal(E.caughtUpWords(T0 + '-3'), 'Caught up at 21:20:00 UTC');
  assert.equal(E.fidelityNotice({ count: 0, since: null }), null);
  assert.deepEqual(E.fidelityNotice({ count: 2, since: T0 }), { id: 'events.fidelity', text: 'Reduced detail: the latest value per item, not every change (since 21:20:00 UTC)', tone: 'warn' });
  const V = (f) => E.badgeView({ state: 'open' }, Object.assign({ missed: 0, waiting: 0, now: 1, server: true }, f));
  assert.equal(V({ note: { text: 'Gap healed at 21:20:00 UTC' } }).text, 'Gap healed at 21:20:00 UTC');
  const r = V({ reduced: { count: 1, since: T0 }, note: { text: 'x' } });
  assert.equal(r.text, 'Reduced detail');
  assert.equal(r.detail, 'Since 21:20:00 UTC');
  assert.equal(r.tone, 'warn');
  assert.equal(V({ missed: 3, reduced: { count: 1, since: null } }).text, 'Missed 3 updates');
  assert.equal(V({}).text, 'Live');
});
