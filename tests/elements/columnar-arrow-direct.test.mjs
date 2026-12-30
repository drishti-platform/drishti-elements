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
/* Arrow stays columnar (S15, transport BM-0 findings 2 and 3). A stream's columns are read straight from the batch buffers: the table equals, cell
   for cell, kind for kind and word order for word order, what the general reader (readColumn, vectorOfColumn, concatVectors) makes, nulls and NaN
   included; a dictionary column is codes into one dictionary, never a word per row; a fixed-size list of floats is a list vector whose rows are views on the child
   buffer, never words. The light timing at the end is reported, never a gate (speed-tests-not-blocking). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as D from '../../elements/drishti-data-core/src/drishti_index.js';
import { readColumn } from '../../elements/drishti-data-core/src/drishti_arrow.js';
import { vectorOfColumn } from '../../elements/drishti-data-core/src/drishti_vectors.js';

const Arrow = createRequire(import.meta.url)('../../vendor/apache-arrow/21.2.0/Arrow.es2015.min.js');

/** A seeded random in [0, 1). */
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

/** n rows of every type a stream carries, with nulls, NaN, an empty word, non-ASCII words, all-null columns, a dictionary null in its first
    batches and 64-bit integers. */
function columns(n, seed) {
  const r = rng(seed), words = ['Rates', 'Credit', '', 'Équités', 'FX', 'Δ-hedge'];
  const pick = (nulls) => Array.from({ length: n }, () => (r() < nulls ? null : words[Math.floor(r() * words.length)]));
  return {
    f64: Arrow.vectorFromArray(Array.from({ length: n }, (_, i) => (i % 7 === 3 ? null : i % 11 === 5 ? NaN : r() * 1e6 - 5e5)), new Arrow.Float64()),
    f64dense: Float64Array.from({ length: n }, () => r()),
    i32: Arrow.vectorFromArray(Array.from({ length: n }, (_, i) => (i % 9 === 0 ? null : Math.floor(r() * 2000) - 1000)), new Arrow.Int32()),
    i64: Arrow.vectorFromArray(Array.from({ length: n }, (_, i) => (i % 13 === 0 ? null : BigInt(Math.floor(r() * 1e12)))), new Arrow.Int64()),
    big: Arrow.vectorFromArray(Array.from({ length: n }, (_, i) => (i % 5 === 0 ? null : i === n - 2 ? 2n ** 60n : BigInt(i))), new Arrow.Int64()),
    dict: Arrow.vectorFromArray(pick(0.1), new Arrow.Dictionary(new Arrow.Utf8(), new Arrow.Int32())),
    plain: Arrow.vectorFromArray(pick(0.2), new Arrow.Utf8()),
    ids: Arrow.vectorFromArray(Array.from({ length: n }, (_, i) => 'T' + String(i * 7919 % 100003).padStart(8, '0')), new Arrow.Utf8()),
    day: Arrow.vectorFromArray(Array.from({ length: n }, (_, i) => (i % 17 === 0 ? null : new Date(Date.UTC(2020, 0, 1) + Math.floor(r() * 900) * 86400000))), new Arrow.DateDay()),
    blank: Arrow.vectorFromArray(new Array(n).fill(null), new Arrow.Utf8()),
    blankDict: Arrow.vectorFromArray(new Array(n).fill(null), new Arrow.Dictionary(new Arrow.Utf8(), new Arrow.Int32())),
    sparseDict: Arrow.vectorFromArray(Array.from({ length: n }, (_, i) => (i < n / 2 ? null : 'late-' + (i % 3))), new Arrow.Dictionary(new Arrow.Utf8(), new Arrow.Int32())),
    flag: Arrow.vectorFromArray(Array.from({ length: n }, (_, i) => (i % 4 === 0 ? null : r() < 0.5)), new Arrow.Bool())
  };
}

/** IPC stream bytes of a table cut into batches of `batch` rows. */
function ipc(cols, n, batch) {
  const t0 = Arrow.tableFromArrays(cols);
  const parts = [];
  for (let at = 0; at < n; at += batch) { parts.push(...t0.slice(at, Math.min(n, at + batch)).batches); }
  return Arrow.tableToIPC(new Arrow.Table(t0.schema, parts), 'stream');
}

/** What the general reader makes of the same stream: each batch through readColumn and vectorOfColumn, then concatVectors. */
function general(bytes) {
  const t = Arrow.tableFromIPC(bytes), out = {};
  t.schema.fields.forEach((f, i) => {
    const parts = t.batches.map((b) => vectorOfColumn(readColumn(b.getChildAt(i), f, Arrow), b.numRows));
    out[f.name] = D.concatVectors(parts);
  });
  return out;
}

const same = (a, b) => (Number.isNaN(a) && Number.isNaN(b)) || Object.is(a, b) || a === b;

function assertSameTable(table, ref) {
  Object.keys(ref).forEach((name) => {
    const v = table.vector(name), w = ref[name];
    assert.equal(v.kind, w.kind, name + ': kind');
    assert.equal(v.length, w.length, name + ': length');
    for (let i = 0; i < w.length; i++) {
      assert.ok(same(v.get(i), w.get(i)), name + ' row ' + i + ': ' + v.get(i) + ' against ' + w.get(i));
      assert.equal(v.isNull(i), w.isNull(i), name + ' row ' + i + ': null');
    }
    if (w.kind === 'text') { assert.deepEqual(v.dict, w.dict, name + ': the words in order of first appearance'); assert.deepEqual(Array.from(v.codes), Array.from(w.codes), name + ': codes'); }
    if (w.kind === 'number') {
      assert.equal(v.data.constructor, w.data.constructor, name + ': array type');
      assert.deepEqual(v.nulls && Array.from(v.nulls), w.nulls && Array.from(w.nulls), name + ': nulls');
      for (let i = 0; i < w.length; i++) { if (!w.isNull(i)) { assert.ok(same(v.data[i], w.data[i]), name + ' data ' + i); } }
    }
  });
}

test('one batch and many: every column equals the general reader cell for cell, with its kind, its nulls, its NaN and its word order', async () => {
  for (const [n, batch] of [[700, 700], [2500, 400], [1000, 333]]) {
    const bytes = ipc(columns(n, n + batch), n, batch);
    assertSameTable(await D.streamTable(bytes, { Arrow: Arrow }), general(bytes));
  }
});

test('a table handed out early keeps its own words and rows while later batches add more; the final table is every row', async () => {
  const n = 2000, bytes = ipc(columns(n, 7), n, 250), seen = [];
  const t = await D.streamTable(bytes, { Arrow: Arrow, onTable: (table) => seen.push({ table: table, rows: table.length, words: table.vector('ids').dict.length }) });
  assert.ok(seen.length >= 3);
  seen.forEach((s) => { assert.equal(s.table.length, s.rows); assert.equal(s.table.vector('ids').dict.length, s.words, 'an earlier table\'s dictionary does not grow'); });
  assertSameTable(t, general(bytes));
});

test('a kernel joins a column once, on demand, and the values do not change', async () => {
  const n = 3000, bytes = ipc(columns(n, 11), n, 500), t = await D.streamTable(bytes, { Arrow: Arrow }), ref = general(bytes);
  const v = t.vector('f64'), before = Array.from({ length: n }, (_, i) => v.get(i));
  const key = D.sortKeyOf(v, (a, b) => a - b);
  assert.equal(key.length, n);
  assert.ok(v.data instanceof Float64Array && v.data.length === n, 'the joined array');
  before.forEach((x, i) => assert.ok(same(x, v.get(i))));
  const bits = D.columnBits(t.vector('dict'), (w) => w === 'FX'), refBits = D.columnBits(ref.dict, (w) => w === 'FX');
  assert.deepEqual(Array.from(bits.words), Array.from(refBits.words));
  assert.equal(t.vector('dict').codes.length, n);
});

test('a dictionary column stays codes into its words, in order of first appearance, across batches', async () => {
  const n = 20000, words = ['BOOK_1', 'BOOK_2', 'BOOK_3'];
  const bytes = ipc({ book: Arrow.vectorFromArray(Array.from({ length: n }, (_, i) => words[i % 3]), new Arrow.Dictionary(new Arrow.Utf8(), new Arrow.Int32())) }, n, 4096);
  const t = await D.streamTable(bytes, { Arrow: Arrow }), v = t.vector('book');
  assert.equal(v.kind, 'text');
  assert.deepEqual(v.dict, words);
  assert.ok(v.codes instanceof Int32Array && v.codes.length === n);
  assert.equal(v.get(4), 'BOOK_2');
});

/** A P&L table: ids and a fixed-size list of float64 (some rows null, one number inside null). */
function pnl(n, size, batch) {
  const r = rng(3), flat = Float64Array.from({ length: n * size }, () => (r() - 0.5) * 50000);
  const inner = new Uint8Array(Math.ceil(n * size / 8)).fill(255), at = 4 * size + 1;
  inner[at >> 3] &= ~(1 << (at & 7));                                         // row 4's second number is null: NaN in its view
  const child = Arrow.makeData({ type: new Arrow.Float64(), length: n * size, nullCount: 1, nullBitmap: inner, data: flat });
  const valid = new Uint8Array(Math.ceil(n / 8)).fill(255);
  valid[0] &= ~(1 << 2);                                                       // row 2 is null
  const list = Arrow.makeData({ type: new Arrow.FixedSizeList(size, new Arrow.Field('item', new Arrow.Float64(), true)), length: n, nullCount: 1, nullBitmap: valid, child: child });
  const ids = Arrow.vectorFromArray(Array.from({ length: n }, (_, i) => 'POS-' + i), new Arrow.Utf8());
  const t0 = new Arrow.Table({ position_id: ids, pnl: new Arrow.Vector([list]) }), parts = [];
  for (let at = 0; at < n; at += batch) { parts.push(...t0.slice(at, Math.min(n, at + batch)).batches); }
  return { bytes: Arrow.tableToIPC(new Arrow.Table(t0.schema, parts), 'stream'), flat: flat };
}
const at = (size) => 4 * size + 1;

test('a fixed-size list of floats is a list vector: each row a view of its numbers on the child buffer, no words; a null row is null', async () => {
  for (const batch of [400, 150]) {
    const n = 400, size = 509, p = pnl(n, size, batch), t = await D.streamTable(p.bytes, { Arrow: Arrow }), v = t.vector('pnl');
    assert.equal(v.kind, 'list');
    assert.equal(v.length, n);
    assert.equal(v.get(2), null);
    assert.ok(v.isNull(2) && !v.isNull(3));
    [0, 3, 149, 150, 151, 399].forEach((i) => {
      const row = v.get(i);
      assert.ok(row instanceof Float64Array && row.length === size, 'row ' + i + ' is a Float64Array of ' + size);
      assert.deepEqual(Array.from(row), Array.from(p.flat.subarray(i * size, (i + 1) * size)));
    });
    assert.ok(Number.isNaN(v.get(4)[1]) && v.get(4)[0] === p.flat[4 * size] && !Number.isNaN(p.flat[at(size)]), 'a null number inside a row is NaN');
    if (batch === 400) { assert.equal(v.get(5).buffer, v.get(6).buffer, 'the rows share one buffer: views, not copies'); }
    assert.equal(v.data.length, n * size, 'the joined numbers when a kernel asks');
    assert.equal(typeof t.value('pnl', 7), 'object');
    assert.equal(t.vector('position_id').get(7), 'POS-7');
  }
});

test('a DataFrame\'s list column becomes the same list vector in a ColumnTable (never "[…]" words)', () => {
  const p = pnl(300, 64, 100), fr = D.fromArrow(p.bytes, Arrow), t = D.ColumnTable.fromFrame(fr), v = t.vector('pnl');
  assert.equal(v.kind, 'list');
  assert.equal(v.get(2), null);
  assert.deepEqual(Array.from(v.get(250)), Array.from(p.flat.subarray(250 * 64, 251 * 64)));
  assert.equal(typeof fr.value('pnl', 0).toArray, 'function', 'the DataFrame itself is unchanged: a row of the list is an Arrow vector');
});

test('budget: 100,000 rows × 9 (dictionaries, ids, dates, numbers) read in time; reported, not a gate', async () => {
  const n = 100000, r = rng(9), dict = (p, k) => Arrow.vectorFromArray(Array.from({ length: n }, () => p + Math.floor(r() * k)), new Arrow.Dictionary(new Arrow.Utf8(), new Arrow.Int32()));
  const bytes = ipc({
    trade_id: Arrow.vectorFromArray(Array.from({ length: n }, (_, i) => 'T' + String(i).padStart(8, '0')), new Arrow.Utf8()),
    book: dict('BOOK_', 120), desk: dict('DESK_', 12), currency: dict('CCY_', 6),
    trade_date: Arrow.vectorFromArray(Array.from({ length: n }, () => new Date(Date.UTC(2024, 0, 1) + Math.floor(r() * 900) * 86400000)), new Arrow.DateDay()),
    notional: Float64Array.from({ length: n }, () => r() * 5e6), mtm: Float64Array.from({ length: n }, () => r() * 2e5),
    pv01: Float64Array.from({ length: n }, () => r() * 800), vega: Arrow.vectorFromArray(Array.from({ length: n }, (_, i) => (i % 10 ? r() * 500 : null)), new Arrow.Float64())
  }, n, 65536);
  const times = [];
  for (let k = 0; k < 5; k++) { const t0 = performance.now(); await D.streamTable(bytes, { Arrow: Arrow }); times.push(performance.now() - t0); }
  times.sort((a, b) => a - b);
  console.log('# streamTable 100K x 9: median ' + times[2].toFixed(1) + ' ms (BM-0 before: 160 ms)');
  assert.ok(times[2] < 2000, 'catastrophically slow only: ' + times[2]);
});
