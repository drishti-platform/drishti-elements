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
 */
/* The threads model under Node: grouping by thread, order by time then arrival, open and closed threads, the host's counts (never invented),
   the stream's life cycle (a commit makes a normal message, an abort leaves nothing), the window over a very long conversation. The drawn
   form is tested in test_views_threads_browser.py. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ThreadsModel, timeOf, THREAD_ROW } from '../../elements/drishti-views-threads/src/drishti_threads-model.js';

const msgs = [
  { id: 'a2', thread: 'T1', author: 'ann', at: '2026-12-01T10:05:00Z', body: 'second' },
  { id: 'a1', thread: 'T1', author: 'bob', at: '2026-12-01T10:00:00Z', body: 'first' },
  { id: 'b1', thread: 'T2', author: 'cy', at: '2026-12-01T11:00:00Z', body: 'other' },
  { id: 'x', thread: 'T1', author: 'dee', at: 'not a time', body: 'no time' },
  { id: 't1', thread: 'T1', author: 'eve', at: '2026-12-01T10:05:00Z', body: 'tie, after a2' }
];

/** CPU time of this test process, in ms: what the work costs, not how long a busy machine kept it waiting. */
const cpuMs = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };

test('messages group by thread, in order by time then arrival, an unreadable time last', () => {
  const m = new ThreadsModel({ messages: msgs }), g = m.groups();
  assert.deepEqual(g.map((x) => x.id), ['T1', 'T2']);
  assert.deepEqual(g[0].messages.map((x) => x.id), ['a1', 'a2', 't1', 'x']);
  assert.ok(Number.isNaN(timeOf('nope')) && timeOf(5) === 5);
});

test('a count is the host\'s when given, else the messages held and said to be loaded; never a guess', () => {
  const loaded = new ThreadsModel({ messages: msgs }).groups();
  assert.deepEqual(loaded.map((x) => [x.count, x.loaded]), [[4, true], [1, true]]);
  const given = new ThreadsModel({ messages: msgs, counts: { T1: 250 } }).groups();
  assert.deepEqual(given.map((x) => [x.count, x.loaded]), [[250, false], [1, true]]);
  const fn = new ThreadsModel({ messages: msgs, counts: (t) => (t === 'T2' ? 7 : undefined) }).groups();
  assert.deepEqual(fn.map((x) => [x.count, x.loaded]), [[4, true], [7, false]]);
});

test('open: all, last, a list; a thread opened or closed by hand wins; closed threads draw no messages', () => {
  assert.deepEqual(new ThreadsModel({ messages: msgs }).groups().map((x) => x.open), [true, true]);
  const last = new ThreadsModel({ messages: msgs, open: 'last' });
  assert.deepEqual(last.groups().map((x) => x.open), [false, true]);
  assert.equal(last.items().filter((i) => i.type === 'message').length, 1);
  last.setOpen('T1', true);
  assert.equal(last.items().filter((i) => i.type === 'message').length, 5);
  assert.deepEqual(new ThreadsModel({ messages: msgs, open: ['T1'] }).groups().map((x) => x.open), [true, false]);
});

test('a transaction adds, updates and removes by id; an update keeps the arrival order', () => {
  const m = new ThreadsModel({ messages: msgs });
  m.applyTransaction({ add: [{ id: 'n', thread: 'T2', author: 'fay', at: '2026-12-01T12:00:00Z', body: 'new' }], update: [{ id: 'a1', body: 'edited' }], remove: ['x'] });
  assert.equal(m.size, 5);
  assert.equal(m.get('a1').body, 'edited');
  assert.equal(m.get('a1').author, 'bob');
  assert.equal(m.get('x'), null);
  assert.deepEqual(m.groups()[1].messages.map((x) => x.id), ['b1', 'n']);
});

test('the stream: words append to a provisional message; commit makes it normal (new id, new body); abort leaves no trace', () => {
  const m = new ThreadsModel({ messages: msgs });
  m.begin('s1', { author: 'agent', thread: 'T2' });
  assert.equal(m.get('s1').provisional, true);
  assert.equal(m.append('s1', 'Hel'), true);
  assert.equal(m.append('s1', 'lo'), true);
  assert.equal(m.get('s1').body, 'Hello');
  assert.equal(m.commit('s1', { ref: 'm-42' }), true);
  assert.equal(m.get('s1'), null);
  assert.equal(m.get('m-42').provisional, false);
  assert.equal(m.get('m-42').body, 'Hello');
  assert.equal(m.append('m-42', 'more'), false);              // a normal message takes no words
  m.begin('s2', { author: 'agent', thread: 'T2' });
  m.append('s2', 'half');
  assert.equal(m.abort('s2'), true);
  assert.equal(m.get('s2'), null);
  assert.ok(!m.groups().some((g) => g.messages.some((x) => x.id === 's2')));
  assert.equal(m.abort('b1'), false);                          // a normal message is never aborted
});

test('100,000 messages: the window holds a few rows, the spacers hold the rest, a measured height replaces the estimate', () => {
  const many = []; for (let i = 0; i < 100000; i++) { many.push({ id: 'm' + i, thread: 'T' + (i % 4), author: 'u', at: i, body: 'x' }); }
  const m = new ThreadsModel({ messages: many }), t0 = cpuMs();
  const total = m.window(0, 400).total;
  assert.equal(total, 4 * THREAD_ROW.head + 100000 * THREAD_ROW.message);
  const w = m.window(1000000, 400);
  assert.ok(w.end - w.start < 20, 'rows drawn: ' + (w.end - w.start));
  assert.equal(w.before + w.after + (m.offsets()[w.end] - m.offsets()[w.start]), total);
  m.setHeight('m0', 200);
  assert.equal(m.window(0, 400).total, total + 200 - THREAD_ROW.message);
  assert.ok(cpuMs() - t0 < 3000);
});
