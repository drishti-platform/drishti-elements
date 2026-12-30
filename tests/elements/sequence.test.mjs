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
/* The sequence engine without a page: participants and their order, events in time order with ties kept, the two axes (ordinal steps,
   proportional time that never overlaps), folded groups, status looks (line style and end glyph), activation bars, steps, critical
   events, transactions, the table alternative, a restricted label, and a window that stays small for 20,000 events by 500 participants. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { SequenceModel } from '../../elements/drishti-tree-sequence/src/drishti_sequence-model.js';
import * as S from '../../elements/drishti-tree-sequence/src/drishti_sequence.js';
import { restrictedValue } from '../../elements/drishti-values/src/drishti_index.js';

const EV = () => [
  { id: 'e2', from: 'api', to: 'db', at: 20, label: 'query', kind: 'call' },
  { id: 'e1', from: 'ui', to: 'api', at: 10, label: 'ask', kind: 'call' },
  { id: 'e3', from: 'db', to: 'api', at: 30, label: 'rows', kind: 'reply', status: 'denied' },
  { id: 'e4', from: 'api', at: 30, label: 'note' },
  { id: 'e5', from: 'api', to: 'ui', at: 40, label: 'answer', kind: 'reply', status: 'late' }
];
const KINDS = { call: { label: 'Call', opens: true }, reply: { label: 'Reply', closes: true, glyph: 'open' } };
const STATUSES = { denied: { label: 'Denied', tone: 'bad', line: 'dashed', end: 'cross' }, late: { label: 'Late', tone: 'warn', line: 'dotted' } };
const mk = (o) => new SequenceModel(Object.assign({ events: EV(), kinds: KINDS, statuses: STATUSES }, o));
const W = { top: 0, height: 400, rowH: 40, colW: 100 };

/** CPU time of this test process, in ms: what the work costs, not how long a busy machine kept it waiting. */
const cpuMs = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };

test('the part names the contract and exports the classes', () => {
  assert.equal(typeof S.Sequence, 'function');
  assert.equal(typeof S.SequenceModel, 'function');
  assert.equal(S.SEQUENCE_PART, 'sequence');
});

test('participants not given come from the events in first-seen order; events are in time order, ties by input order', () => {
  const m = mk();
  assert.deepEqual(m.lifelines().map((l) => l.id), ['api', 'db', 'ui']);                 // e2 first in the input: api, db; then ui
  assert.deepEqual(m.sorted.map((e) => e.id), ['e1', 'e2', 'e3', 'e4', 'e5']);            // e3 and e4 tie at 30: input order
  const g = mk({ participants: [{ id: 'ui', label: 'UI' }, { id: 'api', label: 'API' }, { id: 'db', label: 'DB' }] });
  assert.deepEqual(g.lifelines().map((l) => l.label), ['UI', 'API', 'DB']);
});

test('an unknown participant is added and a time that cannot be read goes last and is listed', () => {
  const m = mk({ participants: [{ id: 'ui' }, { id: 'api' }], events: EV().concat([{ id: 'x', from: 'api', to: 'ghost', at: 'not a time', label: 'x' }]) });
  assert.ok(m.lifelines().some((l) => l.id === 'ghost'));
  assert.equal(m.sorted[m.sorted.length - 1].id, 'x');
  assert.ok(m.problems.some((p) => p.id === 'x' && /time/.test(p.problem)));
  assert.ok(m.problems.some((p) => /ghost/.test(p.problem)));
});

test('a status gives the line style and the end; the kind gives the head; a self event is a loop', () => {
  const L = mk().layout(W), by = (id) => L.rows.find((r) => r.id === id);
  assert.equal(by('e3').line, 'dashed'); assert.equal(by('e3').end, 'cross'); assert.equal(by('e3').tone, 'bad');
  assert.equal(by('e5').line, 'dotted'); assert.equal(by('e5').end, 'arrow'); assert.equal(by('e5').glyph, 'open');
  assert.equal(by('e1').line, 'solid'); assert.equal(by('e1').glyph, 'arrow');
  assert.equal(by('e4').self, true); assert.equal(by('e1').self, false);
  assert.equal(by('e2').fromX < by('e2').toX, true);                                      // api to db: to the right
  assert.equal(by('e3').fromX > by('e3').toX, true);                                      // db to api: to the left
});

test('the ordinal axis is equal steps; the time axis is proportional and two events never overlap', () => {
  const o = mk({ events: [{ id: 'a', from: 'p', to: 'q', at: 0, label: 'a' }, { id: 'b', from: 'p', to: 'q', at: 1, label: 'b' }, { id: 'c', from: 'p', to: 'q', at: 100, label: 'c' }] });
  assert.deepEqual(o.layout(W).rows.map((r) => r.y), [0, 40, 80]);
  o.setAxis('time');
  const ys = o.layout(W).rows.map((r) => r.y);
  assert.ok(ys[1] - ys[0] >= 40 - 1e-9, 'a minimum gap of one row');
  assert.ok(ys[2] > ys[1]);
  const close = mk({ events: [{ id: 'a', from: 'p', to: 'q', at: 0, label: 'a' }, { id: 'b', from: 'p', to: 'q', at: 0.001, label: 'b' }, { id: 'c', from: 'p', to: 'q', at: 1000, label: 'c' }], axis: 'time' });
  const L = close.layout(W);
  assert.equal(L.rows[1].y - L.rows[0].y, 40);
  assert.equal(L.rows[1].broken, true, 'the axis says it was pushed');
  assert.ok(L.ticks.length > 0 && L.ticks.every((t) => t.t !== undefined));
  assert.ok(mk().layout(W).ticks.every((t) => t.n !== undefined), 'ordinal ticks are step numbers');
});

test('a folded group is one lifeline; its inner events become self events counted in a badge', () => {
  const parts = [{ id: 'ui', label: 'UI' }, { id: 'a1', label: 'Agent 1', group: 'agents' }, { id: 'a2', label: 'Agent 2', group: 'agents' }];
  const events = [{ id: '1', from: 'ui', to: 'a1', at: 1, label: 'go' }, { id: '2', from: 'a1', to: 'a2', at: 2, label: 'inner' }, { id: '3', from: 'a2', to: 'ui', at: 3, label: 'done' }];
  const open = new SequenceModel({ participants: parts, events: events });
  assert.equal(open.lifelines().length, 3);
  const folded = new SequenceModel({ participants: parts, events: events, groups: 'folded' });
  const ll = folded.lifelines();
  assert.deepEqual(ll.map((l) => l.id), ['ui', 'group:agents']);
  assert.equal(ll[1].badge, 1);
  assert.equal(folded.layout(W).rows.find((r) => r.id === '2').self, true);
  assert.equal(open.layout(W).rows.find((r) => r.id === '2').self, false);
  assert.equal(open.foldGroup('agents', true), true);
  assert.equal(open.lifelines().length, 2);
  assert.equal(open.foldGroup('agents', true), false, 'no change');
  open.foldGroup('agents', false);
  assert.equal(open.lifelines().length, 3);
});

test('activation bars come from the kinds the host marks, never from words', () => {
  const m = mk(), L = m.layout(W);
  assert.ok(L.activations.length >= 1);
  const none = mk({ kinds: {} });
  assert.equal(none.layout(W).activations.length, 0);
});

test('step walks in time order and stays at the ends; the next critical wraps', () => {
  const m = mk({ critical: ['e5', 'e2'] });
  assert.equal(m.step(null, 1), 'e1'); assert.equal(m.step(null, -1), 'e5');
  assert.equal(m.step('e1', 1), 'e2'); assert.equal(m.step('e1', -1), 'e1'); assert.equal(m.step('e5', 1), 'e5');
  assert.equal(m.nextCritical(null), 'e2'); assert.equal(m.nextCritical('e2'), 'e5'); assert.equal(m.nextCritical('e5'), 'e2');
});

test('the table lists every event, the critical ones first, with the words of kind and status', () => {
  const t = mk({ critical: ['e5'] }).table();
  assert.deepEqual(t.head, ['At', 'From', 'To', 'Kind', 'Status', 'Label']);
  assert.equal(t.rows.length, 5); assert.equal(t.ids[0], 'e5'); assert.deepEqual(t.rows[1].slice(0, 6), [10, 'ui', 'api', 'Call', '', 'ask']);
  assert.equal(mk().table().ids[0], 'e1');
  assert.equal(mk().table().rows.find((r) => r[5] === 'rows')[4], 'Denied');
});

test('a restricted label stays restricted in the table and reads its words in the name', () => {
  const v = restrictedValue ? restrictedValue('audit') : { $masked: true, reason: 'audit' };
  const m = mk({ events: [{ id: 'r', from: 'a', to: 'b', at: 1, label: v }] });
  assert.equal(m.table().rows[0][5], v);
  assert.match(m.name('r', '1'), /Restricted/);
});

test('transactions add, merge and remove; selection is kept in the model', () => {
  const m = mk();
  const r = m.applyTransaction({ add: [{ id: 'n', from: 'ui', to: 'db', at: 50, label: 'late one' }], update: [{ id: 'e1', label: 'ask again', status: 'late' }], remove: ['e4'] });
  assert.deepEqual(r, { added: 1, updated: 1, removed: 1 });
  assert.equal(m.sorted.length, 5); assert.equal(m.sorted[m.sorted.length - 1].id, 'n');
  assert.equal(m.event('e1').label, 'ask again'); assert.equal(m.event('e1').from, 'ui', 'an update merges');
  assert.equal(m.select('n'), 'n'); assert.equal(m.layout(W).rows.some((r2) => r2.selected), true);
  assert.equal(m.select('nope'), null);
});

test('the window of 20,000 events by 500 participants stays within three screens of rows and a screenful of lifelines', () => {
  const parts = [], events = [];
  for (let i = 0; i < 500; i++) { parts.push({ id: 'p' + i, label: 'P' + i }); }
  for (let i = 0; i < 20000; i++) { events.push({ id: 'e' + i, from: 'p' + (i % 500), to: 'p' + ((i * 7 + 3) % 500), at: i, label: 'm' + i }); }
  const t0 = cpuMs(), m = new SequenceModel({ participants: parts, events: events });
  const view = { top: 200000, height: 400, rowH: 40, colW: 100, left: 20000, width: 800 }, L = m.layout(view);
  assert.ok(L.rows.length <= 3 * Math.ceil(view.height / view.rowH), 'rows in the window: ' + L.rows.length);
  assert.ok(L.lifelines.length <= 14, 'lifelines in the window: ' + L.lifelines.length);
  assert.ok(L.activations.length < 50);
  assert.equal(m.height(40), 800000);
  m.setAxis('time');
  assert.ok(m.layout(view).rows.length <= 3 * Math.ceil(view.height / view.rowH));
  assert.ok(cpuMs() - t0 < 8000, 'built and laid out in a few seconds');
});

test('zoom changes the row scale within bounds and reset restores it', () => {
  const m = mk();
  m.zoom(2); assert.equal(m.layout(W).rows[1].y, 80);
  for (let i = 0; i < 10; i++) { m.zoom(10); } assert.equal(m.scale, 8);
  for (let i = 0; i < 10; i++) { m.zoom(0.01); } assert.equal(m.scale, 0.4);
  m.reset(); assert.equal(m.scale, 1);
});
