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
/* The kernel operations of the data worker (FD-2b section 6): the analytics worker is the data worker with these added (registerOp), so a page that
   loads drishti-analytics has one data worker, one protocol and one table store. Operations: an.put (a page-held table from Arrow IPC bytes or typed
   arrays, by transfer), an.query (a plan; the answer an Arrow IPC stream, by transfer), an.drop, an.stats. Calls run one at a time; a query that a
   newer query of the same table superseded before it began is answered {cancelled: true} (the data worker's rule).

   The message guard (checkMessage): the operation from a closed list, each with its own fields and nothing else; no field is ever imported, evaluated
   or used as an address, and a message carrying `arrow` (the old decode's address) is refused. The kernel file and Arrow JS come from fixed addresses
   resolved from the worker file's own.

   Refusals reach the page as `<words> [AN-xxx]`: the runner reads the code back. */
import { registerOp } from '../../drishti-data-core/src/drishti_index.js';

/** @private Arrow JS in the worker: the data worker's, from its one fixed address (self.drishtiArrow) */
const workerArrow = () => (typeof self !== 'undefined' ? self : globalThis).drishtiArrow();
import { checkPlan, canonicalPlan, AnalyticsError } from './drishti_index.js';
import { KERNEL_FILE, Kernel, compileKernel, sha256Hex } from './drishti_analytics-kernel.js';
import { tableFromArrow, tableFromColumns, capsOf, tableJsBytes, tableKernelBytes } from './drishti_analytics-table.js';
import { execute, scratchBytes } from './drishti_analytics-exec.js';
import { writeAnswer } from './drishti_analytics-result.js';

/** The operations a message may name, each with the fields it may carry (the data worker's six, then the kernel operations). */
export const MESSAGE_FIELDS = Object.freeze({
  decode: ['id', 'op', 'buffer'], bin: ['id', 'op', 'values', 'options'], column: ['op', 'key', 'name', 'parts', 'first'],
  query: ['id', 'op', 'key', 'spec'], cancel: ['op', 'target'], drop: ['op', 'key'],
  'an.put': ['id', 'op', 'key', 'name', 'bytes', 'columns', 'caps'], 'an.query': ['id', 'op', 'key', 'plan', 'consumer'], 'an.drop': ['id', 'op', 'key'], 'an.stats': ['id', 'op', 'key']
});

/**
 * The analytics worker's message guard: null when a message may be handled, else the reason in words.
 * @param {*} m
 * @returns {?string}
 */
export function checkMessage(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) { return 'a message is an object'; }
  const fields = Object.prototype.hasOwnProperty.call(MESSAGE_FIELDS, m.op) ? MESSAGE_FIELDS[m.op] : null;
  if (!fields) { return 'the worker has no operation ' + String(m.op).slice(0, 40); }
  if ('arrow' in m) { return 'a message may not name an address (arrow): Arrow JS comes from the worker\'s own fixed address'; }
  const extra = Object.keys(m).filter((k) => fields.indexOf(k) < 0);                 /* plan */
  if (extra.length) { return 'the operation ' + m.op + ' takes no field ' + extra.join(', '); }
  if (m.op.indexOf('an.') === 0) {
    if (m.op !== 'an.stats' && typeof m.key !== 'string') { return 'the operation ' + m.op + ' names its table (key)'; }
    if (m.op === 'an.put' && !(m.bytes instanceof ArrayBuffer) && !(m.columns && typeof m.columns === 'object')) { return 'an.put takes Arrow bytes (an ArrayBuffer) or columns'; }
    if (m.op === 'an.query' && (!m.plan || typeof m.plan !== 'object')) { return 'an.query takes a plan object'; }
    if (m.op === 'an.query' && m.consumer !== undefined && typeof m.consumer !== 'string') { return 'an.query\'s consumer is a name (text)'; }
  }
  return null;
}

let file = null;
let chain = Promise.resolve();
const latest = new Map();                                                               // table and consumer -> the id of that consumer's newest query waiting

/** @private the compiled kernel file (once a worker): fetched from the fixed address beside this worker file, its SHA-256 checked */
function kernelFile() {
  if (!file) {
    file = (async () => {
      const scope = typeof self !== 'undefined' ? self : globalThis;
      let r;
      try { r = await fetch(new URL(KERNEL_FILE, scope.location.href).href); } catch (e) { throw new AnalyticsError('AN-503', 'the kernel file could not be fetched: the analytics worker is unavailable'); }
      if (!r.ok) { throw new AnalyticsError('AN-503', 'the kernel file could not be fetched (HTTP ' + r.status + '): the analytics worker is unavailable'); }
      const bytes = await r.arrayBuffer();
      try { return await compileKernel(bytes); } catch (e) {
        if (e && e.code) { throw e; }
        throw new AnalyticsError('AN-503', 'WebAssembly is refused here (the worker\'s policy needs \'wasm-unsafe-eval\'): the analytics worker is unavailable', String((e && e.message) || e));
      }
    })();
    file.catch(() => { file = null; });
  }
  return file;
}

/** @private one call at a time; a refusal leaves as `<words> [code]` */
function serial(fn) {
  const run = chain.then(fn);
  chain = run.catch(() => undefined);                                                  // silent: the caller gets this refusal below; the chain only orders calls
  return run.catch((e) => { const err = new Error(String((e && e.message) || e) + (e && e.code ? ' [' + e.code + ']' : '')); throw err; });
}

/** @private the ledger's part of one kernel table */
function entryBytes(v) { return v.K.memoryBytes + tableJsBytes(v.t); }

/** @private refuses what would pass the page's cap */
function fits(store, more, caps, what) {
  const used = store.bytes(), cap = caps.pageMb * 1048576;
  if (used + more > cap) { throw new AnalyticsError('AN-413', what + ' would need ' + Math.ceil(more / 1048576) + ' MB; ' + Math.max(0, Math.floor((cap - used) / 1048576)) + ' MB is free (page cap ' + caps.pageMb + ' MB)'); }
}

/** @private a kernel table's entry */
function kernelEntry(store, key) {
  const e = store.need(key);
  if (e.kind !== 'kernel') { throw new AnalyticsError('AN-404', 'the table ' + key + ' is not an analytics table'); }
  return e;
}

/** @private a fresh instance with the table's columns copied across (WebAssembly memory only grows: this gives it back) */
async function reseat(e) {
  const v = e.value, K2 = await Kernel.create(await kernelFile());
  v.t.cols.forEach((c) => { ['values', 'validity', 'presence'].forEach((k) => { if (c[k]) { c[k] = K2.put(v.K.read(c[k]), c[k].code, c[k].width); } }); });     /* blocks */
  v.t.cache = {};
  v.K = K2;
  e.bytes = entryBytes(v);
}

/**
 * Makes a page-held table (the work of an.put).
 * @param {Object} store the worker's one TableStore (drishti-data-core)
 * @param {Object} m {key, name, bytes | columns, caps}
 * @returns {Promise<Object>} the table's description
 */
export async function putTable(store, m) {
  const caps = capsOf(m.caps), f = await kernelFile();
  // the estimate: the source's bytes, words at 8 bytes a row (a code and its share of the dictionary); the table it replaces is counted free, but
  // dropped only once the new one fits
  const est = m.bytes ? m.bytes.byteLength : Object.values(m.columns).reduce((s, v) => s + (v && v.matrix ? v.matrix.byteLength : ArrayBuffer.isView(v) ? v.byteLength : 8 * v.length), 0);     /* plan */
  const old = store.get(m.key);
  fits(store, est - (old ? old.bytes : 0), caps, 'this table');
  if (old) { store.drop(m.key); }
  const K = await Kernel.create(f);
  const t = m.bytes ? tableFromArrow(K, await workerArrow(), m.bytes, caps) : tableFromColumns(K, m.columns, caps);
  const v = { K: K, t: t, caps: caps };
  const e = store.put(m.key, { kind: 'kernel', origin: 'page', value: v, rows: t.rows, preview: t.preview, name: m.name || m.key, bytes: 0 });
  e.bytes = entryBytes(v);
  return { id: m.key, name: e.name, rows: t.rows, origin: e.origin, preview: e.preview, bytes: e.bytes, wasm: K.sha256,
    columns: t.names.map((n) => ({ name: n, kind: t.cols.get(n).kind, words: t.cols.get(n).words ? t.cols.get(n).words.length : undefined })) };    /* plan */
}

/**
 * Runs a plan over a kernel table (the work of an.query): the answer's Arrow bytes and metadata.
 * @param {Object} store
 * @param {{key: string, plan: Object}} m
 * @returns {Promise<{bytes: ArrayBuffer, meta: Object}>}
 */
export async function queryTable(store, m) {
  const e = kernelEntry(store, m.key), v = e.value, p = checkPlan(m.plan);
  store.checkOrigins([m.key], { rows: p.form === 'rows' });
  fits(store, scratchBytes(v.t, p), v.caps, 'this plan');
  const t0 = (typeof performance !== 'undefined' ? performance : Date).now();
  let ans;
  try { ans = execute(v.t, p, v.K); } catch (err) {
    if (err instanceof AnalyticsError && err.code !== 'AN-500') { throw err; }
    store.drop(m.key);                                                                  // a malformed answer or a trap: the table's instance is dropped
    if (err instanceof AnalyticsError) { throw err; }
    throw new AnalyticsError('AN-500', 'the kernel stopped (' + String((err && err.message) || err).slice(0, 80) + '); the table was dropped');
  }
  const meta = { form: ans.form, rows: ans.rows, total: ans.total, preview: ans.preview || e.preview, table: m.key, origin: e.origin, grant: null, asOf: null,
    dataVersion: null, wasm: v.K.sha256, plan: await sha256Hex(new TextEncoder().encode(canonicalPlan(m.plan))), ms: 0, collation: ans.collation, pivotColumns: ans.pivotColumns };
  meta.ms = Math.round(((typeof performance !== 'undefined' ? performance : Date).now() - t0) * 10) / 10;
  const bytes = writeAnswer(await workerArrow(), ans, meta);
  if (bytes.byteLength > v.caps.resultMb * 1048576) { throw new AnalyticsError('AN-413', 'this answer is ' + Math.ceil(bytes.byteLength / 1048576) + ' MB; a page-held answer is at most ' + v.caps.resultMb + ' MB: ask for fewer groups or a window'); }
  if (v.K.memoryBytes > 2 * tableKernelBytes(v.t) + 16 * 1048576 && store.bytes() + tableKernelBytes(v.t) <= v.caps.pageMb * 1048576) { await reseat(e); }
  e.bytes = entryBytes(v);
  return { bytes: bytes, meta: meta };
}

/**
 * The tables, the ledger and the kernel (the work of an.stats).
 * @param {Object} store
 * @returns {Object}
 */
export function stats(store) {
  return { tables: store.list(), bytes: store.bytes(), wasm: file ? 'loaded' : 'not loaded' };
}

/**
 * Adds the kernel operations to the data worker (the analytics worker file calls it once; nothing is registered by importing this module).
 * @returns {void}
 */
export function registerAnalyticsOps() {
  registerOp('an.put', (m, ctx) => serial(() => putTable(ctx.store, m)));
  registerOp('an.query', (m, ctx) => {
    // newest wins per consumer (a chart's feed, say): a plan without a consumer is never cancelled by another, so two components on one table
    // never drop each other's answers
    const slot = m.consumer === undefined ? null : m.key + '\u001f' + m.consumer;
    if (slot) { latest.set(slot, m.id); }
    return serial(async () => {
      if (slot && latest.get(slot) !== m.id) { return { cancelled: true }; }
      if (slot) { latest.delete(slot); }
      const r = await queryTable(ctx.store, m);
      return { result: r, transfer: [r.bytes] };
    });
  });
  registerOp('an.drop', (m, ctx) => serial(() => { const e = ctx.store.get(m.key); if (e && e.kind === 'kernel') { ctx.store.drop(m.key); } return { dropped: !!e }; }));
  registerOp('an.stats', (m, ctx) => serial(() => stats(ctx.store)));
}
