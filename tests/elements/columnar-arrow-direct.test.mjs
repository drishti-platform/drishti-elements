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

/** What the general reader makes of these batches: each through readColumn and vectorOfColumn, then concatVectors. */
function generalOf(schema, batches) {
  const out = {};
  schema.fields.forEach((f, i) => {
    const parts = batches.map((b) => D.vectorOfColumn(D.readColumn(b.getChildAt(i), f, Arrow), b.numRows));
    out[f.name] = D.concatVectors(parts);
  });
  return out;
}

/** What the general reader makes of the same stream. */
function general(bytes) { const t = Arrow.tableFromIPC(bytes); return generalOf(t.schema, t.batches); }

const same = (a, b) => (Number.isNaN(a) && Number.isNaN(b)) || Object.is(a, b) || a === b;

/** Every cell read with get, first to last and last to first, before anything a kernel reads (isNull, data, nulls, codes): each equals the
    general reader's, and a column read from its batches (pieced) is still not joined. names: the columns that must be pieced. */
function assertLazyReads(table, ref, names) {
  (names || []).forEach((name) => assert.ok(table.vector(name).pc, name + ': read from its batches, not joined'));
  Object.keys(ref).forEach((name) => {
    const v = table.vector(name), w = ref[name], pieced = !!v.pc;
    for (let i = 0; i < w.length; i++) { assert.ok(same(v.get(i), w.get(i)), name + ' row ' + i + ' (first to last): ' + v.get(i) + ' against ' + w.get(i)); }
    for (let i = w.length - 1; i >= 0; i--) { assert.ok(same(v.get(i), w.get(i)), name + ' row ' + i + ' (last to first): ' + v.get(i) + ' against ' + w.get(i)); }
    assert.equal(!!v.pc, pieced, name + ': reading cells joins nothing');
  });
}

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
    const bytes = ipc(columns(n, n + batch), n, batch), t = await D.streamTable(bytes, { Arrow: Arrow }), ref = general(bytes);
    assertLazyReads(t, ref, n > batch ? ['f64', 'f64dense', 'ids', 'day'] : []);
    assertSameTable(t, ref);
  }
});

test('a table handed out early keeps its own words and rows while later batches add more; the final table is every row', async () => {
  const n = 2000, bytes = ipc(columns(n, 7), n, 250), seen = [];
  const t = await D.streamTable(bytes, { Arrow: Arrow, onTable: (table) => seen.push({ table: table, rows: table.length, words: table.vector('ids').dict.length }) });
  assert.ok(seen.length >= 3);
  seen.forEach((s) => { assert.equal(s.table.length, s.rows); assert.equal(s.table.vector('ids').dict.length, s.words, 'an earlier table\'s dictionary does not grow'); });
  const ref = general(bytes);
  assertLazyReads(t, ref, ['f64', 'ids']);
  assertSameTable(t, ref);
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
  assert.ok(fr.value('pnl', 0) instanceof Float64Array && fr.value('pnl', 2) === null, 'the DataFrame\'s row of the list is the same view');
  assert.deepEqual(Array.from(fr.value('pnl', 250)), Array.from(v.get(250)));
});

test('arrowSource answers a list column in one shape on both paths: the query kernels and the row source give each row a Float64Array view', async () => {
  const p = pnl(300, 64, 100), fr = D.fromArrow(p.bytes, Arrow), s = D.arrowSource(fr);
  const kernel = await s.getRows({ startRow: 0, endRow: 300, sortModel: [{ colId: 'position_id', sort: 'asc' }] });
  const rows = await s.getRows({ startRow: 0, endRow: 300, quickFilter: 'POS-', sortModel: [{ colId: 'position_id', sort: 'asc' }] });  // a list is not queryable: the row source
  assert.equal(kernel.rowCount, 300);
  assert.equal(rows.rowCount, 300);
  [kernel, rows].forEach((a, k) => {
    const byId = new Map(a.rows.map((r) => [r.position_id, r.pnl]));
    assert.equal(byId.get('POS-2'), null, 'path ' + k + ': a null row is null');
    [0, 4, 250].forEach((i) => {
      const row = byId.get('POS-' + i);
      assert.ok(row instanceof Float64Array && row.length === 64, 'path ' + k + ': row ' + i + ' is a Float64Array view');
    });
    assert.deepEqual(Array.from(byId.get('POS-250')), Array.from(p.flat.subarray(250 * 64, 251 * 64)));
    assert.ok(Number.isNaN(byId.get('POS-4')[1]), 'path ' + k + ': a null number inside a row is NaN');
  });
});

test('a half-float list is not read as numbers from its bits: it stays the general reader\'s', () => {
  const half = new Arrow.FixedSizeList(2, new Arrow.Field('item', new Arrow.Float16(), true));
  const child = Arrow.makeData({ type: new Arrow.Float16(), length: 4, nullCount: 0, data: new Uint16Array([0x3c00, 0x4000, 0x4200, 0x4400]) });   // 1, 2, 3, 4
  const vec = new Arrow.Vector([Arrow.makeData({ type: half, length: 2, nullCount: 0, child: child })]), f = new Arrow.Field('h', half, true);
  const col = D.readColumn(vec, f, Arrow);
  assert.equal(col.vector, undefined, 'no list vector over the bits');
  assert.ok(!(col.get(0) instanceof Uint16Array) && !(col.get(0) instanceof Float64Array));
  const t = new D.TableStream({ Arrow: Arrow });
  t.add(new Arrow.Table({ h: vec }).batches[0]);
  assert.notEqual(t.table().vector('h').kind, 'list');
});

/** A stream of one dictionary column, written batch by batch: each batch {keys, dict} (keys index dict; null: a null row). The writer sends
    the first dictionary whole, a dictionary that extends the one before (shares its first chunk) as a delta, any other as a replacement. */
function dictStream(chunks) {
  const dt = new Arrow.Dictionary(new Arrow.Utf8(), new Arrow.Int32(), 0), schema = new Arrow.Schema([new Arrow.Field('book', dt, true)]);
  const w = new Arrow.RecordBatchStreamWriter();
  chunks.forEach(({ keys, dict }) => {
    const nulls = keys.filter((k) => k === null).length;
    const valid = Uint8Array.from({ length: Math.ceil(keys.length / 8) }, (_, b) => keys.slice(b * 8, b * 8 + 8).reduce((m, k, j) => m | (k === null ? 0 : 1 << j), 0));
    const col = Arrow.makeData({ type: dt, length: keys.length, nullCount: nulls, nullBitmap: nulls ? valid : null, data: Int32Array.from(keys, (k) => (k === null ? 0 : k)), dictionary: dict });
    w.write(new Arrow.RecordBatch(schema, Arrow.makeData({ type: new Arrow.Struct(schema.fields), length: keys.length, nullCount: 0, children: [col] })));
  });
  w.finish();
  return w.toUint8Array(true);
}

test('a dictionary delta and a dictionary replacement read cell for cell like the general reader, words in order of first appearance', async () => {
  const d1 = Arrow.vectorFromArray(['A', 'B'], new Arrow.Utf8()), d2 = d1.concat(Arrow.vectorFromArray(['C'], new Arrow.Utf8()));
  const d3 = Arrow.vectorFromArray(['C', 'A', 'D'], new Arrow.Utf8());
  const bytes = dictStream([{ keys: [0, 1, null, 1, 0], dict: d1 }, { keys: [2, 0, 2, null, 1], dict: d2 }, { keys: [0, 1, 2, 1], dict: d3 }]);
  const t = await D.streamTable(bytes, { Arrow: Arrow }), ref = general(bytes), v = t.vector('book');
  assert.equal(ref.book.length, 14);
  assertLazyReads(t, ref, ['book']);
  assert.deepEqual(Array.from({ length: 14 }, (_, i) => v.get(i)), ['A', 'B', null, 'B', 'A', 'C', 'A', 'C', null, 'B', 'C', 'A', 'D', 'A']);
  assertSameTable(t, ref);
  assert.deepEqual(v.dict, ['A', 'B', 'C', 'D']);
});

test('sliced batches (an offset into their buffers) read like the general reader, a list column included', () => {
  const n = 1000, b = Arrow.tableFromArrays(columns(n, 5)).batches[0], parts = [b.slice(0, 300), b.slice(300, 701), b.slice(701, n)];
  const s = new D.TableStream({ Arrow: Arrow });
  parts.forEach((x) => s.add(x));
  const t = s.table(), ref = generalOf(b.schema, parts);
  assertLazyReads(t, ref, ['f64', 'f64dense', 'ids']);
  assertSameTable(t, ref);
  const p = pnl(200, 16, 200), lb = Arrow.tableFromIPC(p.bytes).batches[0], lists = new D.TableStream({ Arrow: Arrow });
  [lb.slice(0, 3), lb.slice(3, 120), lb.slice(120, 200)].forEach((x) => lists.add(x));
  const v = lists.table().vector('pnl');
  assert.equal(v.kind, 'list');
  assert.equal(v.get(2), null);
  assert.ok(Number.isNaN(v.get(4)[1]) && v.get(4)[0] === p.flat[4 * 16]);
  [0, 3, 119, 120, 199].forEach((i) => assert.deepEqual(Array.from(v.get(i)), Array.from(p.flat.subarray(i * 16, (i + 1) * 16)), 'row ' + i));
});

test('a stream with a schema and no batches is a table of its columns with no rows', async () => {
  const schema = Arrow.tableFromArrays(columns(10, 1)).schema;
  const t = await D.streamTable(Arrow.tableToIPC(new Arrow.Table(schema, []), 'stream'), { Arrow: Arrow });
  assert.equal(t.length, 0);
  assert.deepEqual(t.names, schema.fields.map((f) => f.name));
  t.names.forEach((name) => assert.equal(t.vector(name).length, 0, name));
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
