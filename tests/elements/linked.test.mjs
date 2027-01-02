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
/* i10b linked and live, slice S0 (headless): the mapping read as given, typed contexts, the marks, the page clock, the page frame and its views, and
   the one coordinator (the other panels' brushes ANDed, the held rows at once, every figure asked of the server again, debounced, superseded requests
   aborted, one snapshot for the figures of one brush). Synthetic data only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../../elements/drishti-linked/src/drishti_index.js';
import { andTrees, bitsOf, keysContext, pruneTree } from '../../elements/drishti-linked/src/drishti_contexts.js';
import { clockWordOf, entryOf } from '../../elements/drishti-linked/src/drishti_interact.js';
import { markWords, officialRefusal, sameVersion, withMarks } from '../../elements/drishti-linked/src/drishti_marks.js';
import * as D from '../../elements/drishti-data-core/src/drishti_index.js';
import { EventBus } from '../../elements/drishti-kernel/src/drishti_index.js';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DESKS = ['Rates', 'Credit', 'FX', 'Equity'];
function rows(n) { const out = []; for (let i = 0; i < n; i++) { out.push({ id: 'T-' + i, desk: DESKS[i % 4], qty: i % 10 }); } return out; }
function table(n) { return D.ColumnTable.fromRows(rows(n)); }
const panel = (id, kind, interact, extra) => Object.assign({ id: id, kind: kind, data: { dataset: id === 'by-desk' ? 'by-desk' : 'trades' } }, interact === undefined ? {} : { interact: interact }, extra || {});

/** a manual timer: nothing runs until fire() */
function timers() {
  const t = { fn: null, ms: null, set: (fn, ms) => { t.fn = fn; t.ms = ms; return 1; }, cancel: () => { t.fn = null; }, fire: () => { const f = t.fn; t.fn = null; if (f) { f(); } } };
  return t;
}

/** CPU time of this test process, in ms: what the work costs, not how long a busy machine kept it waiting. */
const cpuMs = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };

test('the mapping is read as given', () => {
  assert.equal(L.readInteract(panel('a', 'grid')), null);
  assert.deepEqual(L.readInteract(panel('a', 'grid', { as: 'filter' })), { joins: true, as: 'filter', brush: 'pick', by: [], group: 'page', publishes: true, to: {}, combine: 'all' });
  const m = L.readInteract(panel('b', 'chart', { as: 'highlight', brush: 'x', by: 'desk', group: 'risk' }));
  assert.deepEqual(m, { joins: true, as: 'highlight', brush: 'x', by: ['desk'], group: 'risk', publishes: true, to: {}, combine: 'all' });
  assert.equal(L.readInteract(panel('c', 'metric', { as: 'filter' })).publishes, false);
  assert.deepEqual(L.readInteract(panel('d', 'grid', { as: 'none' })), { joins: false, as: 'none', brush: null, by: [], group: 'page', publishes: false, to: {}, combine: 'all' });
  assert.equal(L.readInteract(panel('l', 'line', { as: 'filter' })).brush, 'x');
  assert.equal(entryOf(panel('a', 'grid')), 'trades');
  assert.equal(clockWordOf({ asOf: 'follow' }), 'follow');
  assert.equal(clockWordOf({}), null);
});

test('a renamed key is one line (NAMES): nothing else spells the key or a level', () => {
  const saved = Object.assign({}, L.NAMES);
  try {
    L.NAMES.interact = 'link'; L.NAMES.as = 'mode';
    assert.equal(L.readInteract({ id: 'a', kind: 'grid', link: { mode: 'filter' } }).as, 'filter');
    assert.equal(L.readInteract({ id: 'a', kind: 'grid', interact: { as: 'filter' } }), null);
  } finally { Object.assign(L.NAMES, saved); }
});

test('contexts: three kinds, trees, stable keys', () => {
  assert.ok(L.isContext(keysContext(['T-1'])));
  assert.ok(L.isContext(L.rangeContext('qty', 2, null)));
  assert.ok(!L.isContext(L.rangeContext('qty', null, null)));
  assert.ok(!L.isContext({ kind: 'filter', tree: { field: 'x', op: 'like', value: 1 } }));
  assert.ok(!L.isContext(null));
  assert.deepEqual(L.treeOf(keysContext(['a', 'b']), ['id']), { field: 'id', op: 'in', value: ['a', 'b'] });
  assert.deepEqual(L.treeOf(keysContext([['a', 1]]), ['id', 'n']), { or: [{ and: [{ field: 'id', op: 'eq', value: 'a' }, { field: 'n', op: 'eq', value: 1 }] }] });
  assert.equal(L.treeOf(keysContext(['a']), []), null);
  assert.deepEqual(L.treeOf(L.rangeContext('qty', 2, 5)), { and: [{ field: 'qty', op: 'gte', value: 2 }, { field: 'qty', op: 'lte', value: 5 }] });
  assert.deepEqual(L.treeOf(L.rangeContext('qty', null, 5)), { field: 'qty', op: 'lte', value: 5 });
  const a = { field: 'desk', op: 'in', value: ['FX', 'Rates'] }, b = { field: 'qty', op: 'gt', value: 3 };
  assert.equal(L.treeKey(andTrees([a, b])), L.treeKey(andTrees([b, { field: 'desk', op: 'in', value: ['Rates', 'FX'] }])));
  assert.equal(andTrees([null, null]), null);
  assert.deepEqual(andTrees([null, a]), a);
  assert.deepEqual(andTrees([{ and: [a] }, b]), { and: [a, b] });
  assert.deepEqual(L.pickContext(['desk'], [['Rates'], ['FX']]).tree, { field: 'desk', op: 'in', value: ['Rates', 'FX'] });
  assert.equal(L.pickContext(['desk', 'qty'], [['Rates', 1]]).tree.or.length, 1);
  assert.deepEqual(Array.from(L.fieldsOf(andTrees([a, b]))).sort(), ['desk', 'qty']);
});

test('a tree selects rows by bitmap; a masked column is refused, an unknown one only when strict', () => {
  const t = table(40);
  assert.equal(bitsOf(t, { field: 'desk', op: 'eq', value: 'Rates' }).count(), 10);
  assert.equal(bitsOf(t, { and: [{ field: 'desk', op: 'in', value: ['Rates', 'FX'] }, { field: 'qty', op: 'gte', value: 5 }] }).count(), 8);
  assert.equal(bitsOf(t, { or: [{ field: 'desk', op: 'eq', value: 'Rates' }, { field: 'desk', op: 'eq', value: 'FX' }] }).count(), 20);
  assert.equal(bitsOf(t, { field: 'desk', op: 'nin', value: ['Rates'] }).count(), 30);
  assert.equal(bitsOf(t, null).count(), 40);
  assert.throws(() => bitsOf(t, { field: 'nope', op: 'eq', value: 1 }), (e) => e.code === 'unknown-column');
  assert.equal(bitsOf(t, { field: 'nope', op: 'eq', value: 1 }, { lenient: true }).count(), 40);
  const m = new D.ColumnTable(['id', 'secret'], [t.vector('id'), new D.MaskedVector(t.vector('qty'), new Uint8Array(40).fill(1), null)]);
  assert.throws(() => bitsOf(m, { field: 'secret', op: 'gt', value: 3 }, { lenient: true }), (e) => e instanceof L.FilterRefused && e.code === 'masked-column');
});

/** the shape the server writes on /pivot/chart, /pivot/rows and the m4 detail (ScaleMarks.toMap) */
const SERVER_MARKS = { partial: true, cap: 1000000, rowsSeen: 4200000, cut: 'only the first 1000000 of 4200000 rows are shown', reason: 'row-cap', why: 'a request returns at most 1000000 rows (the row cap)', order: 'ORDER BY ALL NULLS LAST', thinned: true, thinnedIn: 7449, thinnedOut: 1500, method: 'lttb', rule: '7449 points thinned to 1500 (lttb)', asOf: '2026-12-10', staleSince: 1765500000000, count: 3200000, highlighted: ['EMEA'] };

test('marks are read from the answer, in words; an official figure is refused, never cut', () => {
  const m = L.marksOf({ version: { epoch: 1, seq: 9 }, stale: true, historical: true, asOfNotices: ['Marks are from 2026-11-20'], marks: SERVER_MARKS });
  assert.deepEqual(markWords(m), [SERVER_MARKS.cut, SERVER_MARKS.rule, 'Stale', 'As of a past date', 'Marks are from 2026-11-20']);
  assert.equal(markWords(m)[0], 'only the first 1000000 of 4200000 rows are shown', 'the server\'s words, as given');
  assert.ok(Object.isFrozen(m));
  assert.deepEqual(markWords(L.marksOf(null)), []);
  assert.deepEqual(markWords(L.marksOf({ liveOnly: true })), ['Live only']);
  assert.deepEqual(markWords(withMarks(m, { stale: false })), [SERVER_MARKS.cut, SERVER_MARKS.rule, 'As of a past date', 'Marks are from 2026-11-20'], 'withMarks keeps the server\'s words');
  assert.deepEqual(Object.keys(L.MARK_NAMES).sort(), Object.keys(SERVER_MARKS).sort(), 'ONE names object holds exactly the server\'s sixteen names (ScaleMarks.Names.ALL)');
  ['partial', 'cap', 'rowsSeen', 'cut', 'reason', 'why', 'order', 'thinned', 'thinnedIn', 'thinnedOut', 'method', 'rule', 'asOf', 'staleSince', 'count', 'highlighted'].forEach((k) => assert.deepEqual(m[k], SERVER_MARKS[k], k));
  assert.deepEqual(L.marksOf(null).highlighted, [], 'no highlight is an empty list'); assert.equal(L.marksOf(null).count, null);
  assert.deepEqual(L.marksOf({ partial: true, cap: 5, rowsSeen: 9 }).cap, 5, 'the same names flat on an answer are read too');
  assert.deepEqual(markWords(L.marksOf({ marks: { partial: true, cap: 5, rowsSeen: 9 } })), ['Partial: 5 of 9 rows'], 'no cut words: the counts');
  assert.deepEqual(markWords(L.marksOf({ marks: { thinned: true, thinnedIn: 7449, thinnedOut: 1500 } })), ['Thinned: 7,449 points to 1,500']);
  assert.match(officialRefusal(m), /partial/);
  assert.match(officialRefusal(L.marksOf({ thinned: true })), /thinned/);
  assert.equal(officialRefusal(L.marksOf({ version: { epoch: 1, seq: 1 } })), null);
  assert.ok(sameVersion({ epoch: 1, seq: 2 }, { epoch: 1, seq: 2 }));
  assert.ok(!sameVersion({ epoch: 1, seq: 2 }, { epoch: 1, seq: 3 }));
  assert.ok(!sameVersion(null, null));
  assert.equal(withMarks(m, { stale: false }).stale, false);
});

test('the page clock: follow, fixed, a date; one change event; the control\'s bus', () => {
  const bus = new EventBus(), clock = new L.PageClock({ bus: bus }), seen = [];
  clock.onChange((e) => seen.push(e));
  assert.equal(clock.value, 'live');
  assert.equal(clock.resolve('t', 'follow').value, 'live');
  assert.deepEqual(clock.resolve('t', null), { mode: 'follow', value: 'live', pinned: false }, 'a Sutra that says nothing follows');
  const fixed = clock.resolve('t', 'fixed');
  assert.equal(fixed.pinned, true);
  bus.emit('asof.changed', { value: { date: '2026-11-20' } });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].historical, true);
  assert.equal(clock.set({ date: '2026-11-20' }), false);                            // the same value: no event
  assert.equal(seen.length, 1);
  assert.deepEqual(clock.resolve('t', 'follow').value, { date: '2026-11-20' });
  assert.equal(clock.resolve('t', 'fixed').value, 'live');                             // pinned where it was first read
  assert.deepEqual(clock.resolve('t', '2026-12-01'), { mode: 'date', value: { date: '2026-12-01' }, pinned: true });
  assert.throws(() => clock.resolve('t', 'yesterday'));
  assert.ok(clock.follows('follow') && !clock.follows('fixed') && clock.follows(null) && !clock.follows('2026-12-01'));
  assert.equal(clock.liveOnly('t', 'follow', { asOf: false }), true);
  assert.equal(clock.liveOnly('t', 'follow', { asOf: true }), false);
  assert.equal(clock.liveOnly('t', 'follow'), false);
  assert.equal(clock.liveOnly('t', null, { asOf: false }), true, 'no word on a past clock: live only, never today\'s rows unmarked');
  assert.equal(clock.liveOnly('x', '2026-12-01', { asOf: false }), true);
  clock.set('live');
  assert.equal(clock.liveOnly('t', 'follow', { asOf: false }), false);               // live: nothing to refuse
  clock.dispose();
  bus.emit('asof.changed', { value: { date: '2026-11-01' } });
  assert.equal(clock.value, 'live');
});

test('the frame: two views share one table; a filter hides rows by bitmap and makes no row object', () => {
  const f = new L.PageFrame().declare('trades', { key: ['id'] });
  const t = table(1000);
  const marks = f.ingest('trades', { asOf: 'live' }, { table: t, version: { epoch: 1, seq: 5 } });
  assert.deepEqual(marks.version, { epoch: 1, seq: 5 });
  const a = f.view('trades', { id: 'a' }), b = f.view('trades', { id: 'b' });
  assert.equal(a.table, b.table);
  assert.equal(a.length, 1000);
  let changes = 0;
  a.on('change', () => { changes++; });
  assert.equal(a.setFilter({ filter: { field: 'desk', op: 'eq', value: 'FX' } }), true);
  assert.equal(a.setFilter({ filter: { field: 'desk', op: 'eq', value: 'FX' } }), false);
  assert.equal(changes, 1);
  assert.equal(a.length, 250);
  assert.equal(b.length, 1000);                                                      // another panel's view is its own
  assert.ok(a.indices() instanceof Uint32Array);
  assert.equal(t.View, null, 'no row object was made');
  assert.equal(a.row(2).desk, 'FX');
  assert.ok(t.View, 'a row is made only when asked');
  a.setFilter({ highlight: { field: 'qty', op: 'eq', value: 3 } });
  assert.equal(a.length, 1000);
  assert.equal(a.highlighted().count(), 100);
  const before = changes;
  f.ingest('trades', { asOf: 'live' }, { table: table(10) });
  assert.equal(changes, before + 1);
  assert.equal(a.length, 10);
});

test('the frame holds a view\'s figure count only as rows held; a view offers no sum', () => {
  const v = new L.PageFrame().view('x');
  ['sum', 'total', 'aggregate', 'avg', 'count'].forEach((n) => assert.equal(typeof v[n], 'undefined', n));
});

test('a masked column cannot be brushed through another panel: the view refuses the leaf and says so', () => {
  const f = new L.PageFrame().declare('trades', {});
  const t = table(8);
  f.ingest('trades', {}, { table: new D.ColumnTable(['id', 'qty'], [t.vector('id'), new D.MaskedVector(t.vector('qty'), new Uint8Array(8).fill(1), null)]) });
  const v = f.view('trades');
  v.setFilter({ filter: { field: 'qty', op: 'gt', value: 3 } });
  assert.equal(v.length, 8);
  assert.deepEqual(v.refused, [{ field: 'qty', code: 'masked-column' }]);
});

test('caps: an entry over its rows is windowed and marked partial; over its bytes is not held; the page budget lets go the least used', () => {
  const f = new L.PageFrame({ limits: { entryRows: 100, entryBytes: 1 << 30, pageBytes: 1 << 30 } }).declare('trades', { key: ['id'] });
  const m = f.ingest('trades', {}, { table: table(250), version: { epoch: 1, seq: 1 } });
  assert.equal(m.partial, true); assert.equal(m.cap, 100); assert.equal(m.rowsSeen, 250);
  const v = f.view('trades');
  assert.equal(v.mode, 'windowed');
  assert.equal(v.length, 100);
  v.setFilter({ filter: { field: 'desk', op: 'eq', value: 'FX' } });
  assert.equal(v.length, 100, 'a windowed entry is filtered by the server, not here');
  const g = new L.PageFrame({ limits: { entryRows: 1e6, entryBytes: 10, pageBytes: 1 << 30 } });
  const m2 = g.ingest('trades', {}, { table: table(100) });
  assert.equal(m2.partial, true);
  assert.equal(g.slotOf('trades').table, null);
  const bytes = table(500).bytes();
  const p = new L.PageFrame({ limits: { entryRows: 1e6, entryBytes: 1 << 30, pageBytes: bytes * 2 + 10 } });
  p.ingest('a', {}, { table: table(500) }); p.ingest('b', {}, { table: table(500) });
  p.view('b');
  p.ingest('c', {}, { table: table(500) });
  assert.equal(p.slotOf('a').table, null);
  assert.equal(p.slotOf('a').marks.partial, true);
  assert.ok(p.slotOf('b').table && p.slotOf('c').table);
  assert.ok(p.bytes() <= bytes * 2 + 10);
});

test('the frame keeps the version of each entry (a brush reads one snapshot), steps back to a date it holds, and forgets all on dispose', () => {
  const f = new L.PageFrame();
  f.ingest('trades', { asOf: 'live' }, { table: table(5), version: { epoch: 2, seq: 7 } });
  f.ingest('trades', { asOf: { date: '2026-11-20' } }, { table: table(3), version: { epoch: 2, seq: 7 } });
  assert.equal(f.slotOf('trades').table.length, 3);
  assert.deepEqual(f.snapshot(), { trades: { epoch: 2, seq: 7 } });
  assert.equal(f.restore('trades', { asOf: 'live' }), true);
  assert.equal(f.slotOf('trades').table.length, 5);
  assert.equal(f.restore('trades', { asOf: { date: '2030-01-01' } }), false);
  const v = f.view('trades');
  f.dispose();
  assert.equal(f.slotOf('trades'), null);
  assert.equal(f.bytes(), 0);
  assert.equal(v.length, 0);
  assert.equal(f.ingest('trades', {}, { table: table(2) }).version, null, 'nothing is kept after dispose');
});

/** a page of three linked panels over one held entry and one server-backed figure */
function page(o) {
  o = o || {};
  const tm = timers();
  const frame = new L.PageFrame({ reader: o.reader || null }).declare('trades', Object.assign({ key: ['id'] }, o.entry || {}));
  frame.ingest('trades', { asOf: 'live' }, { table: table(100), version: { epoch: 1, seq: 10 } });
  const clock = new L.PageClock();
  const c = new L.LinkCoordinator({ frame: frame, clock: clock, schedule: tm.set, cancel: tm.cancel });
  const grid = panel('grid', 'grid', { as: 'filter' }), bar = panel('by-desk', 'chart', { as: 'filter', brush: 'pick', by: ['desk'] }, { asOf: o.word });
  const total = panel('total', 'metric', { as: 'filter' }), off = panel('off', 'grid', { as: 'none' });
  const views = {}, asks = [], answers = [];
  const reg = (p, ask) => { views[p.id] = frame.view('trades', { id: p.id }); c.register(p, { view: views[p.id], entry: 'trades', ask: ask, onAnswer: (a, r) => answers.push([p.id, a, r]) }); };
  const askOf = (id) => o.ask ? (r) => { asks.push([id, r]); return o.ask(id, r); } : (r) => { asks.push([id, r]); return Promise.resolve({ value: 42, version: { epoch: 1, seq: 10 } }); };
  reg(grid, null); reg(bar, askOf('by-desk')); reg(total, askOf('total')); reg(off, askOf('off'));
  return { tm, frame, clock, c, views, asks, answers, grid, bar, total, off };
}

test('a brush filters the other panels, never the publisher, and a panel left out stays out', async () => {
  const p = page();
  assert.deepEqual(p.c.publish('by-desk', L.pickContext(['desk'], [['Rates']])), { ok: true, reason: null });
  assert.equal(p.views['by-desk'].length, 100);                                      // not its own
  assert.equal(p.views.grid.length, 25);                                              // held rows hidden at once, before any timer
  assert.equal(p.views.total.length, 25);
  assert.equal(p.views.off.length, 100);
  assert.equal(p.asks.length, 0, 'the figures wait for the debounce');
  assert.equal(p.tm.ms, 150);
  assert.deepEqual(p.c.publish('off', keysContext(['T-1'])), { ok: false, reason: 'the panel is not linked' });
  assert.deepEqual(p.c.publish('total', keysContext(['T-1'])), { ok: false, reason: 'the panel only listens' });
  assert.deepEqual(p.c.publish('grid', { kind: 'nope' }), { ok: false, reason: 'not a context' });
  p.c.dispose();
});

test('the other panels\' contexts are ANDed; highlight is kept apart from filter; clearing restores', () => {
  const p = page();
  p.c.register(panel('hi', 'chart', { as: 'highlight', brush: 'x', by: ['qty'] }), { entry: 'trades', view: p.frame.view('trades', { id: 'hi' }) });
  p.c.publish('by-desk', L.pickContext(['desk'], [['Rates'], ['FX']]));
  p.c.publish('hi', L.rangeContext('qty', 2, 4));
  p.c.publish('grid', keysContext(['T-0', 'T-4', 'T-8', 'T-1']));
  const f = p.c.filterFor('total');
  assert.deepEqual(f.from.sort(), ['by-desk', 'grid', 'hi']);
  assert.equal(f.filter.and.length, 2);
  assert.deepEqual(f.highlight, { and: [{ field: 'qty', op: 'gte', value: 2 }, { field: 'qty', op: 'lte', value: 4 }] });
  assert.equal(p.views.total.length, 3);                                              // Rates or FX (desk 0 and 2) and key in T-0, T-4, T-8, T-1 -> T-0, T-4, T-8
  assert.equal(p.views.total.highlighted().count(), 30);
  assert.equal(p.c.filterFor('by-desk').from.includes('by-desk'), false);
  assert.equal(p.c.clear('grid'), true);
  assert.equal(p.c.clear('grid'), false);
  assert.equal(p.views.total.length, 50);
  assert.equal(p.c.clearGroup(), 2);
  assert.equal(p.views.total.length, 100);
  assert.equal(p.views.total.highlighted(), null);
  p.c.dispose();
});

test('every figure is asked of the server once per brush, debounced, with the filter; the answer is the figure', async () => {
  const p = page();
  p.c.publish('grid', keysContext(['T-1']));
  p.c.publish('grid', keysContext(['T-1', 'T-2']));
  assert.equal(p.asks.length, 0);
  await p.c.flush();
  assert.deepEqual(p.asks.map((a) => a[0]).sort(), ['by-desk', 'total'], 'one request per listening panel with a source, none for the one left out');
  const r = p.asks[0][1];
  assert.deepEqual(r.filter, { field: 'id', op: 'in', value: ['T-1', 'T-2'] });
  assert.equal(r.asOf, 'live');
  assert.deepEqual(r.snapshot, { epoch: 1, seq: 10 });
  assert.equal(p.answers.length, 2);
  assert.equal(p.answers[0][1].value, 42, 'the browser shows the server\'s figure, though it holds 2 rows');
  assert.equal(p.views.total.length, 2);
  p.asks.length = 0;
  await p.c.flush();
  assert.equal(p.asks.length, 0, 'nothing changed, nothing asked');
  p.c.dispose();
});

test('a newer brush aborts the superseded requests and drops their late answers', async () => {
  const gates = [];
  const p = page({ ask: (id, r) => new Promise((ok) => { gates.push({ id, r, ok }); r.signal.addEventListener('abort', () => ok(null)); }) });
  p.c.publish('grid', keysContext(['T-1']));
  p.tm.fire();
  await Promise.resolve();
  assert.equal(gates.length, 2);
  const first = gates.slice();
  p.c.publish('grid', keysContext(['T-2']));
  assert.ok(first.every((g) => g.r.signal.aborted));
  first.forEach((g) => g.ok({ value: 1, version: { epoch: 1, seq: 10 } }));         // late answers: dropped
  p.tm.fire();
  await Promise.resolve(); await Promise.resolve();
  assert.equal(gates.length, 4);
  gates.slice(2).forEach((g) => g.ok({ value: 2, version: { epoch: 1, seq: 10 } }));
  await p.c.flush();
  assert.equal(p.answers.length, 2);
  assert.ok(p.answers.every((a) => a[1].value === 2));
  assert.ok(p.c.stats.aborted >= 1);
  p.c.dispose();
});

test('the figures of one brush agree: a different version is asked again at the first one, and marked stale if it still differs', async () => {
  const calls = [];
  const p = page({ ask: (id, r) => { calls.push([id, r.snapshot]); const v = id === 'total' && !r.snapshot ? { epoch: 1, seq: 11 } : (id === 'total' ? { epoch: 1, seq: 12 } : { epoch: 1, seq: 10 }); return Promise.resolve({ value: 7, version: v }); } });
  p.frame.ingest('trades', { asOf: 'live' }, { table: table(100) });                  // the frame has no version: the first answer fixes it
  p.c.publish('grid', keysContext(['T-1']));
  await p.c.flush();
  const by = p.answers.find((a) => a[0] === 'by-desk'), total = p.answers.find((a) => a[0] === 'total');
  assert.equal(by[1].stale, undefined);
  assert.equal(total[1].stale, true, 'asked again at the pinned version, still another: stale');
  assert.equal(calls.filter((c) => c[0] === 'total').length, 2);
  assert.deepEqual(calls.filter((c) => c[0] === 'total')[1][1], { epoch: 1, seq: 10 });
  p.c.dispose();
});

test('a server answer that carries a table lands in the frame under the panel\'s dataset', async () => {
  const p = page({ ask: () => Promise.resolve({ rows: [{ desk: 'Rates', qty: 5 }], version: { epoch: 1, seq: 10 } }) });
  p.c.register(panel('x', 'chart', { as: 'filter' }), { entry: 'by-desk', ask: () => Promise.resolve({ rows: [{ desk: 'Rates', qty: 5 }], version: { epoch: 1, seq: 10 } }) });
  p.c.publish('grid', keysContext(['T-1']));
  await p.c.flush();
  assert.equal(p.frame.slotOf('by-desk').table.length, 1);
});

test('windowed entries are read again with the filter (the server filters what the browser does not hold)', async () => {
  const reads = [];
  const p = page({ entry: { cap: 10 }, reader: (r) => { reads.push(r); return Promise.resolve({ rows: rows(10), version: { epoch: 1, seq: 10 } }); } });
  p.frame.ingest('trades', { asOf: 'live' }, { table: table(100), version: { epoch: 1, seq: 10 } });
  assert.equal(p.views.grid.mode, 'windowed');
  p.c.publish('by-desk', L.pickContext(['desk'], [['Rates']]));
  await p.c.flush();
  assert.ok(reads.length >= 1);
  assert.deepEqual(reads[0].query.filter, { field: 'desk', op: 'in', value: ['Rates'] });
  assert.ok(reads[0].signal);
  p.c.dispose();
});

test('the host\'s wire form of a tree is applied in one place (toWire)', async () => {
  const p = page();
  p.c.toWire = (t) => (t ? { wire: true, t: t } : null);
  p.c.publish('grid', keysContext(['T-1']));
  await p.c.flush();
  assert.equal(p.asks[0][1].filter.wire, true);
  assert.equal(p.asks[0][1].highlight, null);
  p.c.dispose();
});

test('a clock step reads each following entry once, asks every figure again at the new date, leaves fixed ones, and shows "live only"', async () => {
  const reads = [];
  const reader = (r) => { reads.push(r); return Promise.resolve({ rows: rows(7), version: { epoch: 1, seq: 11 }, historical: true }); };
  const p = page({ reader: reader, entry: { asOf: 'follow' } });
  p.c.publish('grid', keysContext(['T-1']));
  await p.c.flush();
  p.asks.length = 0;
  p.clock.set({ date: '2026-11-20' });
  await p.c.flush();
  assert.equal(reads.length, 1, 'two panels on one entry: one read');
  assert.deepEqual(reads[0].asOf, { date: '2026-11-20' });
  assert.equal(p.frame.slotOf('trades').table.length, 7);
  assert.equal(p.frame.slotOf('trades').marks.historical, true);
  assert.deepEqual(p.asks.map((a) => a[0]).sort(), ['by-desk', 'off', 'total'], 'the clock reaches a panel left out of linking too');
  assert.deepEqual(p.asks[0][1].asOf, { date: '2026-11-20' });
  p.clock.set('live');                                                                // back to a slot the frame holds: no read
  await p.c.flush();
  assert.equal(reads.length, 1);
  assert.equal(p.frame.slotOf('trades').table.length, 100);
  p.c.dispose();

  const q = page({ reader: reader, entry: { asOf: 'fixed' } });
  q.c.publish('grid', keysContext(['T-1'])); await q.c.flush();
  const n = reads.length;
  q.clock.set({ date: '2026-11-20' }); await q.c.flush();
  assert.equal(reads.length, n, 'a fixed entry is not read again');
  q.c.dispose();

  const r = page({ reader: reader, entry: { asOf: 'follow', capabilities: { asOf: false } } });
  r.clock.set({ date: '2026-11-20' }); await r.c.flush();
  assert.equal(reads.length, n);
  assert.equal(r.frame.slotOf('trades').marks.liveOnly, true);
  assert.equal(r.frame.slotOf('trades').table.length, 100, 'today\'s rows are kept but marked, never passed off as the past');
  assert.equal(r.asks.length, 0, 'nothing is asked of a table that cannot answer as-of');
  assert.deepEqual(markWords(r.frame.slotOf('trades').marks), ['Live only']);
  r.c.dispose();
});

test('a quick stepping of the clock aborts the read in flight', async () => {
  const sigs = [];
  const p = page({ entry: { asOf: 'follow' }, reader: (r) => { sigs.push(r.signal); return new Promise((ok) => r.signal.addEventListener('abort', () => ok({ rows: [] }))); } });
  p.clock.set({ date: '2026-11-20' });
  await Promise.resolve();
  p.clock.set({ date: '2026-11-19' });
  assert.ok(sigs[0].aborted);
  p.c.dispose();
});

/** a table whose `qty` is masked for this reader */
function maskedTable(n) { const t = table(n); return new D.ColumnTable(['id', 'desk', 'qty'], [t.vector('id'), t.vector('desk'), new D.MaskedVector(t.vector('qty'), new Uint8Array(n).fill(1), null)]); }
function coord(frame) { const tm = timers(); return { tm, c: new L.LinkCoordinator({ frame: frame, schedule: tm.set, cancel: tm.cancel }) }; }
const answerOf = () => Promise.resolve({ value: 1, version: { epoch: 1, seq: 1 } });

test('S0 fault 1: one refused leaf drops only that leaf, per panel, and says so', () => {
  const f = new L.PageFrame().declare('trades', {});
  f.ingest('trades', {}, { table: maskedTable(40) });
  const v = f.view('trades');
  v.setFilter({ filter: { and: [{ field: 'desk', op: 'eq', value: 'Rates' }, { field: 'qty', op: 'gt', value: 3 }] } });
  assert.equal(v.length, 10, 'the valid leaf still filters');
  assert.deepEqual(v.refused, [{ field: 'qty', code: 'masked-column' }]);
  v.setFilter({ filter: { or: [{ field: 'desk', op: 'eq', value: 'Rates' }, { field: 'qty', op: 'gt', value: 3 }] } });
  assert.equal(v.length, 40, 'an or holding a leaf that cannot apply passes every row (never zero rows)');
  v.setFilter({ filter: { and: [{ field: 'qty', op: 'gt', value: 3 }, { field: 'nope', op: 'eq', value: 1 }] } });
  assert.equal(v.length, 40);
  assert.deepEqual(v.refused.map((r) => r.code).sort(), ['masked-column', 'unknown-column']);
  const p = pruneTree({ and: [{ field: 'a', op: 'eq', value: 1 }, { or: [{ field: 'b', op: 'eq', value: 1 }, { field: 'a', op: 'eq', value: 2 }] }] }, (x) => (x === 'b' ? 'masked-column' : null));
  assert.deepEqual(p.tree, { field: 'a', op: 'eq', value: 1 });
  assert.deepEqual(p.dropped, [{ field: 'b', code: 'masked-column' }]);
});

test('S0 fault 2: a masked leaf is not sent to the server; it is ignored and reported, per panel; a brush by a masked field is refused at publish', async () => {
  const f = new L.PageFrame().declare('book', { key: ['id'] }).declare('trades', { key: ['id'] });
  f.ingest('book', {}, { table: table(100), version: { epoch: 1, seq: 1 } });
  f.ingest('trades', {}, { table: maskedTable(100), version: { epoch: 1, seq: 1 } });
  const { c } = coord(f), asks = [];
  const pub = panel('pub', 'chart', { as: 'filter', brush: 'pick', by: ['desk'] }), open = panel('open', 'grid', { as: 'filter' }), shut = panel('shut', 'grid', { as: 'filter' });
  const ask = (id) => (r) => { asks.push([id, r]); return answerOf(); };
  c.register(pub, { entry: 'book', view: f.view('book', { id: 'pub' }) });
  c.register(open, { entry: 'book', view: f.view('book', { id: 'open' }), ask: ask('open') });
  c.register(shut, { entry: 'trades', view: f.view('trades', { id: 'shut' }), ask: ask('shut') });
  assert.equal(c.publish('pub', L.filterContext({ and: [{ field: 'desk', op: 'eq', value: 'Rates' }, { field: 'qty', op: 'gt', value: 3 }] })).ok, true);
  await c.flush();
  const o = asks.find((a) => a[0] === 'open')[1], s = asks.find((a) => a[0] === 'shut')[1];
  assert.deepEqual(o.filter, { and: [{ field: 'desk', op: 'eq', value: 'Rates' }, { field: 'qty', op: 'gt', value: 3 }] }, 'a panel that can read qty gets the leaf');
  assert.deepEqual(s.filter, { field: 'desk', op: 'eq', value: 'Rates' }, 'the masked leaf is not sent for the panel that cannot');
  assert.deepEqual(s.skipped, [{ from: 'pub', field: 'qty', code: 'masked-column' }]);
  assert.deepEqual(o.skipped, []);
  assert.equal(f.view('trades').length, 100);
  // a brush by a masked field is refused where it is made
  c.register(panel('mk', 'chart', { as: 'filter', brush: 'x', by: ['qty'] }), { entry: 'trades' });
  assert.deepEqual(c.publish('mk', L.rangeContext('qty', 1, 5)), { ok: false, reason: 'a brush by a masked field is refused: qty' });
  assert.deepEqual(c.contexts().mk, undefined);
  assert.equal(c.publish('mk', L.pickContext(['desk'], [['FX']])).ok, true);
  c.dispose();
});

test('S0 fault 3: a keys brush is resolved with the PUBLISHER\'s key, and applies only where the listener\'s entry has those fields', async () => {
  const f = new L.PageFrame().declare('book', { key: ['id'] }).declare('legs', { key: ['leg'] }).declare('other', { key: ['k'], fields: ['k', 'desk'] });
  f.ingest('book', {}, { table: table(20) });
  f.ingest('legs', {}, { table: D.ColumnTable.fromRows(rows(20).map((r, i) => ({ leg: 'L-' + i, id: r.id, desk: r.desk }))) });
  f.ingest('other', {}, { table: D.ColumnTable.fromRows([{ k: 1, desk: 'FX' }]) });
  const { c } = coord(f);
  c.register(panel('b', 'grid', { as: 'filter' }), { entry: 'book', view: f.view('book') });
  c.register(panel('l', 'grid', { as: 'filter' }), { entry: 'legs', view: f.view('legs', { id: 'l' }) });
  c.register(panel('o', 'grid', { as: 'filter' }), { entry: 'other', view: f.view('other', { id: 'o' }) });
  c.publish('b', keysContext(['T-1', 'T-2']));
  const fl = c.filterFor('l');
  assert.deepEqual(fl.filter, { field: 'id', op: 'in', value: ['T-1', 'T-2'] }, 'the publisher\'s key (id), not the listener\'s (leg)');
  assert.equal(f.view('legs', { id: 'x' }).length, 20);
  const fo = c.filterFor('o');
  assert.equal(fo.filter, null, 'entry other has no id column: the brush is dropped for it');
  assert.deepEqual(fo.skipped, [{ from: 'b', field: 'id', code: 'unknown-column' }]);
  assert.deepEqual(fo.from, []);
  c.register(panel('n', 'grid', { as: 'filter' }), { entry: 'nokey' });                // a publisher whose entry has no key columns
  c.publish('n', keysContext(['x']));
  assert.deepEqual(c.filterFor('b').skipped, [{ from: 'n', field: null, code: 'no-key' }]);
  c.dispose();
});

test('E4: an entry whose columns are not known yet is sent every leaf (the server\'s refusal is the same drop)', () => {
  const f = new L.PageFrame().declare('book', { key: ['id'] }).declare('host', {});
  f.ingest('book', {}, { table: table(10) });
  const { c } = coord(f);
  c.register(panel('b', 'grid', { as: 'filter' }), { entry: 'book' });
  c.register(panel('h', 'grid', { as: 'filter' }), { entry: 'host' });
  c.publish('b', keysContext(['T-1']));
  assert.deepEqual(c.filterFor('h'), { filter: { field: 'id', op: 'in', value: ['T-1'] }, highlight: null, from: ['b'], skipped: [] });
  c.dispose();
});

test('E3: a clock step reads an entry that says nothing, and a panel left out of linking (as none); a past clock shows "live only", never today\'s rows unmarked', async () => {
  const reads = [];
  const reader = (r) => { reads.push(r); return Promise.resolve({ rows: rows(7), version: { epoch: 1, seq: 11 } }); };
  const p = page({ reader: reader });                                                  // the entry declares no as-of word
  p.clock.set({ date: '2026-11-20' });
  await p.c.flush();
  assert.equal(reads.length, 1, 'no word follows the clock');
  assert.deepEqual(reads[0].asOf, { date: '2026-11-20' });
  assert.ok(p.asks.some((a) => a[0] === 'off'), 'a panel with interact none is still re-asked at the new date');
  p.c.dispose();
  const q = page({ reader: reader, entry: { capabilities: { asOf: false } } });
  q.clock.set({ date: '2026-11-20' });
  await q.c.flush();
  assert.equal(reads.length, 1);
  assert.equal(q.frame.slotOf('trades').marks.liveOnly, true);
  assert.equal(q.asks.length, 0);
  q.c.dispose();
});

test('E2: the entry is read from the view\'s PanelView.entry; the host\'s guess is used only when the field is absent', () => {
  const f = new L.PageFrame().declare('a', {}).declare('b', {}).declare('c', {});
  const { c } = coord(f);
  c.register({ id: 'p1', kind: 'grid', entry: 'a', data: { dataset: 'c' }, interact: { as: 'filter' } }, { entry: 'b' });
  c.register({ id: 'p2', kind: 'grid', data: { dataset: 'c' }, interact: { as: 'filter' } }, { entry: 'b' });
  c.register({ id: 'p3', kind: 'grid', data: { dataset: 'c' }, interact: { as: 'filter' } });
  assert.deepEqual(['p1', 'p2', 'p3'].map((id) => c._panels.get(id).entry), ['a', 'b', 'c']);
  assert.equal(entryOf({ entry: 'x' }), 'x');
  assert.equal(L.NAMES.entry, 'entry');
  c.dispose();
});

test('E7: a count of held rows is offered only when the frame holds every row of the entry', () => {
  const f = new L.PageFrame({ limits: { entryRows: 100, entryBytes: 1 << 30, pageBytes: 1 << 30 } });
  f.ingest('whole', {}, { table: table(50) });
  const w = f.view('whole');
  assert.equal(w.heldCount, 50);
  w.setFilter({ filter: { field: 'desk', op: 'eq', value: 'FX' } });
  assert.equal(w.heldCount, 12);
  f.mark('whole', { partial: true });
  assert.equal(w.heldCount, null, 'a mark says the answer is cut: the count is the server\'s');
  f.ingest('cut', {}, { table: table(250) });
  const c = f.view('cut');
  assert.equal(c.length, 100, 'rows in hand');
  assert.equal(c.heldCount, null, 'windowed: not a count');
  f.ingest('server-cut', {}, { table: table(10), partial: true });
  assert.equal(f.view('server-cut').heldCount, null);
  assert.equal(f.view('nothing-yet').heldCount, null);
});

test('E8: the coordinator links nothing the view does not say; the Rachana path never passes `fallback` (only the old options may)', () => {
  const f = new L.PageFrame().declare('trades', {});
  const { c } = coord(f);
  assert.equal(c.register({ id: 'silent', kind: 'grid', entry: 'trades' }), null);
  assert.deepEqual(c.publish('silent', keysContext(['x'])), { ok: false, reason: 'the panel is not linked' });
  const old = new L.LinkCoordinator({ frame: f, fallback: { as: 'filter', group: 'ch' } });
  assert.equal(old.register({ id: 'silent', kind: 'grid', entry: 'trades' }).group, 'ch');
  old.dispose(); c.dispose();
  // no file outside drishti-linked builds a coordinator with a fallback: a painter's path is the first one to be added here
  const root = new URL('../../elements/', import.meta.url).pathname, hits = [];
  const walk = (d) => readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const p = join(d, e.name);
    if (e.isDirectory()) { if (e.name !== 'drishti-linked' && e.name !== 'node_modules') { walk(p); } } else if (/\.m?js$/.test(e.name)) {
      const t = readFileSync(p, 'utf8'); if (/new\s+(?:\w+\.)?LinkCoordinator\s*\(/.test(t) && /fallback/.test(t)) { hits.push(p); }
    }
  });
  walk(root);
  assert.deepEqual(hits, []);
});

test('E6: the old options call the coordinator (channel = group); the old topics go out from it and nowhere else', async () => {
  const bus = new EventBus(), got = [], f = new L.PageFrame().declare('trades', { key: ['id'] });
  f.ingest('trades', {}, { table: table(40) });
  const tm = timers(), c = new L.LinkCoordinator({ frame: f, bus: bus, schedule: tm.set, cancel: tm.cancel });
  bus.on('ui.selection.ch', (p) => got.push(p));
  c.register({ id: 'listener', kind: 'chart', entry: 'trades', interact: { as: 'filter', group: 'ch', brush: 'pick' } }, { view: f.view('trades', { id: 'listener' }) });
  assert.deepEqual(c.selectIds('ch', ['T-1', 'T-2'], 'oldgrid', { entry: 'trades' }), { ok: true, reason: null });
  assert.deepEqual(got, [{ channel: 'ch', ids: ['T-1', 'T-2'], source: 'oldgrid' }]);
  assert.equal(c.filterFor('listener').filter.value.length, 2, 'the new machinery sees the old panel\'s brush');
  c.selectIds('ch', [], 'oldgrid');
  assert.deepEqual(got[1], { channel: 'ch', ids: [], source: 'oldgrid' });
  assert.equal(c.filterFor('listener').filter, null);
  c.publish('listener', keysContext(['T-3']));                                      // a panel of the new path: the same one place
  assert.deepEqual(got[2], { channel: 'ch', ids: ['T-3'], source: 'listener' });
  assert.equal(got.length, 3);
  c.dispose();
});

test('E6: the filter bar\'s channel goes through the coordinator; followFilters hears it, and the old topic goes out once', () => {
  const bus = new EventBus(), topic = [], heard = [], c = new L.LinkCoordinator({ frame: new L.PageFrame(), bus: bus });
  bus.on('ui.filter.risk', (p) => topic.push(p));
  c.setFilterModel('risk', { model: { desk: { type: 'set', values: ['FX'] } }, quickFilter: '' }, 'bar-1');
  const off = c.onFilterModel('risk', (m) => heard.push(m));
  assert.equal(heard.length, 1, 'the current model at once');
  c.setFilterModel('risk', { model: {}, quickFilter: 'fx' }, 'bar-1');
  assert.equal(topic.length, 2);
  assert.deepEqual(heard[1], { source: 'bar-1', model: {}, quickFilter: 'fx' });
  off();
  c.setFilterModel('risk', { model: {}, quickFilter: '' }, 'bar-1');
  assert.equal(heard.length, 2);
  c.dispose();
});

test('the same headless pieces hold 1,000,000 rows without a row object, and a brush on them is quick', () => {
  const n = 1000000, id = new Array(n), desk = new Array(n);
  for (let i = 0; i < n; i++) { id[i] = i; desk[i] = DESKS[i % 4]; }
  const t = new D.ColumnTable(['id', 'desk'], [D.vectorOf((i) => id[i], n), D.vectorOf((i) => desk[i], n)]);
  const f = new L.PageFrame().declare('big', { key: ['id'] });
  f.ingest('big', {}, { table: t });
  const v = f.view('big');
  const t0 = cpuMs();
  v.setFilter({ filter: { field: 'desk', op: 'in', value: ['Rates', 'FX'] } });
  assert.equal(v.length, 500000);
  assert.ok(cpuMs() - t0 < 2000, 'a coarse bound for a slow machine; the budget is 50 ms on held rows on the benchmark machine');
  assert.equal(t.View, null);
});

test('the helpers that only linked itself uses are not part of its public interface', async () => {
  const B = await import('../../elements/drishti-linked-brush/src/drishti_brush-entry.js');
  const hidden = ('bitsOf andTrees pruneTree slotKey entryOf clockWordOf keysContext PAGE_GROUP DEFAULT_BRUSH sameVersion officialRefusal qualityOf'
    + ' withMarks markWords pillsOf qualityWords partialNote ageText PILL_ORDER ROW_LISTING MAX_PILLS CANVAS_KINDS').split(' ');
  assert.deepEqual(hidden.filter((n) => n in L || n in B), []);
});
