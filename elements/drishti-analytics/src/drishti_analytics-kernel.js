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
/* The kernel file in the analytics worker: ABI 1 of drishti-math's browser kernel (FD-1 sections 3 and 4, FD-2b section 4), resident.

   The file is the vendored kernel/drishti_kernel.wasm (drishti_kernel.md names its drishti-math commit); it is compiled once per worker after its SHA-256 is
   found equal to KERNEL_SHA256, and refused when it imports anything or carries no single `drishti.abi` section. Each table gets its own instance:
   its columns are written once into dr_alloc blocks and stay (resident); a request block points at them by address; every request and response block
   is freed with dr_free after it is read, so a long run of calls leaves the memory's size where it was.

   Calls go by name, with arguments by name: the order comes from the file's own `drishti.abi` table, so the library and the file agree on names, not
   positions. A function the file does not export is refused in words (AN-422 "this kernel file has no <fn>"): there is no JavaScript stand-in for a
   kernel function. EXPECTED lists every function this library calls with the argument names it gives (the file's: drishti-math, the 36 functions of
   FD-2b including AN-K). */
import { AnalyticsError, refuse } from './drishti_index.js';

/** The kernel file, relative to the analytics worker file. */
export const KERNEL_FILE = 'kernel/drishti_kernel.wasm';
/** The SHA-256 of the vendored kernel file (equal to kernel/drishti_kernel.wasm.sha256 and drishti_kernel.md: a guard test holds the three equal). */
export const KERNEL_SHA256 = '54a83d0bdf9954440bc496889d9318d96cceab9e148428be0e1e2e7894b82966';
/** The ABI this library speaks. */
export const KERNEL_ABI = 1;

const MAGIC = 0x31425244;
const TYPES = { 'f64[]': 1, 'i64[]': 2, 'i32[]': 3, 'u32[]': 4, 'bool[]': 5, 'f64[][]': 6, number: 16, integer: 17, boolean: 18 };
const ELEMENT = { 1: 8, 2: 8, 3: 4, 4: 4, 5: 1, 6: 8 };
const ARRAYS = { 1: Float64Array, 2: BigInt64Array, 3: Int32Array, 4: Uint32Array, 5: Uint8Array, 6: Float64Array };
/** Arrays that may be left out as empty (no weights, every row, row order, no partition, an unused key slot of an order or a combined key). */
const OPTIONAL = /^(weights|mask|order|partition|[fiu][0-3]|c[1-3])$/;

/**
 * The functions this library calls, with the file's argument and answer names (drishti_kernel.abi.json; a Node test holds them equal). A file that
 * lacks one is refused in words when a plan needs it (AN-422).
 */
export const EXPECTED = Object.freeze({
  mask_compare: { in: ['x', 'op', 'value'], out: ['mask'] },
  mask_between: { in: ['x', 'lo', 'hi'], out: ['mask'] },
  mask_in: { in: ['codes', 'wanted'], out: ['mask'] },
  mask_present: { in: ['x'], out: ['mask'] },
  mask_and: { in: ['a', 'b'], out: ['mask'] },
  mask_or: { in: ['a', 'b'], out: ['mask'] },
  mask_not: { in: ['a'], out: ['mask'] },
  minmax: { in: ['x', 'mask'], out: ['min', 'max', 'count'] },
  key_combine: { in: ['c0', 'c1', 'c2', 'c3', 'sizes'], out: ['codes', 'present'] },
  key_compact: { in: ['codes'], out: ['codes', 'present', 'first_rows'] },
  group_agg: { in: ['keys', 'groups', 'values', 'weights', 'mask', 'agg'], out: ['values', 'counts'] },
  group_pivot: { in: ['row_keys', 'rows', 'column_keys', 'columns', 'values', 'mask'], out: ['sums', 'counts'] },
  argsort: { in: ['kinds', 'flags', 'f0', 'i0', 'u0', 'f1', 'i1', 'u1', 'f2', 'i2', 'u2', 'f3', 'i3', 'u3', 'mask'], out: ['index'] },
  gather_f64: { in: ['x', 'index'], out: ['values', 'present'] },
  gather_i64: { in: ['x', 'index'], out: ['values', 'present'] },
  gather_u32: { in: ['x', 'index'], out: ['values', 'present'] },
  quantiles: { in: ['x', 'p', 'rule'], out: ['values'] },
  histogram: { in: ['x', 'bins', 'lo', 'hi'], out: ['edges', 'counts', 'outside'] },
  tail: { in: ['pnl', 'confidence'], out: ['kth', 'interpolated', 'mean_kth', 'mean_fractional'] },
  matrix_total: { in: ['pnl'], out: ['total'] },
  matrix_scaled: { in: ['pnl', 'scale'], out: ['total'] },
  matrix_kept: { in: ['pnl', 'keep'], out: ['total'] },
  matrix_group_sum: { in: ['pnl', 'codes', 'groups'], out: ['totals'] },
  component_tail: { in: ['pnl', 'confidence'], out: ['kth', 'interpolated', 'mean_kth', 'mean_fractional'] },
  cumulate: { in: ['x', 'op', 'partition', 'order'], out: ['values', 'present'] },
  rolling: { in: ['x', 'window', 'op', 'partition', 'order'], out: ['values', 'present'] },
  lag_diff: { in: ['x', 'lag', 'diff', 'partition', 'order'], out: ['values', 'present'] },
  rank: { in: ['x', 'descending', 'method', 'partition'], out: ['values', 'present'] }
});

/**
 * The SHA-256 of bytes, in hex (the platform's digest: a worker's and Node's crypto.subtle).
 * @param {ArrayBuffer|Uint8Array} bytes
 * @returns {Promise<string>}
 */
export async function sha256Hex(bytes) {
  if (!globalThis.crypto || !globalThis.crypto.subtle) { refuse('AN-503', 'no crypto.subtle here (plain http): the kernel file cannot be checked; the analytics worker is unavailable'); }
  const d = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
  return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');           /* bits */
}

/**
 * Compiles the kernel file once: its digest must equal `expect`, it must import nothing and carry one `drishti.abi` section of ABI 1.
 * @param {ArrayBuffer|Uint8Array} bytes
 * @param {string} [expect] the SHA-256 it must have (default KERNEL_SHA256)
 * @returns {Promise<{module: Object, abi: Object, sha256: string}>}
 */
export async function compileKernel(bytes, expect) {
  if (typeof WebAssembly !== 'object') { refuse('AN-503', 'WebAssembly is not available here: the analytics worker is unavailable'); }
  const sha = await sha256Hex(bytes);
  if (sha !== (expect || KERNEL_SHA256)) { refuse('AN-500', 'the kernel file is not the vendored one (its SHA-256 differs)'); }
  const module = await WebAssembly.compile(bytes);
  if (WebAssembly.Module.imports(module).length) { refuse('AN-500', 'the kernel file imports something; it is refused'); }
  const sections = WebAssembly.Module.customSections(module, 'drishti.abi');
  if (sections.length !== 1) { refuse('AN-500', 'the kernel file carries no single drishti.abi section'); }
  const abi = JSON.parse(new TextDecoder().decode(sections[0]));
  if (abi.abi !== KERNEL_ABI) { refuse('AN-500', 'the kernel file speaks ABI ' + abi.abi + ', this library ABI ' + KERNEL_ABI); }
  return { module: module, abi: abi, sha256: sha };
}

/** A resident block of an instance's memory. */
export class Block {
  /**
   * @param {number} ptr
   * @param {number} bytes
   * @param {number} length elements (rows of a matrix)
   * @param {number} code the ABI item type
   * @param {number} [width] a matrix's width
   */
  constructor(ptr, bytes, length, code, width) { this.ptr = ptr; this.bytes = bytes; this.length = length; this.code = code; this.width = width || 0; }
}

/** One instance of the kernel file: the home of one table's columns. */
export class Kernel {
  /**
   * A fresh instance of a compiled file.
   * @param {{module: Object, abi: Object, sha256: string}} file what compileKernel gave
   * @returns {Promise<Kernel>}
   */
  static async create(file) { return new Kernel(await WebAssembly.instantiate(file.module, {}), file); }

  /**
   * @param {Object} instance a WebAssembly.Instance of the kernel file
   * @param {{abi: Object, sha256: string}} file
   */
  constructor(instance, file) {
    this.x = instance.exports;
    this.file = file;
    this.sha256 = file.sha256;
    this.fns = new Map(file.abi.functions.map((f, i) => [f.name, { index: i, in: f.in, out: f.out }]));   /* plan */
    this.resident = 0;
  }

  /**
   * Whether the file exports a function.
   * @param {string} name
   * @returns {boolean}
   */
  has(name) { return this.fns.has(name); }

  /**
   * The instance's memory in bytes (WebAssembly memory only grows).
   * @returns {number}
   */
  get memoryBytes() { return this.x.memory.buffer.byteLength; }

  /** @private */
  alloc(len) {
    const p = this.x.dr_alloc(len, 8) >>> 0;
    if (p === 0) { refuse('AN-413', 'the kernel could not have ' + Math.ceil(len / 1048576) + ' MB more memory'); }
    return p;
  }

  /**
   * Copies a typed array into a block that stays until freed.
   * @param {ArrayLike<number>} arr a typed array (Float64Array, BigInt64Array, Int32Array, Uint32Array or Uint8Array)
   * @param {number} [code] the ABI type (default from the array's kind)
   * @param {number} [width] a matrix's width (its length is then rows)
   * @returns {Block}
   */
  put(arr, code, width) {
    code = code || codeOf(arr);
    const bytes = arr.byteLength, length = width ? arr.length / width : arr.length;
    if (bytes === 0) { return new Block(0, 0, length, code, width); }
    const ptr = this.alloc(bytes);
    new Uint8Array(this.x.memory.buffer, ptr, bytes).set(new Uint8Array(arr.buffer, arr.byteOffset, bytes));
    this.resident += bytes;
    return new Block(ptr, bytes, length, code, width);
  }

  /**
   * Frees a block.
   * @param {?Block} b
   * @returns {void}
   */
  free(b) { if (b && b.ptr) { this.x.dr_free(b.ptr, b.bytes, 8); this.resident -= b.bytes; b.ptr = 0; } }

  /**
   * A copy of a block's elements (out of the memory, which cannot be transferred).
   * @param {Block} b
   * @returns {ArrayLike<number>} a typed array of the block's kind
   */
  read(b) {
    const T = ARRAYS[b.code], n = b.code === 6 ? b.length * b.width : b.length;
    return b.ptr ? new T(this.x.memory.buffer.slice(b.ptr, b.ptr + n * ELEMENT[b.code])) : new T(0);
  }

  /**
   * A copy of part of a block (rows start to start + count; a matrix by whole rows).
   * @param {Block} b
   * @param {number} start
   * @param {number} count
   * @returns {ArrayLike<number>} a typed array of the block's kind
   */
  readRange(b, start, count) {
    const T = ARRAYS[b.code], per = ELEMENT[b.code] * (b.code === 6 ? b.width : 1);
    return b.ptr && count > 0 ? new T(this.x.memory.buffer.slice(b.ptr + start * per, b.ptr + (start + count) * per)) : new T(0);
  }

  /**
   * Calls a function of the file by name with arguments by name. An array argument is a typed array (copied in for the call), a Block (resident,
   * by address) or {values, validity} (validity: an Arrow-layout bitmap, as a Uint8Array or a Block; values: a typed array or a Block); a matrix
   * argument is {values, rows, width} or a Block made with a width. The answer is an object of the function's out names: arrays copied out,
   * numbers, integers (BigInt) and booleans as they are. Refused in words: no such function (AN-422), a missing argument (AN-422), the kernel's
   * refusal (status 4: AN-422 with its words), memory (status 2: AN-413), a malformed answer (AN-500: the caller drops the instance).
   * @param {string} name
   * @param {Object<string, *>} args
   * @returns {Object<string, *>}
   */
  call(name, args) {
    const f = this.fns.get(name);
    if (!f) { refuse('AN-422', 'this kernel file has no ' + name + ' (not in this preview\'s kernel)'); }
    const owned = [], descs = [];
    const keep = (b) => { if (b.ptr) { owned.push(b); } return b; };
    try {
      f.in.forEach((spec) => {                                                          /* plan */
        const code = TYPES[spec.type];
        let a = args[spec.name];
        if (a === undefined) {
          if (!OPTIONAL.test(spec.name) || code >= 16) { refuse('AN-422', 'the kernel\'s ' + name + ' takes ' + spec.name + ', which this library does not give: the kernel file is not the one it expects'); }
          a = new (ARRAYS[code])(0);
        }
        const d = { code: code, hasValidity: 0, length: 0, width: 0, values: 0, validity: 0, scalar: 0n };
        if (code === 16) { d.scalar = new BigUint64Array(new Float64Array([a]).buffer)[0]; }
        else if (code === 17) { d.scalar = BigInt.asUintN(64, BigInt(a)); }
        else if (code === 18) { d.scalar = a ? 1n : 0n; }
        else {
          const inner = a instanceof Block || ArrayBuffer.isView(a) ? a : a.values;
          const b = inner instanceof Block ? inner : keep(this.put(inner, code, code === 6 ? a.width : 0));
          d.values = b.ptr; d.length = b.length; d.width = b.width;
          const v = a instanceof Block || ArrayBuffer.isView(a) ? null : a.validity;
          if (v) { const vb = v instanceof Block ? v : keep(this.put(v, 5)); d.hasValidity = 1; d.validity = vb.ptr; }
        }
        descs.push(d);
      });
      const len = 32 + 32 * descs.length, req = keep(new Block(this.alloc(len), len, len, 5));
      this.resident += len;
      const dv = new DataView(this.x.memory.buffer);
      new Uint8Array(this.x.memory.buffer, req.ptr, len).fill(0);
      dv.setUint32(req.ptr, MAGIC, true); dv.setUint32(req.ptr + 8, len, true); dv.setUint32(req.ptr + 12, descs.length, true);
      descs.forEach((d, i) => {                                                         /* blocks */
        const o = req.ptr + 32 + 32 * i;
        dv.setUint8(o, d.code); dv.setUint8(o + 1, d.hasValidity);
        dv.setUint32(o + 4, d.length, true); dv.setUint32(o + 8, d.width, true);
        dv.setUint32(o + 12, d.values, true); dv.setUint32(o + 16, d.validity, true);
        dv.setBigUint64(o + 24, d.scalar, true);
      });
      const at = this.x.dr_call(f.index, req.ptr, len) >>> 0;
      if (at === 0) { refuse('AN-413', 'the kernel had no memory for its answer to ' + name); }
      return this.answer(name, f, at);
    } finally { owned.forEach((b) => this.free(b)); }                                  /* blocks */
  }

  /** @private reads and frees a response block */
  answer(name, f, at) {
    const buf = this.x.memory.buffer, dv = new DataView(buf);
    const bad = (why) => { throw new AnalyticsError('AN-500', 'the kernel answered ' + name + ' with a malformed block: ' + why); };
    if (at + 32 > buf.byteLength || dv.getUint32(at, true) !== MAGIC) { bad('no block'); }
    const status = dv.getUint32(at + 4, true), total = dv.getUint32(at + 8, true), n = dv.getUint32(at + 12, true);
    const moff = dv.getUint32(at + 16, true), mlen = dv.getUint32(at + 20, true);
    if (at + total > buf.byteLength || moff + mlen > buf.byteLength) { bad('outside its memory'); }
    const message = mlen ? new TextDecoder().decode(new Uint8Array(buf, moff, mlen)) : '';
    const out = {};
    try {
      if (status === 2) { refuse('AN-413', 'the kernel ran out of memory in ' + name, message); }
      if (status === 4) { refuse('AN-422', 'the kernel refused ' + name, message); }
      if (status !== 0) { bad('status ' + status + (message ? ': ' + message : '')); }
      if (n !== f.out.length) { bad(n + ' items where ' + f.out.length + ' were declared'); }
      for (let i = 0; i < n; i++) {                                                     /* blocks */
        const o = at + 32 + 32 * i, code = dv.getUint8(o), length = dv.getUint32(o + 4, true), width = dv.getUint32(o + 8, true), off = dv.getUint32(o + 12, true);
        const key = f.out[i].name;
        if (code === 16) { out[key] = dv.getFloat64(o + 24, true); }
        else if (code === 17) { out[key] = dv.getBigInt64(o + 24, true); }
        else if (code === 18) { out[key] = dv.getBigUint64(o + 24, true) !== 0n; }
        else if (ARRAYS[code]) {
          const count = code === 6 ? length * width : length, end = off + count * ELEMENT[code];
          if (end > buf.byteLength) { bad('an array outside its memory'); }
          const arr = new (ARRAYS[code])(buf.slice(off, end));
          out[key] = code === 6 ? { values: arr, rows: length, width: width } : arr;
        } else { bad('the unknown type ' + code); }
      }
    } finally { this.x.dr_free(at, total, 8); }
    return out;
  }
}

/** @private the ABI type of a typed array */
function codeOf(a) {
  if (a instanceof Float64Array) { return 1; }
  if (a instanceof BigInt64Array) { return 2; }
  if (a instanceof Int32Array) { return 3; }
  if (a instanceof Uint32Array) { return 4; }
  if (a instanceof Uint8Array) { return 5; }
  throw new AnalyticsError('AN-422', 'a column of ' + (a && a.constructor && a.constructor.name) + ' cannot go to the kernel');
}
