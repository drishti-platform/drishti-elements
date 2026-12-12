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
/* The AG-UI codec, the turn reducer and the state patch under Node (ELM-026), over recorded frames (tests/events/agui/*.sse, golden turns beside them):
   the same frames replay to the identical turn however the transport split them; a turn is provisional until commit(stepRef) and committed after;
   a reconnect shows the last committed step first and the live events continue from it (an event for a committed message is ignored); a state patch reaches
   only the turn's one state object (a path through a prototype is refused, a failed patch changes nothing); the codec round-trips; messages go on a topic with
   no seq (no replay); the threads streaming API is fed. The drawn turn is tested in test_elements_agui_browser.py. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as A from '../../elements/drishti-events-agui/src/drishti_index.js';
import { createEvents, testClock, SERVER_FRAMES } from '../../elements/drishti-events-core/src/drishti_index.js';
import { EventBus } from '../../elements/drishti-kernel/src/drishti_index.js';

const sse = (n) => readFileSync(new URL('../events/agui/' + n + '.sse', import.meta.url), 'utf8');
const gold = (n) => JSON.parse(readFileSync(new URL('../events/agui/' + n + '.json', import.meta.url), 'utf8'));
const replay = (text, r, chunk) => {
  const d = new A.AguiDecoder(), reducer = r || new A.TurnReducer();
  if (chunk) { for (let i = 0; i < text.length; i += chunk) { d.push(text.slice(i, i + chunk)).forEach((e) => reducer.apply(e)); } } else { d.push(text).forEach((e) => reducer.apply(e)); }
  d.flush().forEach((e) => reducer.apply(e));
  return { reducer, d };
};

test('the recorded frames replay to the golden turn, provisional until the step commits, committed after', () => {
  const { reducer, d } = replay(sse('turn-basic'));
  assert.deepEqual(reducer.turn, gold('turn-basic.provisional'));
  assert.ok(reducer.turn.messages.every((m) => m.state === 'provisional' && m.complete) && reducer.turn.toolCalls.every((c) => c.state === 'provisional'));
  assert.deepEqual(d.stats, { events: 21, unknown: 1, errors: 0 });                   // THINKING_START is counted, not applied
  const done = reducer.commit('step-7');
  assert.deepEqual(done, { messages: ['m1', 'm2'], toolCalls: ['c1'] });
  assert.deepEqual(reducer.turn, gold('turn-basic.committed'));
});

test('however the transport split the bytes (every chunk size, CRLF), the turn is identical', () => {
  const want = replay(sse('turn-basic')).reducer.turn;
  [1, 2, 3, 7, 50, 97].forEach((n) => assert.deepEqual(replay(sse('turn-basic'), null, n).reducer.turn, want, 'chunk ' + n));
  assert.deepEqual(replay(sse('turn-basic').replace(/\n/g, '\r\n'), null, 5).reducer.turn, want);
  assert.deepEqual(replay(sse('turn-basic').replace(/\n/g, '\r'), null, 9).reducer.turn, want);
});

test('an unfinished message stays provisional through a commit, and a draft is dropped by discard', () => {
  const r = new A.TurnReducer();
  [{ type: 'RUN_STARTED', threadId: 't', runId: 'r' }, { type: 'TEXT_MESSAGE_START', messageId: 'a' }, { type: 'TEXT_MESSAGE_CONTENT', messageId: 'a', delta: 'one' }, { type: 'TEXT_MESSAGE_END', messageId: 'a' },
    { type: 'TEXT_MESSAGE_START', messageId: 'b' }, { type: 'TEXT_MESSAGE_CONTENT', messageId: 'b', delta: 'two' }].forEach((e) => r.apply(e));
  assert.deepEqual(r.commit('s1').messages, ['a']);
  assert.equal(r.message('b').state, 'provisional');
  assert.deepEqual(r.discard(), ['b']);
  assert.deepEqual(r.turn.messages.map((m) => m.id), ['a']);
});

test('a reconnect shows the last committed step first, then the live deltas continue; a committed message ignores late events', () => {
  const r = new A.TurnReducer(), seen = [];
  r.on((c) => seen.push(c.kind));
  r.resume({ threadId: 't1', runId: 'r1', stepRef: 'step-3', state: { n: 1 }, messages: [{ id: 'm1', role: 'assistant', text: 'Let me check.' }, { id: 'm2', role: 'assistant', text: 'FX ' }], toolCalls: [{ id: 'c1', name: 'get_pnl', messageId: 'm1', args: '{}', result: '42' }] });
  assert.equal(r.turn.status, 'resuming');
  assert.deepEqual(r.turn.messages.map((m) => [m.id, m.state, m.stepRef]), [['m1', 'committed', 'step-3'], ['m2', 'committed', 'step-3']]);
  const before = r.turn.messages[0].text;
  replay(sse('turn-reconnect'), r);
  assert.equal(r.turn.messages[0].text, before);                                       // the late content of m1 changed nothing
  assert.equal(r.turn.stats.ignored, 3);                                    // m1 content, m2 content, m2 end
  assert.equal(r.turn.status, 'finished');
  assert.equal(r.message('m2').text, 'FX ');                                           // m2 was committed up to its words in the journal; the live words for it are ignored too
  const r2 = new A.TurnReducer();
  r2.resume({ stepRef: 'step-3', messages: [{ id: 'm1', text: 'Let me check.' }] });
  replay(sse('turn-reconnect'), r2);
  assert.equal(r2.message('m2').text, 'is at 42.'); assert.equal(r2.message('m2').partial, true);      // started before the view: marked partial
  assert.equal(r2.message('m2').state, 'provisional');
  r2.commit('step-4', { text: { m2: 'FX is at 42.' } });
  assert.deepEqual([r2.message('m2').text, r2.message('m2').state, r2.message('m2').partial, r2.message('m2').stepRef], ['FX is at 42.', 'committed', false, 'step-4']);
  assert.ok(seen.includes('resume'));
});

test('a state patch reaches only the turn\'s state object: prototype paths are refused, a failed patch changes nothing', () => {
  const { reducer } = replay(sse('turn-hostile'));
  const t = reducer.turn;
  assert.deepEqual(t.state, { a: { b: 1 } });
  assert.equal(t.problems.length, 4);
  assert.match(t.problems[0], /may not name __proto__/); assert.match(t.problems[1], /may not name constructor/); assert.match(t.problems[2], /operation 1/); assert.match(t.problems[3], /test failed/);
  assert.equal({}.polluted, undefined); assert.equal({}.p, undefined); assert.equal(Object.prototype.p, undefined);
  assert.deepEqual([t.status, t.error], ['error', { message: 'the model gave up', code: 'model' }]);
  assert.throws(() => A.applyPatch({}, [{ op: 'add', path: '/x', value: () => 1 }]), A.PatchError);
  assert.throws(() => A.applyPatch({}, [{ op: 'add', path: '/x', value: JSON.parse('{"__proto__": 1}') }]), /refused/);
  const s = { a: [1, 2, 3], b: { c: 1 } };
  assert.deepEqual(A.applyPatch(s, [{ op: 'move', from: '/a/0', path: '/a/2' }, { op: 'copy', from: '/b/c', path: '/d' }, { op: 'remove', path: '/b' }, { op: 'add', path: '/a/-', value: 9 }]), { a: [2, 3, 1, 9], d: 1 });
  assert.deepEqual(s, { a: [1, 2, 3], b: { c: 1 } });                                    // the given state is untouched
  assert.throws(() => A.applyPatch(s, [{ op: 'move', from: '/b', path: '/b/c/x' }]), /into itself/);
  assert.throws(() => A.applyPatch(s, [{ op: 'add', path: '/a/7', value: 1 }]), /past the end/);
});

test('limits: a text, the arguments and the state are cut or refused, never trusted', () => {
  const r = new A.TurnReducer({ limits: { text: 10, args: 4, state: 20 } });
  [{ type: 'TEXT_MESSAGE_START', messageId: 'a' }, { type: 'TEXT_MESSAGE_CONTENT', messageId: 'a', delta: '0123456789ABC' }, { type: 'TOOL_CALL_START', toolCallId: 'c', toolCallName: 'f' },
    { type: 'TOOL_CALL_ARGS', toolCallId: 'c', delta: '{"a":1}' }, { type: 'STATE_SNAPSHOT', snapshot: { big: 'x'.repeat(40) } }, { type: 'STATE_SNAPSHOT', snapshot: [1] }].forEach((e) => r.apply(e));
  assert.deepEqual([r.message('a').text, r.message('a').truncated, r.toolCall('c').args, r.toolCall('c').truncated], ['0123456789', true, '{"a"', true]);
  assert.deepEqual(r.turn.state, {});
  assert.equal(r.turn.problems.length, 2);
});

test('the codec checks, encodes and decodes: an event round-trips as JSON and as SSE; bad input is named, an unknown type kept', () => {
  const e = { type: 'TEXT_MESSAGE_CONTENT', messageId: 'm', delta: 'héllo' };
  assert.deepEqual(A.decodeEvent(A.encodeEvent(e)).event, e);
  assert.equal(A.encodeEvent(e, { as: 'sse' }), 'data: ' + JSON.stringify(e) + '\n\n');
  assert.deepEqual(new A.AguiDecoder().push(A.encodeEvent(e, { as: 'sse' })), [e]);
  assert.equal(A.decodeEvent('{nope').error, 'not-json');
  assert.match(A.decodeEvent({ type: 'TOOL_CALL_START', toolCallId: 't' }).error, /toolCallName/);
  assert.match(A.decodeEvent({ nothing: 1 }).error, /no type/);
  assert.deepEqual(A.decodeEvent({ type: 'FUTURE_THING', x: 1 }), { event: { type: 'FUTURE_THING', unknown: true }, error: null });
  assert.throws(() => A.encodeEvent({ type: 'STATE_DELTA' }), /agui.invalid/);
  const d = new A.AguiDecoder();
  assert.deepEqual(d.push(': a comment\nevent: x\ndata: {"type":"RUN_ERROR","message":"m"}\n\ndata: broken\n\n'), [{ type: 'RUN_ERROR', message: 'm' }]);
  assert.deepEqual(d.stats, { events: 1, unknown: 0, errors: 1 });
  assert.deepEqual(d.push('data: {"type":"RUN_ERROR","message":"last"}').length, 0);
  assert.equal(d.flush().length, 1);
});

test('an event is a message on agui.<thread> of kind agui, with no seq and no stream (so nothing is replayed), and back', () => {
  const e = { type: 'RUN_STARTED', threadId: 'desk 1/β', runId: 'r1' };
  const m = A.toMessage(e, { time: 5 });
  assert.match(m.topic, /^agui\./); assert.equal(m.kind, 'agui'); assert.equal(m.seq, undefined); assert.equal(m.stream, undefined);
  assert.deepEqual(A.fromMessage(m), e);
  assert.equal(A.fromMessage({ kind: 'tick', data: e }), null);
  assert.equal(A.topicOf('x'), 'agui.x');
  assert.equal(SERVER_FRAMES.indexOf('msg') >= 0, true);
});

test('the reducer is fed from drishti-events and feeds the threads streaming API', async () => {
  const clock = testClock({ seed: 1 }), ev = createEvents({ bus: new EventBus(), clock: clock, env: { window: {} } }), r = new A.TurnReducer();
  const stop = A.feedReducer(ev, 'agui.>', r, A.fromMessage);
  const text = sse('turn-basic'), ins = new A.AguiDecoder().push(text);
  for (const e of ins) { await ev.publish(A.toMessage(e, {}).topic, e, { kind: 'agui' }); }
  stop();
  assert.equal(r.turn.messages.length, 2);
  const log = [], streams = {};
  const threads = { stream: (id, meta) => { log.push(['stream', id, meta.thread, meta.author]); return (streams[id] = { append: (w) => log.push(['append', id, w]), commit: (o) => log.push(['commit', id, o && o.body]), abort: (x) => log.push(['abort', id, x]) }); }, applyTransaction: (t) => log.push(['tx', t.add.map((m) => m.id)]) };
  const r2 = new A.TurnReducer(), off = A.bindThreads(r2, threads, { thread: 'T', author: 'Agent' });
  ins.forEach((e) => r2.apply(e));
  r2.commit('s1');
  off();
  assert.deepEqual(log.filter((x) => x[0] !== 'append').map((x) => x.join(':')), ['stream:m1:T:Agent', 'stream:m2:T:Agent', 'commit:m1:Let me check the desk — café ✓.', 'commit:m2:FX is at 42.']);
  assert.equal(log.filter((x) => x[0] === 'append' && x[1] === 'm1').map((x) => x[2]).join(''), 'Let me check the desk — café ✓.');
});
