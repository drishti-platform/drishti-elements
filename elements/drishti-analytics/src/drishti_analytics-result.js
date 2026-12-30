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
/* An answer as one Arrow IPC stream (FD-2b section 5), written in the worker by the vendored Arrow JS (the one browser writer): the schema with the
   `drishti.answer` metadata, the dictionaries (each holding only the words its rows use), one record batch per 65 536 rows, the end of the stream; no
   body compression. The stream's ArrayBuffer is what the worker transfers to the page, which reads it with drishti-data-core's one reader into a
   ColumnTable. Columns arrive as typed arrays already copied out of the kernel's memory; nothing here walks a number. */

/** Rows of one record batch. */
export const BATCH_ROWS = 65536;

/** @private an Arrow-layout bitmap and its null count from presence (1 or 0 a row), or nothing when every row is present */
function bitmap(present) {
  if (!present) { return { bits: null, nulls: 0 }; }
  const bits = new Uint8Array((present.length + 7) >> 3);
  let nulls = 0;
  present.forEach((v, i) => { if (v) { bits[i >> 3] |= 1 << (i & 7); } else { nulls++; } });      /* bits */
  return { bits: nulls ? bits : null, nulls: nulls };
}

/** @private codes over a whole dictionary to codes over the words present (the answer's own dictionary) and their presence */
function ownDictionary(c) {
  const map = new Int32Array(c.words.length + 1).fill(-1), words = [], codes = new Int32Array(c.codes.length), present = new Uint8Array(c.codes.length);
  let nulls = 0;
  c.codes.forEach((k, i) => {                                                           /* words */
    if (k === c.nullCode) { nulls++; return; }
    if (map[k] < 0) { map[k] = words.length; words.push(c.kind === 'bool' ? c.words[k] : String(c.words[k])); }
    codes[i] = map[k]; present[i] = 1;
  });
  return { words: words, codes: codes, present: nulls ? present : null };
}

/** @private the Arrow type and the per-batch Data maker of one answer column */
function arrowColumn(A, c) {
  if (c.kind === 'f64' || c.kind === 'i64') {
    const type = c.kind === 'f64' ? new A.Float64() : new A.Int64(), bm = bitmap(c.present);
    return { type: type, nullable: !!bm.bits, data: (from, n) => A.makeData({ type: type, length: n, data: c.values.subarray(from, from + n), nullBitmap: bm.bits ? sliceBits(bm.bits, from, n) : null }) };
  }
  if (c.kind === 'text') {
    const d = ownDictionary(c), dict = A.vectorFromArray(d.words, new A.Utf8()), type = new A.Dictionary(new A.Utf8(), new A.Int32()), bm = bitmap(d.present);
    return { type: type, nullable: !!bm.bits, data: (from, n) => A.makeData({ type: type, length: n, data: d.codes.subarray(from, from + n), dictionary: dict, nullBitmap: bm.bits ? sliceBits(bm.bits, from, n) : null }) };
  }
  if (c.kind === 'bool') {
    const d = ownDictionary(c), vec = A.vectorFromArray(Array.from(d.codes, (k, i) => (d.present && !d.present[i] ? null : d.words[k])), new A.Bool());     /* shape */
    return { type: new A.Bool(), nullable: !!d.present, data: (from, n) => vec.slice(from, from + n).data[0] };
  }
  if (c.kind === 'list') {
    const type = new A.FixedSizeList(c.width, new A.Field('item', new A.Float64(), false));
    return { type: type, nullable: false, data: (from, n) => A.makeData({ type: type, length: n, nullCount: 0,
      child: A.makeData({ type: new A.Float64(), length: n * c.width, data: c.values.subarray(from * c.width, (from + n) * c.width) }) }) };
  }
  const vec = A.vectorFromArray(c.values.map((v) => (v === null || v === undefined ? null : typeof v === 'string' ? v : String(v))), new A.Utf8());     /* shape: a passive column's cells, as text */
  return { type: new A.Utf8(), nullable: true, data: (from, n) => vec.slice(from, from + n).data[0] };
}

/** @private bits from..from+n of a bitmap, starting at bit 0 */
function sliceBits(bits, from, n) {
  if ((from & 7) === 0) { return bits.subarray(from >> 3, (from + n + 7) >> 3); }
  const out = new Uint8Array((n + 7) >> 3);
  for (let i = 0; i < n; i++) { const k = from + i; if ((bits[k >> 3] >> (k & 7)) & 1) { out[i >> 3] |= 1 << (i & 7); } }   /* bits */
  return out;
}

/**
 * Writes an answer as an Arrow IPC stream.
 * @param {Object} A Arrow JS
 * @param {{columns: Object[], rows: number}} answer the executor's answer
 * @param {Object} meta the `drishti.answer` metadata
 * @returns {ArrayBuffer} the stream's bytes (transferable)
 */
export function writeAnswer(A, answer, meta) {
  const cols = answer.columns.map((c) => Object.assign({ name: c.name }, arrowColumn(A, c)));          /* plan */
  const schema = new A.Schema(cols.map((c) => new A.Field(c.name, c.type, c.nullable)), new Map([['drishti.answer', JSON.stringify(meta)]]));     /* plan */
  const n = answer.rows, batches = [];
  for (let from = 0; from < n || (n === 0 && from === 0); from += BATCH_ROWS) {          /* shape: one batch per 65 536 rows */
    const k = Math.min(BATCH_ROWS, n - from);
    const struct = A.makeData({ type: new A.Struct(schema.fields), length: k, nullCount: 0, children: cols.map((c) => c.data(from, k)) });     /* plan */
    batches.push(new A.RecordBatch(schema, struct));
    if (n === 0) { break; }
  }
  const bytes = A.tableToIPC(new A.Table(schema, batches), 'stream');
  return bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength ? bytes.buffer : bytes.slice().buffer;
}
