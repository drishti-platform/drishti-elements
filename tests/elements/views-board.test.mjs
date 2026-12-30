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
/* The board model under Node: bucketing, the host's order, the "Other" column and a hidden Other, counts (the host's wins; never a sum of a
   partial set as the total), the cards a transaction moves. The drawn form is tested in test_views_board_browser.py. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoardModel, OTHER } from '../../elements/drishti-views-board/src/drishti_board-model.js';

const rows = [
  { id: 1, status: 'todo', team: 'a', t: 'one' }, { id: 2, status: 'doing', team: 'a', t: 'two' }, { id: 3, status: 'todo', team: 'b', t: 'three' },
  { id: 4, status: 'weird', team: 'b', t: 'four' }, { id: 5, status: { $masked: true, reason: 'desk' }, team: 'a', t: 'five' }
];
const cols = { field: 'status', order: ['todo', 'doing', 'done'], labels: { todo: 'To do' } };

/** CPU time of this test process, in ms: what the work costs, not how long a busy machine kept it waiting. */
const cpuMs = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };

test('rows bucket into the host\'s columns in the host\'s order; an unlisted or restricted value goes to Other', () => {
  const m = new BoardModel({ rows, columns: cols });
  assert.deepEqual(m.columns().map((c) => c.value), ['todo', 'doing', 'done', OTHER]);
  assert.equal(m.columns()[0].label, 'To do');
  assert.deepEqual(m.ids('', 'todo'), ['1', '3']);
  assert.deepEqual(m.ids('', 'done'), []);
  assert.deepEqual(m.ids('', OTHER), ['4', '5']);
});

test('other: hide leaves the rows out and counts them', () => {
  const m = new BoardModel({ rows, columns: Object.assign({}, cols, { other: 'hide' }) });
  assert.deepEqual(m.columns().map((c) => c.value), ['todo', 'doing', 'done']);
  assert.equal(m.leftOut, 2);
});

test('lanes: the host\'s order first, the others as met; a cell is lane and column', () => {
  const m = new BoardModel({ rows, columns: cols, lanes: { field: 'team', order: ['b'] } });
  assert.deepEqual(m.lanes().map((l) => l.value), ['b', 'a']);
  assert.deepEqual(m.ids('a', 'todo'), ['1']);
  assert.deepEqual(m.ids('b', 'todo'), ['3']);
});

test('counts: the host\'s number wins over the cards held; without it the cards held and not a host count', () => {
  const m = new BoardModel({ rows, columns: cols });
  assert.deepEqual(m.count('todo'), { n: 2, host: false, held: 2 });
  m.setCounts({ todo: 40 });
  assert.deepEqual(m.count('todo'), { n: 40, host: true, held: 2 });
  assert.equal(m.count('doing').host, false);
  m.setCounts((c) => (c === 'doing' ? 9 : undefined));
  assert.deepEqual(m.count('doing'), { n: 9, host: true, held: 1 });
  const l = new BoardModel({ rows, columns: cols, lanes: { field: 'team' }, counts: { a: { todo: 5, doing: 6 }, b: { todo: 7 } } });
  assert.equal(l.count('todo', 'a').n, 5);
  assert.equal(l.count('todo').n, 12);                                 // every lane gave one: their sum is the host's own numbers
  assert.equal(l.count('doing').host, false);                          // lane b gave none: no total is invented
});

test('a transaction that changes a card\'s column answers the move; the model holds the new place', () => {
  const m = new BoardModel({ rows, columns: cols });
  const moved = m.applyTransaction({ update: [{ id: 1, status: 'doing' }], add: [{ id: 6, status: 'done', t: 'six' }], remove: [3] });
  assert.deepEqual(moved.map((x) => [x.id, x.from.column, x.to.column]), [['1', 'todo', 'doing']]);
  assert.deepEqual(m.ids('', 'doing'), ['1', '2']);
  assert.deepEqual(m.ids('', 'todo'), []);
  assert.equal(m.size, 5);
});

test('10,000 cards bucket quickly and the table lists every one', () => {
  const many = []; for (let i = 0; i < 10000; i++) { many.push({ id: i, status: ['todo', 'doing', 'done'][i % 3], t: 'c' + i }); }
  const m = new BoardModel({ rows: many, columns: cols }), t0 = cpuMs();
  assert.equal(m.ids('', 'todo').length, 3334);
  assert.equal(m.table((r) => [r.t]).length, 10000);
  assert.ok(cpuMs() - t0 < 2000);
});
