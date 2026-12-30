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
/* The one executor of a checked plan (FD-2b A2, section 3) over a table in its kernel instance. JavaScript sequences the steps, resolves words to codes,
   ranks a dictionary and shapes the answer; every pass over a column of the table is a kernel call (the ownership table of FD-2b section 3). There is
   no JavaScript stand-in: a step whose kernel function the vendored file lacks is refused in words (AN-422, naming the function), never computed here.

   The loops in this file are tagged by what they walk: words (a dictionary), plan (the plan's own lists), groups and shape (the answer's groups, cells
   and bins, at most the answer's size), bits (validity bits of an answer's window). A lint test holds every loop tagged; none walks a table column.
   This file imports nothing from drishti-data-core's query code (drishti_query.js): the grid's own JavaScript queries are a separate, declared exception
   until S18 (FD-2b section 6). */
import { refuse, MATRIX_OPS } from './drishti_index.js';

const CMP = { lt: 0, le: 1, gt: 2, ge: 3, eq: 4, ne: 5 };
const AGG = { count: 0, sum: 1, min: 2, max: 3, mean: 4, var: 5, wsum: 6 };
const CUMULATE = { cumsum: 0, cummin: 1, cummax: 2 };
const ROLLING = { sum: 0, min: 1, max: 2, mean: 3 };
const KEY_KIND = { f64: 1, i64: 2, u32: 3 };
const TAIL = ['kth', 'interpolated', 'mean_kth', 'mean_fractional'];
const TIES = { min: 0, max: 1, dense: 2, ordinal: 3, average: 4 };
const RULES = { R1: 1, R2: 2, R3: 3, R4: 4, R5: 5, R6: 6, R7: 7, R8: 8, R9: 9 };

/** The bytes per row each step may need while it runs (the scratch bound the executor checks before a plan runs; a test measures it). */
export const SCRATCH = Object.freeze({ leaf: 2, index: 12, window: 24, sortKey: 24, column: 24, group: 48 });

/**
 * The most scratch memory a plan may take on a table: checked before it runs (AN-413 when it would not fit).
 * @param {{rows: number}} t
 * @param {Object} p a checked plan
 * @returns {number} bytes
 */
export function scratchBytes(t, p) {
  const n = t.rows;
  let leaves = 0;
  const walk = (f) => { if (!f) { return; } if (f.and || f.or) { (f.and || f.or).forEach(walk); } else if (f.not) { walk(f.not); } else { leaves++; } };    /* plan */
  walk(p.filter);
  if (p.whatIf) { leaves += p.whatIf.scale.length + (p.whatIf.drop ? 1 : 0); }
  let b = n * (SCRATCH.leaf * (leaves + 1) + SCRATCH.index);
  if (p.window) { b += n * SCRATCH.window * p.window.length; }
  if (p.sort) { b += n * SCRATCH.sortKey * p.sort.length; }
  if (p.form === 'rows') { b += n * SCRATCH.column; }
  if (p.form === 'groups' || p.form === 'pivot') { b += n * SCRATCH.group; }
  return b + 65536;
}

/**
 * Runs a checked plan over a table. The answer is the columns of the result (arrays, words and codes) for the Arrow writer, with its form, its row
 * count, `total` (rows before the limit) and `preview` (tail, component tail and what-ifs, and every answer of a preview table).
 * @param {{rows: number, names: string[], cols: Map<string, Object>, preview: boolean, cache: Object}} t
 * @param {Object} p a plan checked by checkPlan
 * @param {import('./drishti_analytics-kernel.js').Kernel} K the table's instance
 * @returns {{form: string, columns: Object[], rows: number, total: number, preview: boolean, pivotColumns: ?string[], collation: ?string}}
 */
export function execute(t, p, K) {
  const x = new Run(t, p, K);
  return x.run();
}

class Run {
  // every answer from a page-held table is a preview (server-computes-risk): preview is never false here
  constructor(t, p, K) { this.t = t; this.p = p; this.K = K; this.n = t.rows; this.preview = true; t.cache = t.cache || {}; this.collation = null; }

  /** @private a column by name (AN-404) */
  col(name) { const c = this.t.cols.get(name); if (!c) { refuse('AN-404', 'the table has no column ' + name); } return c; }

  /** @private a kernel call */
  k(fn, args) { return this.K.call(fn, args); }

  /** @private a resident array of n zeros (u32: one group) or ones (f64: a count) */
  fixed(kind) {
    const c = this.t.cache;
    if (!c[kind]) { c[kind] = this.K.put(kind === 'zeros' ? new Uint32Array(this.n) : new Float64Array(this.n).fill(1)); }
    return c[kind];
  }

  /** @private a number column as a kernel argument (values with their validity) */
  num(c, what) {
    if (c.kind !== 'f64') { this.kindRefused(c, what); }
    return c.validity ? { values: c.values, validity: c.validity } : c.values;
  }

  /** @private refuses an operation for a column's kind */
  kindRefused(c, what) {
    const words = { i64: 'a 64-bit integer, date or time column (its operations are not in this preview\'s kernel)', text: 'a text column', bool: 'a true/false column',
      matrix: 'a matrix column', passive: 'a column of a kind the kernel does not hold', f64: 'a number column' };
    refuse('AN-422', what + ' is not defined for ' + c.name + ', ' + (words[c.kind] || 'a column of kind ' + c.kind));
  }

  /** @private one aggregate per group code in the kernel (count of rows without a column: of ones) */
  agg(a, codes, groups) {
    return this.k('group_agg', { keys: codes, groups: groups, values: a.col ? this.num(this.col(a.col), a.op) : this.fixed('ones'),
      weights: a.op === 'wsum' ? this.num(this.col(a.weight), 'a weight') : undefined, mask: this.mask || undefined, agg: AGG[a.op] });
  }

  run() {
    const p = this.p;
    this.mask = p.filter ? this.filterMask(p.filter) : null;
    if (p.form === 'rows') { return this.rows(); }
    if (p.form === 'scalars') { return this.scalars(); }
    if (p.form === 'groups') { return this.groups(); }
    return this.pivot();
  }

  // ---- filter: a mask of the rows (one byte a row) ------------------------------------------------------------------------------------

  /** @private */
  filterMask(f) {
    if (f.and || f.or) {
      const fn = f.and ? 'mask_and' : 'mask_or';
      return (f.and || f.or).map((g) => this.filterMask(g)).reduce((a, b) => this.k(fn, { a: a, b: b }).mask);       /* plan */
    }
    if (f.not) { return this.k('mask_not', { a: this.filterMask(f.not) }).mask; }
    return this.leaf(f, false);
  }

  /** @private the codes of a text or true/false column whose word passes a test (missing rows: the missing code, only when asked) */
  codesWhere(c, test, missing) {
    const out = [];
    c.words.forEach((w, i) => { if (test(w)) { out.push(i); } });                     /* words */
    if (missing) { out.push(c.nullCode); }
    return Uint32Array.from(out);
  }

  /** @private one comparison as a mask; negate: the rows that do not pass (missing rows kept: a what-if's rows left in) */
  leaf(f, negate) {
    const c = this.col(f.col), op = Object.keys(f).find((k) => k !== 'col'), v = f[op];   /* plan */
    if (c.kind === 'text' || c.kind === 'bool') {
      const same = c.kind === 'bool' ? (w) => w === v : (w) => w === String(v);
      const fold = (s) => String(s).toLowerCase();
      let test, missing = false;
      if (op === 'eq') { test = same; }
      else if (op === 'ne') { test = (w) => !same(w); }
      else if (op === 'in') { const want = new Set(v.filter((y) => y !== null).map((y) => (c.kind === 'bool' ? y : String(y)))); test = (w) => want.has(w); missing = v.indexOf(null) >= 0; }   /* plan */
      else if (op === 'present') { test = () => v; missing = !v; }
      else if ((op === 'contains' || op === 'startsWith') && c.kind === 'text') { const q = fold(v); test = op === 'contains' ? (w) => fold(w).indexOf(q) >= 0 : (w) => fold(w).indexOf(q) === 0; }
      else { this.kindRefused(c, 'the comparison ' + op); }
      const wanted = negate ? this.codesWhere(c, (w) => !test(w), !missing) : this.codesWhere(c, test, missing);
      return this.k('mask_in', { codes: c.values, wanted: wanted }).mask;
    }
    if (c.kind !== 'f64') { this.kindRefused(c, 'the comparison ' + op); }
    if ((op === 'eq' || op === 'ne') && typeof v !== 'number') { refuse('AN-422', 'the comparison ' + op + ' of the number column ' + c.name + ' takes a number'); }
    let m;
    if (CMP[op] !== undefined) { m = this.k('mask_compare', { x: this.num(c), op: CMP[op], value: v }).mask; }
    else if (op === 'between') { m = this.k('mask_between', { x: this.num(c), lo: v[0], hi: v[1] }).mask; }
    else if (op === 'in') {
      const nums = v.filter((y) => typeof y === 'number');                            /* plan */
      if (nums.length !== v.length) { refuse('AN-422', 'an "in" list of the number column ' + c.name + ' takes numbers'); }
      if (nums.length > 64) { refuse('AN-413', 'an "in" list of the number ' + c.name + ' takes at most 64 numbers'); }
      m = null;                                                                         // one mask held, never one a value
      nums.forEach((y) => { const e = this.k('mask_compare', { x: this.num(c), op: CMP.eq, value: y }).mask; m = m ? this.k('mask_or', { a: m, b: e }).mask : e; });   /* plan */
      if (!m) { m = new Uint8Array(this.n); }
    } else if (op === 'present') { m = this.k('mask_present', { x: this.num(c) }).mask; if (!v) { m = this.k('mask_not', { a: m }).mask; } }
    else { this.kindRefused(c, 'the comparison ' + op); }
    return negate ? this.k('mask_not', { a: m }).mask : m;
  }

  /** @private two masks, either of which may be absent */
  and(a, b) { return !a ? b : !b ? a : this.k('mask_and', { a: a, b: b }).mask; }

  /** @private the rows a mask sets, in table order (u32 indices), or null for every row */
  selection(mask) { return mask ? this.argsort([{ kind: 'u32', values: this.fixed('zeros'), dir: 'asc', nulls: 'last' }], mask) : null; }

  /** @private one call of the kernel's stable multi-key order (at most 4 keys; the plan's cap): the rows the mask sets, in key order */
  argsort(keys, mask) {
    if (keys.length > 4) { refuse('AN-413', 'an order takes at most 4 keys, not ' + keys.length); }
    const args = { kinds: Uint32Array.from(keys, (k) => KEY_KIND[k.kind || 'f64']), flags: 0, mask: mask || undefined };     /* plan */
    keys.forEach((k, s) => {                                                             /* plan */
      args.flags += ((k.dir === 'desc' ? 1 : 0) + (k.nulls === 'first' ? 2 : 0)) * Math.pow(4, s);
      args[(k.kind || 'f64').charAt(0) + s] = k.validity ? { values: k.values, validity: k.validity } : k.values;
    });
    return this.k('argsort', args).index;
  }

  // ---- sort keys -----------------------------------------------------------------------------------------------------------------------

  /** @private a word's rank in a dictionary (code-point order, or a locale's collation) as a float64 table by code, the missing code last or first */
  ranks(c, s) {
    const order = c.words.map((w, i) => i);                                            /* words */
    const cmp = s.collate ? new Intl.Collator(s.collate).compare : (a, b) => (a < b ? -1 : a > b ? 1 : 0);
    if (s.collate) { this.collation = s.collate; }
    order.sort((a, b) => cmp(String(c.words[a]), String(c.words[b])));                 /* words */
    const r = new Float64Array(c.words.length + 1);
    order.forEach((code, rank) => { r[code] = rank; });                                /* words */
    r[c.nullCode] = (s.dir === 'asc') === (s.nulls === 'last') ? Infinity : -Infinity;
    return r;
  }

  /** @private positions 0..count-1 sorted by keys (stable): each key is {values, validity?, dir, nulls} aligned to the positions */
  sortBy(keys) { return this.argsort(keys, null); }

  /** @private a table column as a sort key over positions `base` (null: every row in table order) */
  rowKey(c, s, base) {
    if (c.kind === 'text' || c.kind === 'bool') {
      const codes = base ? this.k('gather_u32', { x: c.values, index: base }).values : c.values;
      return { values: this.k('gather_f64', { x: this.ranks(c, s), index: codes }).values, dir: s.dir, nulls: s.nulls };
    }
    if (c.kind !== 'f64') { this.kindRefused(c, 'sorting'); }
    if (!base) { return { values: c.values, validity: c.validity, dir: s.dir, nulls: s.nulls }; }
    return { values: this.k('gather_f64', { x: c.values, index: base }).values, validity: c.presence ? bitsOf(this.k('gather_u32', { x: c.presence, index: base }).values) : null, dir: s.dir, nulls: s.nulls };
  }

  // ---- rows ----------------------------------------------------------------------------------------------------------------------------

  rows() {
    const p = this.p, n = this.n;
    let base = this.selection(this.mask);
    const extra = new Map();                                                             // window columns, aligned to base's positions
    if (p.window) {
      const orders = new Set(p.window.map((w) => JSON.stringify(w.orderBy)));             /* plan */
      if (orders.size > 1) { refuse('AN-422', 'window columns with different orderBy are not in this preview: give them one order'); }
      const orderBy = p.window[0].orderBy;
      if (orderBy.length) {
        const order = this.sortBy(orderBy.map((s) => this.rowKey(this.col(s.col), s, base)));     /* plan */
        base = base ? this.k('gather_u32', { x: base, index: order }).values : order;
      }
      p.window.forEach((w) => { extra.set(w.as, this.windowColumn(w, base)); });          /* plan */
    }
    const count = base ? base.length : n;
    let pos = null;                                                                       // positions into base (or rows when base is null), sorted
    if (p.sort) {
      pos = this.sortBy(p.sort.map((s) => (extra.has(s.col) ? { values: extra.get(s.col).values, validity: extra.get(s.col).validity, dir: s.dir, nulls: s.nulls } : this.rowKey(this.col(s.col), s, base))));    /* plan */
    }
    const lim = p.limit || { offset: 0, rows: Infinity }, from = Math.min(lim.offset, count), take = Math.max(0, Math.min(count - from, lim.rows));
    const names = p.select || this.t.names.filter((nm) => this.t.cols.get(nm).kind !== 'matrix').concat(Array.from(extra.keys()));     /* plan */
    const perRow = names.reduce((s, nm) => s + (extra.has(nm) ? 8 : this.col(nm).kind === 'passive' ? 32 : 9), 0);    /* plan */
    if (take * perRow > 64 * 1048576) { refuse('AN-413', 'this answer would be about ' + Math.ceil(take * perRow / 1048576) + ' MB; a page-held answer is at most 64 MB: ask for a window (limit)'); }
    // the rows of the window: table rows (idx; null: the range from..from+take) and positions into base (for window columns)
    const posWin = pos ? pos.subarray(from, from + take) : null;
    const idx = posWin ? (base ? this.k('gather_u32', { x: base, index: posWin }).values : posWin) : (base ? base.subarray(from, from + take) : null);
    const columns = names.map((nm) => {                                                  /* plan */
      if (extra.has(nm)) {
        const w = extra.get(nm);
        const got = posWin ? this.k('gather_f64', { x: { values: w.values, validity: w.validity }, index: posWin }) : { values: w.values.slice(from, from + take), present: w.present.slice(from, from + take) };
        return { name: nm, kind: 'f64', values: got.values, present: got.present };
      }
      return this.rowColumn(this.col(nm), idx, from, take);
    });
    return { form: 'rows', columns: columns, rows: take, total: count, preview: this.preview, pivotColumns: null, collation: this.collation };
  }

  /** @private a table column's rows: by index, or the range from..from+take */
  rowColumn(c, idx, from, take) {
    const K = this.K, g = (fn, block) => this.k(fn, { x: block, index: idx }).values;
    const valid = (pres) => (pres ? (idx ? g('gather_u32', pres) : K.readRange(pres, from, take)) : null);
    if (c.kind === 'f64') { return { name: c.name, kind: 'f64', values: idx ? g('gather_f64', c.values) : K.readRange(c.values, from, take), present: valid(c.presence) }; }
    if (c.kind === 'i64') { return { name: c.name, kind: 'i64', values: idx ? g('gather_i64', c.values) : K.readRange(c.values, from, take), present: valid(c.presence) }; }
    if (c.kind === 'text' || c.kind === 'bool') { return { name: c.name, kind: c.kind, codes: idx ? g('gather_u32', c.values) : K.readRange(c.values, from, take), words: c.words, nullCode: c.nullCode }; }
    if (c.kind === 'passive') {
      const out = new Array(take);
      for (let i = 0; i < take; i++) { out[i] = c.passive.get(idx ? idx[i] : from + i); }   /* shape: a passive column is given back by row (FD-2b section 3) */
      return { name: c.name, kind: 'passive', values: out };
    }
    return this.kindRefused(c, 'giving it as rows');
  }

  /** @private a window column over base's positions */
  windowColumn(w, base) {
    const c = this.col(w.col);
    if (c.kind !== 'f64') { this.kindRefused(c, 'the window ' + w.op); }
    const values = base ? this.k('gather_f64', { x: this.num(c), index: base }) : null;
    const x = values ? { values: values.values, validity: c.validity ? bitsOf(values.present) : undefined } : this.num(c);
    const partition = w.partitionBy.length ? this.keyCodes(w.partitionBy, base).codes : undefined;
    let r;
    if (CUMULATE[w.op] !== undefined) { r = this.k('cumulate', { x: x, op: CUMULATE[w.op], partition: partition }); }
    else if (w.op === 'rolling') { r = this.k('rolling', { x: x, window: w.size, op: ROLLING[w.fn], partition: partition }); }
    else if (w.op === 'diff' || w.op === 'lag') { r = this.k('lag_diff', { x: x, lag: w.lag, diff: w.op === 'diff', partition: partition }); }
    else { r = this.k('rank', { x: x, descending: false, method: TIES[w.ties], partition: partition }); }
    return { values: r.values, validity: bitsOf(r.present), present: r.present };
  }

  // ---- group keys ----------------------------------------------------------------------------------------------------------------------

  /**
   * @private the group code of each row (over base's positions, or every row): one text or true/false key as its own codes; more keys combined and
   * made dense by the kernel. Answers {codes, groups, words(g) -> the key words of group g, per key}.
   */
  keyCodes(names, base) {
    const cols = names.map((nm) => {                                                     /* plan */
      const c = this.col(nm);
      if (c.kind === 'f64') { refuse('AN-422', 'grouping by the number column ' + nm + ' is refused: group by text, true/false or a whole-number code'); }
      if (c.kind !== 'text' && c.kind !== 'bool') { this.kindRefused(c, 'grouping'); }
      return c;
    });
    const codesOf = (c) => (base ? this.k('gather_u32', { x: c.values, index: base }).values : c.values);
    if (cols.length === 1) {
      const c = cols[0];
      return { codes: codesOf(c), groups: c.words.length + 1, keyWords: (g) => [g === c.nullCode ? null : c.words[g]] };
    }
    const sizes = Uint32Array.from(cols, (c) => c.words.length + 1);                    /* plan */
    if (sizes.reduce((a, b) => a * b, 1) > 4294967296) { refuse('AN-413', 'these group keys would make more than 2^32 combinations'); }     /* plan */
    const args = { sizes: sizes };
    cols.forEach((c, i) => { args['c' + i] = codesOf(c); });                            /* plan */
    const dense = this.k('key_compact', { codes: this.k('key_combine', args).codes });
    const firstRows = base ? this.k('gather_u32', { x: base, index: dense.first_rows }).values : dense.first_rows;
    const per = cols.map((c) => this.k('gather_u32', { x: c.values, index: firstRows }).values);     /* plan */
    return { codes: dense.codes, groups: dense.first_rows.length, keyWords: (g) => cols.map((c, i) => (per[i][g] === c.nullCode ? null : c.words[per[i][g]])) };   /* plan */
  }

  // ---- what-if -------------------------------------------------------------------------------------------------------------------------

  /** @private the summed vector of a matrix under the what-if and the filter (FD-2b section 3) */
  matrixVector(m) {
    const w = this.p.whatIf && this.p.whatIf.matrix === m.name ? this.p.whatIf : null;
    if (w && w.scale.length) {
      if (this.mask) { refuse('AN-422', 'a scaled what-if beside a filter is not in this preview'); }
      return this.k('matrix_scaled', { pnl: m.values, scale: this.scaleVector(w) }).total;
    }
    const keep = this.and(this.mask, w && w.drop ? this.leaf(w.drop, true) : null);
    return keep ? this.k('matrix_kept', { pnl: m.values, keep: keep }).total : this.k('matrix_total', { pnl: m.values }).total;
  }

  /** @private a factor per row: the scale entries (and a drop, as factor 0) over text or true/false columns, looked up by code in the kernel */
  scaleVector(w) {
    const parts = w.scale.map((s) => ({ where: s.where, by: s.by })).concat(w.drop ? [{ where: w.drop, by: 0 }] : []);     /* plan */
    const name = parts[0].where.col;
    if (parts.some((s) => s.where.col !== name)) { refuse('AN-422', 'a scaled what-if over more than one column is not in this preview'); }     /* plan */
    const c = this.col(name);
    if (c.kind !== 'text' && c.kind !== 'bool') { this.kindRefused(c, 'a scaled what-if\'s where'); }
    const factors = new Float64Array(c.words.length + 1).fill(1);
    parts.forEach((s) => {                                                               /* plan */
      const op = Object.keys(s.where).find((k) => k !== 'col');                          /* plan */
      if (op !== 'eq' && op !== 'in') { refuse('AN-422', 'a scaled what-if\'s where takes eq or in'); }
      const want = new Set((op === 'eq' ? [s.where.eq] : s.where.in).map((y) => (c.kind === 'bool' ? y : String(y))));     /* plan */
      c.words.forEach((word, code) => { if (want.has(word)) { factors[code] *= s.by; } });     /* words */
    });
    return this.k('gather_f64', { x: factors, index: c.values }).values;
  }

  // ---- scalars -------------------------------------------------------------------------------------------------------------------------

  scalars() {
    const columns = [];
    this.p.aggregates.forEach((a) => { this.scalar(a).forEach((c) => columns.push(c)); });     /* plan */
    return { form: 'scalars', columns: columns, rows: 1, total: 1, preview: this.preview, pivotColumns: null, collation: null };
  }

  /** @private the present values of a number column under the filter, for the kernels that take no mask (quantiles, histogram) */
  presentValues(c) {
    if (!this.mask) { return this.num(c); }
    const m = c.validity ? this.and(this.mask, this.k('mask_present', { x: this.num(c) }).mask) : this.mask;
    return this.k('gather_f64', { x: c.values, index: this.selection(m) }).values;
  }

  /** @private one aggregate as answer columns (one row) */
  scalar(a) {
    const one = (v) => [{ name: a.as, kind: 'f64', values: Float64Array.of(v) }];
    if (MATRIX_OPS.indexOf(a.op) >= 0) { return this.matrixScalar(a); }
    if (AGG[a.op] !== undefined) {
      const r = this.agg(a, this.fixed('zeros'), 1);
      return one(a.op === 'count' ? Number(r.counts[0]) : r.values[0]);
    }
    const c = this.col(a.col);
    if (c.kind !== 'f64') { this.kindRefused(c, a.op); }
    const x = this.presentValues(c);
    if (a.op === 'quantile') { return one(this.k('quantiles', { x: x, p: Float64Array.of(a.p), rule: RULES[a.rule || 'R7'] }).values[0]); }
    // hist: the bounds given, else the present values' least and greatest
    let lo = a.lo, hi = a.hi;
    if (lo === undefined || hi === undefined) { const r = this.k('minmax', { x: x, mask: undefined }); lo = lo === undefined ? r.min : lo; hi = hi === undefined ? r.max : hi; }
    const h = this.k('histogram', { x: x, bins: a.bins, lo: lo, hi: hi });
    return [{ name: a.as + '|counts', kind: 'list', values: numbers(h.counts), width: a.bins }, { name: a.as + '|edges', kind: 'list', values: h.edges, width: h.edges.length },
      { name: a.as + '|outside', kind: 'f64', values: Float64Array.of(Number(h.outside)) }];
  }

  /** @private tail, component tail or the summed vector of a matrix (preview) */
  matrixScalar(a) {
    const m = this.col(a.matrix);
    if (m.kind !== 'matrix') { this.kindRefused(m, a.op); }
    this.preview = true;
    if (a.op === 'componentTail') {
      if (this.mask || this.p.whatIf) { refuse('AN-422', 'a component tail of filtered or what-if rows is not in this preview'); }
      const r = this.k('component_tail', { pnl: m.values, confidence: a.level });
      return TAIL.map((k) => ({ name: a.as + '|' + k, kind: 'list', values: r[k], width: r[k].length }));   /* plan */
    }
    const v = this.matrixVector(m);
    if (a.op === 'vsum') { return [{ name: a.as, kind: 'list', values: v, width: v.length }]; }
    const r = this.k('tail', { pnl: v, confidence: a.level });
    return TAIL.map((k) => ({ name: a.as + '|' + k, kind: 'f64', values: Float64Array.of(r[k]) }));     /* plan */
  }

  // ---- groups --------------------------------------------------------------------------------------------------------------------------

  groups() {
    const p = this.p, keys = this.keyCodes(p.groupBy, null), G = keys.groups;
    const members = this.agg({ op: 'count' }, keys.codes, G).counts;
    const live = [];
    for (let g = 0; g < G; g++) { if (members[g] > 0n) { live.push(g); } }            /* groups */
    const pick = (arr) => Float64Array.from(live, (g) => Number(arr[g]));                /* groups */
    const columns = p.groupBy.map((nm, i) => this.keyColumn(nm, live.map((g) => keys.keyWords(g)[i])));    /* groups */
    p.aggregates.forEach((a) => {                                                       /* plan */
      if (a.op === 'count' && !a.col) { columns.push({ name: a.as, kind: 'f64', values: pick(members) }); return; }
      if (AGG[a.op] !== undefined) {
        const r = this.agg(a, keys.codes, G);
        columns.push({ name: a.as, kind: 'f64', values: a.op === 'count' ? pick(r.counts) : pick(r.values) });
        return;
      }
      if (a.op === 'tail' || a.op === 'vsum') { this.groupMatrix(a, keys, live, columns); return; }
      refuse('AN-422', a.op + ' by group is not in this preview: ask for it without groupBy');
    });
    return this.finish('groups', columns, null);
  }

  /** @private the summed vector of each group, or its tail (preview) */
  groupMatrix(a, keys, live, columns) {
    const m = this.col(a.matrix);
    if (m.kind !== 'matrix') { this.kindRefused(m, a.op); }
    if (this.p.whatIf && this.p.whatIf.scale.length) { refuse('AN-422', 'a scaled what-if by group is not in this preview'); }
    this.preview = true;
    const keep = this.and(this.mask, this.p.whatIf && this.p.whatIf.drop ? this.leaf(this.p.whatIf.drop, true) : null);
    if (keep) { refuse('AN-422', 'a summed vector by group of filtered or dropped rows is not in this preview (the kernel\'s matrix_group_sum takes every row)'); }
    const s = this.k('matrix_group_sum', { pnl: m.values, codes: keys.codes, groups: keys.groups }).totals, W = s.width;
    if (a.op === 'vsum') {
      const out = new Float64Array(live.length * W);
      live.forEach((g, i) => { out.set(s.values.subarray(g * W, (g + 1) * W), i * W); });     /* groups */
      columns.push({ name: a.as, kind: 'list', values: out, width: W });
      return;
    }
    const outs = {};
    TAIL.forEach((k) => { outs[k] = new Float64Array(live.length); });                  /* plan */
    live.forEach((g, i) => {                                                            /* groups: one kernel call a group */
      const r = this.k('tail', { pnl: s.values.subarray(g * W, (g + 1) * W), confidence: a.level });
      Object.keys(outs).forEach((k) => { outs[k][i] = r[k]; });                        /* plan */
    });
    Object.keys(outs).forEach((k) => columns.push({ name: a.as + '|' + k, kind: 'f64', values: outs[k] }));     /* plan */
  }

  /** @private a key column of an answer from its words (a dictionary of the words present) */
  keyColumn(name, words) {
    const c = this.col(name), dict = [], seen = new Map(), codes = new Uint32Array(words.length);
    words.forEach((w, i) => {                                                           /* words */
      if (w === null) { codes[i] = 0xffffffff; return; }
      let k = seen.get(w);
      if (k === undefined) { k = dict.length; dict.push(w); seen.set(w, k); }
      codes[i] = k;
    });
    codes.forEach((k, i) => { if (k === 0xffffffff) { codes[i] = dict.length; } });    /* words */
    return { name: name, kind: c.kind, codes: codes, words: dict, nullCode: dict.length };
  }

  /** @private sorts and limits an answer's rows (groups, pivot rows) by its own columns, in the kernel */
  finish(form, columns, pivotColumns) {
    const p = this.p, total = columns.length ? lengthOf(columns[0]) : 0;
    let cols = columns;
    if (p.sort && total > 1) {
      const byName = new Map(columns.map((c) => [c.name, c]));                         /* plan */
      const keys = p.sort.map((s) => {                                                  /* plan */
        const c = byName.get(s.col);
        if (!c) { refuse('AN-404', 'the answer has no column ' + s.col + ' to sort by'); }
        if (c.kind === 'text' || c.kind === 'bool') { return { values: this.k('gather_f64', { x: this.ranks(c, s), index: c.codes }).values, dir: s.dir, nulls: s.nulls }; }
        if (c.kind !== 'f64') { refuse('AN-422', 'the answer column ' + s.col + ' cannot be sorted'); }
        return { values: c.values, dir: s.dir, nulls: s.nulls };
      });
      const idx = this.sortBy(keys);
      cols = columns.map((c) => this.permute(c, idx));                                  /* plan */
    }
    const lim = p.limit || { offset: 0, rows: Infinity }, from = Math.min(lim.offset, total), take = Math.max(0, Math.min(total - from, lim.rows));
    if (from > 0 || take < total) { cols = cols.map((c) => sliceColumn(c, from, take)); }    /* plan */
    return { form: form, columns: cols, rows: take, total: total, preview: this.preview, pivotColumns: pivotColumns, collation: this.collation };
  }

  /** @private an answer column in a new order (the kernel's gather) */
  permute(c, idx) {
    if (c.kind === 'f64') { return Object.assign({}, c, { values: this.k('gather_f64', { x: c.values, index: idx }).values }); }
    if (c.kind === 'text' || c.kind === 'bool') { return Object.assign({}, c, { codes: this.k('gather_u32', { x: c.codes, index: idx }).values }); }
    if (c.kind === 'list') {
      const out = new Float64Array(c.values.length);
      idx.forEach((g, i) => { out.set(c.values.subarray(g * c.width, (g + 1) * c.width), i * c.width); });      /* groups */
      return Object.assign({}, c, { values: out });
    }
    return c;
  }

  // ---- pivot ---------------------------------------------------------------------------------------------------------------------------

  pivot() {
    const pv = this.p.pivot, rk = this.keyCodes(pv.rows, null), cc = this.col(pv.columns[0]);
    if (cc.kind !== 'text' && cc.kind !== 'bool') { this.kindRefused(cc, 'a pivot\'s column key'); }
    const R = rk.groups, C = cc.words.length + 1;
    if (R * C > 2000000) { refuse('AN-413', 'this pivot would have ' + R * C + ' cells; a pivot has at most 2 000 000'); }
    const cells = (a) => this.k('group_pivot', { row_keys: rk.codes, rows: R, column_keys: cc.values, columns: C, values: a.col ? this.num(this.col(a.col), a.op) : this.fixed('ones'), mask: this.mask || undefined });
    const base = cells({ op: 'count' }), cnt = base.counts;
    const liveRows = [], liveCols = [];
    for (let r = 0; r < R; r++) { let any = false; for (let k = 0; k < C; k++) { if (cnt[r * C + k] > 0n) { any = true; break; } } if (any) { liveRows.push(r); } }     /* shape */
    for (let k = 0; k < C; k++) { for (let r = 0; r < R; r++) { if (cnt[r * C + k] > 0n) { liveCols.push(k); break; } } }     /* shape */
    const word = (k) => (k === cc.nullCode ? '' : String(cc.words[k]));
    liveCols.sort((a, b) => (word(a) < word(b) ? -1 : word(a) > word(b) ? 1 : 0));         /* words */
    const columns = pv.rows.map((nm, i) => this.keyColumn(nm, liveRows.map((r) => rk.keyWords(r)[i])));     /* groups */
    const names = [];
    pv.values.forEach((a) => {                                                           /* plan */
      if (['count', 'sum', 'mean'].indexOf(a.op) < 0) { refuse('AN-422', 'a pivot value of ' + a.op + ' is not in this preview: count, sum and mean are'); }
      const r = a.op === 'count' && !a.col ? base : cells(a);
      liveCols.forEach((k) => {                                                          /* shape */
        const nm = a.as + '|' + word(k);
        names.push(nm);
        columns.push({ name: nm, kind: 'f64', values: Float64Array.from(liveRows, (row) => {                     /* shape */
          const i = row * C + k, n = Number(r.counts[i]);
          return a.op === 'count' ? n : a.op === 'mean' ? (n ? r.sums.values[i] / n : NaN) : (n ? r.sums.values[i] : NaN);
        }) });
      });
    });
    return this.finish('pivot', columns, names);
  }
}

/** @private a Float64Array of counts (BigInt64Array from the kernel) */
function numbers(big) { return Float64Array.from(big, (v) => Number(v)); }             /* shape */

/** @private an Arrow-layout bitmap from presence (1 or 0 a position) */
function bitsOf(pres) {
  const out = new Uint8Array((pres.length + 7) >> 3);
  pres.forEach((v, i) => { if (v) { out[i >> 3] |= 1 << (i & 7); } });                 /* bits */
  return out;
}

/** @private the rows of an answer column */
function lengthOf(c) { return c.kind === 'list' ? c.values.length / (c.width || 1) : (c.values || c.codes).length; }

/** @private rows from..from+take of an answer column */
function sliceColumn(c, from, take) {
  if (c.kind === 'list') { return Object.assign({}, c, { values: c.values.slice(from * c.width, (from + take) * c.width) }); }
  if (c.codes) { return Object.assign({}, c, { codes: c.codes.slice(from, from + take) }); }
  return Object.assign({}, c, { values: c.values.slice(from, from + take), present: c.present ? c.present.slice(from, from + take) : c.present });
}
