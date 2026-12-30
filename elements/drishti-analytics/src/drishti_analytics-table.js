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
/* A page-held table inside its kernel instance (FD-2b section 2): made from Arrow IPC bytes or from typed arrays the page handed over by transfer.

   Column kinds: `f64` (every Arrow float and integer up to 32 bits, as float64; nulls as the Arrow validity bitmap), `i64` (64-bit integers, dates and
   timestamps: held; operations on them need kernel functions this file does not export yet, so they are refused in words), `text` (a dictionary: u32
   codes in the kernel, the words here; a missing value is the code after the last word, so a predicate over the words never lets it pass unless asked),
   `bool` (codes 0 and 1 with the words false and true, the missing value code 2), `matrix` (a fixed-size list of float64, row-major: one row per
   position, one column per scenario) and `passive` (anything else, and text with more than 1 048 576 distinct values: kept as its Arrow vector here,
   given back by row in a row answer, refused in filter, sort, group and aggregate).

   The loops in this file are over words (building a dictionary) and over validity bits; no loop reads a number of a column: numbers are copied by
   TypedArray.set into the kernel's memory. */
import { refuse } from './drishti_index.js';

/** The most distinct words a text column holds as a dictionary. */
export const MAX_WORDS = 1048576;
/** The library's default caps of a page-held table, and their ceilings (FD-2b section 8). */
export const TABLE_CAPS = Object.freeze({ rows: 1000000, mb: 256, maxRows: 4000000, maxMb: 1024, pageMb: 512, maxPageMb: 2048, resultMb: 64 });

/**
 * The caps in force: the host's within the ceilings.
 * @param {{rows: number, mb: number, pageMb: number}} [caps]
 * @returns {{rows: number, mb: number, pageMb: number, resultMb: number}}
 */
export function capsOf(caps) {
  const c = Object.assign({}, caps);
  return { rows: Math.min(c.rows || TABLE_CAPS.rows, TABLE_CAPS.maxRows), mb: Math.min(c.mb || TABLE_CAPS.mb, TABLE_CAPS.maxMb),
    pageMb: Math.min(c.pageMb || TABLE_CAPS.pageMb, TABLE_CAPS.maxPageMb), resultMb: TABLE_CAPS.resultMb };
}

/** @private an Arrow-layout bitmap of n rows from chunks (each with its own offset and bitmap, or none: every row present) */
function joinBits(parts, n) {
  if (!parts.some((p) => p.nullCount > 0)) { return null; }                         /* bits */
  const out = new Uint8Array((n + 7) >> 3);
  let at = 0;
  parts.forEach((p) => {                                                              /* bits */
    for (let i = 0; i < p.length; i++, at++) {                                        /* bits */
      const k = p.offset + i;
      if (!p.nullBitmap || p.nullCount === 0 || (p.nullBitmap[k >> 3] >> (k & 7)) & 1) { out[at >> 3] |= 1 << (at & 7); }
    }
  });
  return out;
}

/** @private presence (1 or 0 a row, u32) from a bitmap: what a row answer gathers to give its nulls back */
function presence(bits, n) {
  const out = new Uint32Array(n);
  for (let i = 0; i < n; i++) { out[i] = (bits[i >> 3] >> (i & 7)) & 1; }            /* bits */
  return out;
}

/** @private a dictionary builder */
function dictionary() {
  const words = [], codes = new Map();
  return { words: words, code(w) { let c = codes.get(w); if (c === undefined) { if (words.length >= MAX_WORDS) { return -1; } c = words.length; words.push(w); codes.set(w, c); } return c; } };
}

/** @private the bytes a column holds in JavaScript (words as two bytes a character) */
function jsBytes(col) {
  if (col.words) { let n = 0; col.words.forEach((w) => { n += 2 * String(w).length + 16; }); return n; }     /* words */
  if (col.passive) { return col.passive.byteLength || 0; }
  return 0;
}

/**
 * The kind of an Arrow field's type.
 * @param {Object} A Arrow JS
 * @param {Object} type
 * @returns {string} f64, i64, text, bool, matrix or passive
 */
export function kindOfArrow(A, type) {
  const T = A.Type;
  switch (type.typeId) {
    case T.Float: return type.precision === 0 ? 'passive' : 'f64';                   // half floats are 16-bit codes
    case T.Int: return type.bitWidth === 64 ? 'i64' : 'f64';
    case T.Date: case T.Timestamp: return 'i64';
    case T.Bool: return 'bool';
    case T.Utf8: case T.LargeUtf8: return 'text';
    case T.Dictionary: return type.dictionary && (type.dictionary.typeId === T.Utf8 || type.dictionary.typeId === T.LargeUtf8) ? 'text' : 'passive';
    case T.FixedSizeList: return type.children[0] && type.children[0].type.typeId === T.Float && type.children[0].type.precision === 2 ? 'matrix' : 'passive';
    default: return 'passive';
  }
}

/** @private one Arrow column (a chunked vector) to the kernel */
function fromArrowColumn(K, A, name, vec, field, n) {
  const kind = kindOfArrow(A, field.type), chunks = vec.data;
  if (kind === 'f64') {
    const out = new Float64Array(n);
    let at = 0;
    chunks.forEach((d) => {                                                           /* blocks */
      const v = d.values;
      out.set(v.subarray(d.offset, d.offset + d.length), at);                        // TypedArray.set converts any float or integer to float64
      at += d.length;
    });
    return numberCol(K, name, out, joinBits(chunks, n));
  }
  if (kind === 'i64') {
    const out = new BigInt64Array(n);
    let at = 0;
    chunks.forEach((d) => {                                                           /* blocks */
      const v = d.values;
      if (v instanceof BigInt64Array) { out.set(v.subarray(d.offset, d.offset + d.length), at); }
      else if (v instanceof Int32Array && d.stride === 2) { out.set(new BigInt64Array(v.buffer, v.byteOffset + 8 * d.offset, d.length), at); }
      else { for (let i = 0; i < d.length; i++) { const x = vec.get(at + i); out[at + i] = BigInt(x === null ? 0 : Math.trunc(Number(x))); } }   /* load: a held kind with no operation in this preview */
      at += d.length;
    });
    const bits = joinBits(chunks, n);
    return { name: name, kind: 'i64', rows: n, values: K.put(out), validity: bits ? K.put(bits, 5) : null, presence: bits ? K.put(presence(bits, n)) : null };
  }
  if (kind === 'text' || kind === 'bool') {
    const dict = kind === 'bool' ? { words: [false, true] } : dictionary(), codes = new Uint32Array(n);
    let at = 0, over = false;
    chunks.forEach((d) => {                                                           /* words */
      const local = d.dictionary ? Array.from({ length: d.dictionary.length }, (_, k) => dict.code(d.dictionary.get(k))) : null;    /* words */
      for (let i = 0; i < d.length; i++, at++) {                                      /* words */
        const w = vec.get(at);
        if (w === null || w === undefined) { codes[at] = 0xffffffff; continue; }
        const c = kind === 'bool' ? (w ? 1 : 0) : local ? local[d.values[d.offset + i]] : dict.code(w);
        if (c < 0) { over = true; break; }
        codes[at] = c;
      }
    });
    if (over) { return passiveCol(name, vec, n); }
    return textCol(K, name, kind, codes, dict.words);
  }
  if (kind === 'matrix') {
    const width = field.type.listSize, out = new Float64Array(n * width);
    let at = 0;
    chunks.forEach((d) => {                                                           /* blocks */
      const c = d.children[0];
      if (d.nullCount > 0 || (c.nullCount || 0) > 0) { refuse('AN-422', 'the matrix ' + name + ' has missing values (refused)'); }
      out.set(c.values.subarray((c.offset + d.offset * width), (c.offset + (d.offset + d.length) * width)), at * width);
      at += d.length;
    });
    return { name: name, kind: 'matrix', rows: n, width: width, values: K.put(out, 6, width) };
  }
  return passiveCol(name, vec, n);
}

/** @private a number column (f64) */
function numberCol(K, name, values, bits) {
  const n = values.length;
  return { name: name, kind: 'f64', rows: n, values: K.put(values), validity: bits ? K.put(bits, 5) : null, presence: bits ? K.put(presence(bits, n)) : null };
}

/** @private a text or boolean column: codes (0xffffffff where missing, replaced by the missing code: the count of words) */
function textCol(K, name, kind, codes, words) {
  const nullCode = words.length;
  for (let i = 0; i < codes.length; i++) { if (codes[i] === 0xffffffff) { codes[i] = nullCode; } }      /* words */
  const col = { name: name, kind: kind, rows: codes.length, values: K.put(codes), words: words, nullCode: nullCode };
  col.js = jsBytes(col);
  return col;
}

/** @private a passive column: rows by index only */
function passiveCol(name, vec, n) {
  let bytes = 0;
  (vec.data || []).forEach((d) => { (d.buffers || []).forEach((b) => { bytes += b ? b.byteLength : 0; }); });      /* blocks */
  return { name: name, kind: 'passive', rows: n, passive: vec, js: bytes };
}

/**
 * Builds a table in a kernel instance from Arrow IPC bytes. Caps are checked before any copy (rows and bytes are known from the stream).
 * @param {import('./drishti_analytics-kernel.js').Kernel} K
 * @param {Object} A Arrow JS
 * @param {ArrayBuffer} buffer the IPC stream (or file)
 * @param {{rows: number, mb: number}} caps
 * @returns {{rows: number, names: string[], cols: Map<string, Object>, preview: boolean, meta: Object}}
 */
export function tableFromArrow(K, A, buffer, caps) {
  if (buffer.byteLength > caps.mb * 1048576) { refuse('AN-413', 'the table is ' + Math.ceil(buffer.byteLength / 1048576) + ' MB; a table may hold ' + caps.mb + ' MB'); }
  let tb;
  try { tb = A.tableFromIPC(new Uint8Array(buffer)); } catch (e) { refuse('AN-400', 'the bytes are not an Arrow stream', String(e && e.message)); }
  const n = tb.numRows;
  if (n > caps.rows) { refuse('AN-413', 'the table has ' + n + ' rows; a table may hold ' + caps.rows); }
  let meta = {};
  try { meta = JSON.parse((tb.schema.metadata && tb.schema.metadata.get('drishti.answer')) || '{}'); } catch (e) { meta = {}; }
  const names = tb.schema.fields.map((f) => f.name), cols = new Map();               /* plan */
  if (new Set(names).size !== names.length) { refuse('AN-400', 'two columns of the table have the same name'); }
  tb.schema.fields.forEach((f, i) => { cols.set(f.name, fromArrowColumn(K, A, f.name, tb.getChildAt(i), f, n)); });     /* plan */
  return { rows: n, names: names, cols: cols, preview: meta.preview === true, meta: meta };
}

/**
 * Builds a table in a kernel instance from columns the page handed over: a Float64Array (or any typed array of numbers: float64 in the kernel), a
 * BigInt64Array (i64), an array of words with nulls (text), an array of booleans with nulls (bool), or {matrix: Float64Array, width} (a row-major matrix).
 * @param {import('./drishti_analytics-kernel.js').Kernel} K
 * @param {Object<string, *>} columns
 * @param {{rows: number, mb: number}} caps
 * @returns {{rows: number, names: string[], cols: Map<string, Object>, preview: boolean, meta: Object}}
 */
export function tableFromColumns(K, columns, caps) {
  const names = Object.keys(columns || {}), cols = new Map();
  if (!names.length) { refuse('AN-400', 'a table needs at least one column'); }
  const lengthOf = (v) => (v && v.matrix ? v.matrix.length / v.width : v.length);
  const n = lengthOf(columns[names[0]]);
  let bytes = 0;
  names.forEach((name) => {                                                           /* plan */
    const v = columns[name];
    if (lengthOf(v) !== n) { refuse('AN-400', 'the columns differ in length: ' + name + ' has ' + lengthOf(v) + ' rows, ' + names[0] + ' ' + n); }
    bytes += v && v.matrix ? v.matrix.byteLength : ArrayBuffer.isView(v) ? v.byteLength : 8 * v.length;
  });
  if (n > caps.rows) { refuse('AN-413', 'the table has ' + n + ' rows; a table may hold ' + caps.rows); }
  if (bytes > caps.mb * 1048576) { refuse('AN-413', 'the table is ' + Math.ceil(bytes / 1048576) + ' MB; a table may hold ' + caps.mb + ' MB'); }
  names.forEach((name) => {                                                           /* plan */
    const v = columns[name];
    if (v && v.matrix) {
      if (!(v.matrix instanceof Float64Array) || !Number.isInteger(v.width) || v.width < 1) { refuse('AN-400', 'a matrix column is {matrix: Float64Array, width}'); }
      cols.set(name, { name: name, kind: 'matrix', rows: n, width: v.width, values: K.put(v.matrix, 6, v.width) });
    } else if (v instanceof BigInt64Array) {
      cols.set(name, { name: name, kind: 'i64', rows: n, values: K.put(v), validity: null, presence: null });
    } else if (ArrayBuffer.isView(v)) {
      cols.set(name, numberCol(K, name, v instanceof Float64Array ? v : Float64Array.from(v), null));
    } else if (Array.isArray(v)) {
      const sample = v.find((x) => x !== null && x !== undefined);                    /* words */
      if (typeof sample === 'boolean') {
        cols.set(name, textCol(K, name, 'bool', Uint32Array.from(v, (x) => (x === null || x === undefined ? 0xffffffff : x ? 1 : 0)), [false, true]));     /* words */
      } else {
        const dict = dictionary(), codes = new Uint32Array(n);
        let over = false;
        v.forEach((w, i) => { if (w === null || w === undefined) { codes[i] = 0xffffffff; } else { const c = dict.code(String(w)); if (c < 0) { over = true; } codes[i] = c; } });    /* words */
        if (over) { refuse('AN-413', 'the text column ' + name + ' has more than ' + MAX_WORDS + ' distinct values'); }
        cols.set(name, textCol(K, name, 'text', codes, dict.words));
      }
    } else { refuse('AN-422', 'the column ' + name + ' is not a typed array, a list of words or booleans, or a matrix'); }
  });
  return { rows: n, names: names, cols: cols, preview: false, meta: {} };
}

/**
 * The bytes a table holds outside the kernel's memory (dictionaries, passive columns).
 * @param {{cols: Map<string, Object>}} t
 * @returns {number}
 */
export function tableJsBytes(t) { let n = 0; t.cols.forEach((c) => { n += c.js || 0; }); return n; }     /* blocks */

/**
 * The bytes of a table's columns inside the kernel's memory.
 * @param {{cols: Map<string, Object>}} t
 * @returns {number}
 */
export function tableKernelBytes(t) {
  let n = 0;
  t.cols.forEach((c) => { ['values', 'validity', 'presence'].forEach((k) => { if (c[k]) { n += c[k].bytes; } }); });       /* blocks */
  return n;
}
