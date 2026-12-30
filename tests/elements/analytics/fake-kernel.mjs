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
/* TEST ONLY: the AN-K kernel functions the vendored file does not export yet, in plain JavaScript, behind the real kernel's interface, so the
   executor's sequencing (sort, row windows, groups of several keys, pivots, windows) is tested before AN-K's file is vendored. The shipped library
   never uses this: it refuses a missing function in words (AN-422). Every function the real file exports is called on the real file. The names and
   argument names are those of EXPECTED in src/drishti_analytics-kernel.js. */
import { Block } from '../../../elements/drishti-analytics/src/drishti_analytics-engine.js';

const bit = (v, i) => !v || ((v[i >> 3] >> (i & 7)) & 1) === 1;

export class FakeKernel {
  constructor(real) { this.real = real; this.sha256 = real.sha256; this.calls = []; }
  get memoryBytes() { return this.real.memoryBytes; }
  has(name) { return this.real.has(name) || typeof this[name] === 'function'; }
  put(a, c, w) { return this.real.put(a, c, w); }
  free(b) { this.real.free(b); }
  read(b) { return this.real.read(b); }
  readRange(b, s, n) { return this.real.readRange(b, s, n); }
  arr(a) { if (a === undefined) { return null; } if (a instanceof Block) { return this.real.read(a); } if (ArrayBuffer.isView(a)) { return a; } return a.values instanceof Block || ArrayBuffer.isView(a.values) ? this.arr(a.values) : a; }
  validity(a) { return a && !(a instanceof Block) && !ArrayBuffer.isView(a) && a.validity ? this.arr(a.validity) : null; }
  call(name, args) {
    this.calls.push(name);
    if (this.real.has(name)) { return this.real.call(name, args); }
    if (typeof this[name] !== 'function') { return this.real.call(name, args); }
    return this[name](args);
  }
  mask_and(a) { const x = this.arr(a.a), y = this.arr(a.b); return { mask: x.map((v, i) => (v && y[i] ? 1 : 0)) }; }
  mask_or(a) { const x = this.arr(a.a), y = this.arr(a.b); return { mask: x.map((v, i) => (v || y[i] ? 1 : 0)) }; }
  mask_not(a) { return { mask: this.arr(a.a).map((v) => (v ? 0 : 1)) }; }
  mask_present(a) { const v = this.validity(a.values), x = this.arr(a.values); return { mask: Uint8Array.from(x, (_, i) => (bit(v, i) ? 1 : 0)) }; }
  rowsOf(a, n) { const m = a.mask ? this.arr(a.mask) : null, v = this.validity(a.values), out = []; for (let i = 0; i < n; i++) { if ((!m || !m.length || m[i]) && bit(v, i)) { out.push(i); } } return out; }
  minmax(a) { const x = this.arr(a.values), r = this.rowsOf(a, x.length).map((i) => x[i]); return { min: r.length ? Math.min(...r) : NaN, max: r.length ? Math.max(...r) : NaN, count: BigInt(r.length) }; }
  moments(a) { const x = this.arr(a.values), r = this.rowsOf(a, x.length).map((i) => x[i]), n = r.length, m = r.reduce((s, y) => s + y, 0) / n; return { count: BigInt(n), mean: m, var: n > 1 ? r.reduce((s, y) => s + (y - m) ** 2, 0) / (n - 1) : NaN }; }
  group_agg(a) {
    const k = this.arr(a.keys), x = this.arr(a.values), G = Number(a.groups), out = new Float64Array(G).fill(NaN), cnt = new BigInt64Array(G), lists = Array.from({ length: G }, () => []);
    this.rowsOf(a, x.length).forEach((i) => lists[k[i]].push(x[i]));
    lists.forEach((l, g) => { cnt[g] = BigInt(l.length); if (!l.length) { return; } const m = l.reduce((s, y) => s + y, 0) / l.length; out[g] = a.op === 0 ? Math.min(...l) : a.op === 1 ? Math.max(...l) : l.length > 1 ? l.reduce((s, y) => s + (y - m) ** 2, 0) / (l.length - 1) : NaN; });
    return { values: out, counts: cnt };
  }
  key_combine(a) { const x = this.arr(a.a), y = this.arr(a.b), s = Number(a.b_size); return { keys: x.map((v, i) => v * s + y[i]) }; }
  key_compact(a) { const k = this.arr(a.keys), seen = new Map(), first = [], out = new Uint32Array(k.length); k.forEach((v, i) => { let d = seen.get(v); if (d === undefined) { d = first.length; seen.set(v, d); first.push(i); } out[i] = d; }); return { keys: out, first: Uint32Array.from(first) }; }
  group_pivot(a) {
    const r = this.arr(a.rows), c = this.arr(a.cols), x = this.arr(a.values), R = Number(a.row_groups), C = Number(a.col_groups), sums = new Float64Array(R * C), counts = new BigInt64Array(R * C);
    this.rowsOf(a, x.length).forEach((i) => { const j = r[i] * C + c[i]; sums[j] += x[i]; counts[j] += 1n; });
    return { sums: sums, counts: counts };
  }
  argsort(a) {
    const x = this.arr(a.values), v = this.validity(a.values), order = this.arr(a.order), m = a.mask ? this.arr(a.mask) : null;
    let pos = order && order.length ? Array.from(order) : x && x.length ? Array.from(x, (_, i) => i) : Array.from(m, (_, i) => i);
    if (m && m.length && !(order && order.length)) { pos = pos.filter((i) => m[i]); }
    if (!x || !x.length) { return { index: Uint32Array.from(pos) }; }
    const at = (p) => (order && order.length ? p : p);
    const key = (p) => (bit(v, at(p)) ? x[at(p)] : null);
    const rankOf = (y) => (y === null ? 2 : Number.isNaN(y) ? 1 : 0);
    pos = pos.map((p, i) => [p, i]).sort((u, w) => {
      const a1 = key(u[0]), b1 = key(w[0]), ra = rankOf(a1), rb = rankOf(b1);
      if (ra === 2 || rb === 2) { if (ra !== rb) { return (ra === 2 ? 1 : -1) * (a.nulls_first ? -1 : 1); } return u[1] - w[1]; }
      if (ra !== rb) { return ra - rb; }
      if (ra === 0 && a1 !== b1) { return (a1 < b1 ? -1 : 1) * (a.descending ? -1 : 1); }
      return u[1] - w[1];
    }).map((e) => e[0]);
    return { index: Uint32Array.from(pos) };
  }
  gather(a, T) { const x = this.arr(a.values), idx = this.arr(a.index); return { values: T.from(idx, (i) => x[i]) }; }
  gather_f64(a) { return this.gather(a, Float64Array); }
  gather_u32(a) { return this.gather(a, Uint32Array); }
  gather_i64(a) { const x = this.arr(a.values), idx = this.arr(a.index), out = new BigInt64Array(idx.length); idx.forEach((i, k) => { out[k] = x[i]; }); return { values: out }; }
  matrix_group_sum(a) {
    const p = a.pnl, x = this.arr(p), W = p.width, k = this.arr(a.keys), G = Number(a.groups), m = a.mask ? this.arr(a.mask) : null, out = new Float64Array(G * W);
    for (let i = 0; i < k.length; i++) { if (m && m.length && !m[i]) { continue; } for (let j = 0; j < W; j++) { out[k[i] * W + j] += x[i * W + j]; } }
    return { sums: { values: out, rows: G, width: W } };
  }
  parts(a, n) { const p = a.partition ? this.arr(a.partition) : null; return (i) => (p && p.length ? p[i] : 0); }
  cumulate(a) { const x = this.arr(a.values), part = this.parts(a), acc = new Map(); return { values: Float64Array.from(x, (y, i) => { const k = part(i); const prev = acc.get(k); const v = prev === undefined ? y : a.op === 0 ? prev + y : a.op === 1 ? Math.min(prev, y) : Math.max(prev, y); acc.set(k, v); return v; }) }; }
  rolling(a) { const x = this.arr(a.values), part = this.parts(a), seen = new Map(), S = Number(a.size); return { values: Float64Array.from(x, (y, i) => { const k = part(i); const l = seen.get(k) || []; l.push(y); seen.set(k, l); if (l.length < S) { return NaN; } const w = l.slice(-S); return a.op === 0 ? w.reduce((s, z) => s + z, 0) : a.op === 1 ? w.reduce((s, z) => s + z, 0) / S : a.op === 2 ? Math.min(...w) : Math.max(...w); }) }; }
  lag_diff(a) { const x = this.arr(a.values), part = this.parts(a), seen = new Map(), L = Number(a.lag); return { values: Float64Array.from(x, (y, i) => { const k = part(i); const l = seen.get(k) || []; l.push(y); seen.set(k, l); if (l.length <= L) { return NaN; } const b = l[l.length - 1 - L]; return a.diff ? y - b : b; }) }; }
  rank(a) { const x = this.arr(a.values), sorted = Array.from(x).sort((u, w) => u - w); return { values: Float64Array.from(x, (y) => sorted.indexOf(y) + 1) }; }
}
