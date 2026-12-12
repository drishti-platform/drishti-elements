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
/* The fill handle's model (no page): series of numbers and dates, copies, four directions, Ctrl+D and Ctrl+R, cells skipped and said, validation
   per cell, one undo step, the drag's direction. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../elements/drishti-grid-model/src/drishti_index.js';
import * as F from '../../elements/drishti-grid-fill/src/drishti_index.js';

const COLS = [{ field: 'id' }, { field: 'qty', type: 'number', editable: true, min: 0 }, { field: 'qty2', type: 'number', editable: true }, { field: 'day', type: 'date', editable: true },
  { field: 'desk', editable: true }, { field: 'mtm', type: 'number' }];
const rows = () => Array.from({ length: 8 }, (x, i) => ({ id: 'R' + i, qty: i < 2 ? i + 1 : 0, qty2: 5, day: i < 1 ? '2026-11-30' : '2026-01-01', desk: i === 0 ? 'A' : i === 1 ? 'B' : 'x', mtm: i }));
const grid = () => G.createGridModel({ columns: COLS, rows: rows(), getRowId: (r) => r.id });
const col = (g, c, n) => Array.from({ length: n }, (x, r) => g.cellValue(r, c));

test('series: numbers by their step, one number copied, dates by days, text repeated, a masked cell never copied', () => {
  assert.deepEqual(F.series([1, 2], 3), { kind: 'number', values: [3, 4, 5] });
  assert.deepEqual(F.series([10, 7], 2).values, [4, 1]);
  assert.deepEqual(F.series([5], 2), { kind: 'copy', values: [5, 5] });
  assert.deepEqual(F.series(['2026-11-30'], 3), { kind: 'date', values: ['2026-12-01', '2026-12-02', '2026-12-03'] });
  assert.deepEqual(F.series(['2026-01-01', '2026-01-08'], 2).values, ['2026-01-15', '2026-01-22']);
  assert.deepEqual(F.series(['A', 'B'], 5).values, ['A', 'B', 'A', 'B', 'A']);
  assert.deepEqual(F.series([{ $masked: true }, 3], 3).values, [null, 3, null]);
  assert.deepEqual(F.series([0.1, 0.2], 1).values, [0.3]);
});

test('fill down: 1, 2 gives 3, 4, 5; dates step by day; one undo step restores all', async () => {
  const g = grid();
  const res = await F.fillRange(g, { r1: 0, r2: 1, c1: 1, c2: 1 }, 'down', 3);
  assert.equal(res.filled, 3);
  assert.deepEqual(col(g, 1, 6), [1, 2, 3, 4, 5, 0]);
  const d = await F.fillRange(g, { r1: 0, r2: 0, c1: 3, c2: 3 }, 'down', 2);
  assert.deepEqual(col(g, 3, 3), ['2026-11-30', '2026-12-01', '2026-12-02']);
  await g.editing.undo();
  assert.equal(g.cellValue(1, 3), '2026-01-01'); assert.equal(g.cellValue(2, 1), 3);       // only the date fill is undone
  await g.editing.undo();
  assert.deepEqual(col(g, 1, 4), [1, 2, 0, 0]);
});

test('fill up, right and left', async () => {
  const g = grid();
  await F.fillRange(g, { r1: 2, r2: 3, c1: 1, c2: 1 }, 'up', 2);      // 0, 0 up: step 0
  assert.deepEqual(col(g, 1, 4), [0, 0, 0, 0]);
  const h = grid();
  h.editing.commit && await h.editing.commit([{ r: 4, c: 1, value: 1 }, { r: 4, c: 2, value: 2 }]);
  await F.fillRange(h, { r1: 4, r2: 4, c1: 1, c2: 2 }, 'left', 1);   // left of 1, 2: 0
  assert.equal(h.cellValue(4, 0), 'R4');                                // id is not editable: skipped, never written
});

test('Ctrl+D and Ctrl+R copy the first row or column through the range; a read-only cell is skipped and counted', async () => {
  const g = grid();
  const res = await F.fillCopy(g, { r1: 0, r2: 3, c1: 4, c2: 4 }, 'down');
  assert.deepEqual(col(g, 4, 4), ['A', 'A', 'A', 'A']); assert.equal(res.filled, 3);
  const r2 = await F.fillCopy(g, { r1: 2, r2: 2, c1: 1, c2: 5 }, 'right');
  assert.equal(r2.skipped, 1);                                           // mtm is read only
  assert.equal(g.cellValue(2, 5), 2);
  assert.equal(g.cellValue(2, 2), g.cellValue(2, 1));
});

test('validation applies per cell: a value under min is refused and listed, the others land', async () => {
  const g = grid();
  const res = await F.fillRange(g, { r1: 0, r2: 1, c1: 1, c2: 1 }, 'up', 3);   // 1, 2 upward: 0, -1, -2
  assert.equal(res.filled, 0);                                              // nothing above row 0
  const h = grid();
  await h.editing.commit([{ r: 2, c: 1, value: 2 }, { r: 3, c: 1, value: 1 }, { r: 4, c: 1, value: 9 }]);
  const r = await F.fillRange(h, { r1: 2, r2: 3, c1: 1, c2: 1 }, 'down', 2);    // 2, 1 down: 0, -1
  assert.equal(r.filled, 1); assert.equal(r.problems.length, 1); assert.match(r.problems[0].message, /at least 0/);
});

test('a drag from a range leads down, up, left or right by the cells passed; inside it leads nowhere', () => {
  const g = { r1: 2, r2: 3, c1: 1, c2: 2 };
  assert.deepEqual(F.dragTarget(g, 6, 1), { dir: 'down', count: 3 });
  assert.deepEqual(F.dragTarget(g, 0, 2), { dir: 'up', count: 2 });
  assert.deepEqual(F.dragTarget(g, 3, 4), { dir: 'right', count: 2 });
  assert.deepEqual(F.dragTarget(g, 2, 0), { dir: 'left', count: 1 });
  assert.equal(F.dragTarget(g, 3, 2), null);
  assert.equal(F.dragTarget(g, 6, 5), null);
});
