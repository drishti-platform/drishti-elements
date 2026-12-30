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
/* The page's side of drishti-analytics (FD-2b section 6, JS API): AnalyticsRunner, built over a DataWorker started on the analytics worker file, so
   the page has one data worker and can hand the same DataWorker to any component that takes one.

   Preview and OFF as shipped: a runner does nothing unless the page that builds it says `enabled: true` (state `off`); without a worker or without
   WebAssembly its state is `unavailable` and every call is refused in words, so the component keeps its server source (FD-2b A3: there is no
   JavaScript stand-in). Page-held tables only in this release: the rows a page hands over by transfer (Arrow IPC bytes, or typed arrays); nothing here
   fetches data.

   A running plan cannot be stopped except by ending the worker: at its time limit (10 s by default) the worker is ended and started again; a table
   made with `load` comes back on its next use (load() gives its rows again), any other answers AN-410 "the table is gone; give it again". */
import { staticUrl } from '../../drishti-kernel/src/drishti_index.js';
import { DataWorker, arrowLib, streamTable } from '../../drishti-data-core/src/drishti_index.js';
import { AnalyticsError, checkPlan } from './drishti_analytics-plan.js';

/** The analytics worker's file, relative to the static root. */
export const ANALYTICS_WORKER = 'elements/drishti-analytics/drishti_analytics-worker.js';
/** The default time limit of a plan, in ms. */
export const PLAN_TIMEOUT_MS = 10000;

/**
 * An error from the worker (`<words> [AN-xxx]`) as an AnalyticsError.
 * @param {*} e
 * @returns {Error}
 */
export function workerError(e) {
  const m = /^([\s\S]*?)\s*\[(AN-\d{3})\]$/.exec(String((e && e.message) || e));
  return m ? new AnalyticsError(m[2], m[1]) : e;
}

/** @private the buffers of columns, each once, to move to the worker */
function buffersOf(columns) {
  const set = new Set();
  Object.keys(columns).forEach((k) => {                                                /* plan */
    const v = columns[k];
    const a = v && v.matrix ? v.matrix : ArrayBuffer.isView(v) ? v : null;
    if (a && !(typeof SharedArrayBuffer !== 'undefined' && a.buffer instanceof SharedArrayBuffer)) { set.add(a.buffer); }
  });
  return Array.from(set);
}

/** Tables and plans in the analytics worker. */
export class AnalyticsRunner {
  /**
   * @param {{enabled: boolean, workerUrl: string, Worker: function, Arrow: Object, caps: {rows: number, mb: number, pageMb: number}, timeoutMs: number}} [o]
   *   enabled: the page turns the preview on (default false: state `off`); workerUrl: the worker's address (default the static one); Worker: a
   *   constructor (a test's); Arrow: Arrow JS for reading answers (default the vendored one); caps: the host's caps within the library's ceilings;
   *   timeoutMs: a plan's time limit
   */
  constructor(o) {
    this.o = Object.assign({ enabled: false, timeoutMs: PLAN_TIMEOUT_MS }, o);
    this.next = 1;
    this.known = new Map();                                                             // id -> {handle, input-maker (load), gone}
    this.lastBytes = 0;
    this.dw = null;
    if (!this.o.enabled) { this.state = 'off'; return; }
    if (typeof WebAssembly !== 'object' && !this.o.Worker) { this.state = 'unavailable'; return; }
    this.start();
  }

  /** @private starts (or starts again) the worker */
  start() {
    this.dw = new DataWorker({ url: this.o.workerUrl || staticUrl(ANALYTICS_WORKER), Worker: this.o.Worker });
    this.state = this.dw.usesWorker() ? 'ready' : 'unavailable';
  }

  /** @private refuses every call when the runner is off or unavailable */
  usable() {
    if (this.state === 'off') { throw new AnalyticsError('AN-503', 'the analytics preview is off on this page'); }
    if (this.state !== 'ready' || !this.dw || !this.dw.usesWorker()) { this.state = 'unavailable'; throw new AnalyticsError('AN-503', 'the analytics worker is unavailable here (no worker or no WebAssembly): use the server source'); }
  }

  /**
   * The DataWorker the runner is built on (the one data worker of the page), or null when off or unavailable.
   * @returns {?DataWorker}
   */
  get dataWorker() { return this.state === 'ready' ? this.dw : null; }

  /** @private an operation in the worker, with its refusal as an AnalyticsError */
  op(op, key, payload, transfer) { return this.dw.run(op, key, payload, transfer).catch((e) => { throw workerError(e); }); }

  /**
   * A page-held table, from Arrow IPC bytes or typed arrays; both are transferred (the page cannot use them after).
   * @param {{arrow: ArrayBuffer, columns: Object<string, *>, name: string, load: function(): ({arrow: ArrayBuffer}|{columns: Object})}} input
   *   arrow or columns (see tableFromColumns for the column forms); name: for the ledger; load: gives the rows again after a worker restart
   * @returns {Promise<{id: string, name: string, rows: number, origin: string, preview: boolean, bytes: number, columns: Array<{name: string, kind: string}>}>}
   */
  async table(input) {
    this.usable();
    const id = 't' + this.next++;
    const d = await this.put(id, input);
    this.known.set(id, { load: input.load || null, gone: false, name: d.name });
    return d;
  }

  /** @private */
  put(id, input) {
    const payload = { name: input.name || id, caps: this.o.caps };
    let transfer;
    if (input.arrow) { payload.bytes = input.arrow; transfer = [input.arrow]; } else { payload.columns = input.columns; transfer = buffersOf(input.columns || {}); }
    return this.op('an.put', id, payload, transfer).then((d) => Object.freeze(d));
  }

  /**
   * Runs a plan over a table: the answer as a ColumnTable with its metadata (frozen). Refused in words (AnalyticsError with its code).
   * @param {{id: string}|string} t the table (what table() gave, or its id)
   * @param {Object} plan the plan (version 1)
   * @param {{signal: AbortSignal, timeoutMs: number, consumer: string}} [o] consumer: a name for one component; its newer plan on the same table
   *   cancels its older one still waiting (the answer is {meta: {cancelled: true}}); without it no plan is cancelled by another
   * @returns {Promise<{table: Object, meta: Object}>}
   */
  async query(t, plan, o) {
    this.usable();
    o = o || {};
    checkPlan(plan);                                                                     // refused on the page before anything is posted
    const id = typeof t === 'string' ? t : t.id, k = this.known.get(id);
    if (!k) { throw new AnalyticsError('AN-410', 'the table is gone; give it again'); }
    if (k.gone) {
      if (!k.load) { throw new AnalyticsError('AN-410', 'the table is gone; give it again'); }
      await this.put(id, Object.assign({ name: k.name }, await k.load()));
      k.gone = false;
    }
    const limit = o.timeoutMs || this.o.timeoutMs;
    let timer = null, onAbort = null;
    const run = this.op('an.query', id, o.consumer === undefined ? { plan: plan } : { plan: plan, consumer: String(o.consumer) });
    const stop = new Promise((resolve, reject) => {
      timer = setTimeout(() => { reject(new AnalyticsError('AN-408', 'the plan ran past its time limit (' + Math.round(limit / 1000) + ' s); the worker was started again')); run.catch(() => undefined); this.restart(); }, limit);     // silent: the late answer of the ended worker is dropped; the caller has AN-408
      if (o.signal) {
        onAbort = () => { const e = new Error('aborted'); e.name = 'AbortError'; reject(e); };
        if (o.signal.aborted) { onAbort(); } else { o.signal.addEventListener('abort', onAbort); }
      }
    });
    try {
      const r = await Promise.race([run, stop]);
      if (r && r.cancelled) { return Object.freeze({ table: null, meta: Object.freeze({ cancelled: true }) }); }
      const table = await streamTable(r.bytes, { Arrow: await arrowLib(this.o.Arrow) });
      return Object.freeze({ table: table, meta: Object.freeze(r.meta) });
    } finally {
      clearTimeout(timer);
      if (o.signal && onAbort) { o.signal.removeEventListener('abort', onAbort); }
    }
  }

  /**
   * Ends the worker and starts it again: every table is gone (one made with load comes back on its next use).
   * @returns {void}
   */
  restart() {
    if (this.dw) { this.dw.destroy(); }
    this.known.forEach((k) => { k.gone = true; });                                    /* plan */
    this.start();
  }

  /**
   * Drops a table (its instance and memory go with it).
   * @param {{id: string}|string} t
   * @returns {Promise<void>}
   */
  async drop(t) {
    const id = typeof t === 'string' ? t : t.id;
    this.known.delete(id);
    if (this.state === 'ready') { await this.op('an.drop', id, {}); }
  }

  /**
   * The tables and the ledger as the worker holds them.
   * @returns {Promise<{tables: Object[], bytes: number}>}
   */
  async stats() {
    this.usable();
    const s = await this.op('an.stats', undefined, {});
    this.lastBytes = s.bytes;
    return s;
  }

  /**
   * The tables this runner made (ids and names; stats() has the worker's figures).
   * @returns {Array<{id: string, name: string, gone: boolean}>}
   */
  get tables() { return Array.from(this.known, ([id, k]) => ({ id: id, name: k.name, gone: k.gone })); }     /* plan */

  /**
   * The ledger's bytes at the last stats().
   * @returns {number}
   */
  get bytes() { return this.lastBytes; }

  /**
   * Ends the worker; the runner is off after.
   * @returns {void}
   */
  dispose() { if (this.dw) { this.dw.destroy(); this.dw = null; } this.known.clear(); this.state = 'off'; }
}
