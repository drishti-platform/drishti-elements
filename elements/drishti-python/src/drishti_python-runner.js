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
/* drishti-python, the runner (preview): calls a host-declared Python function by name in the Python worker (Pyodide), one call at a time,
   off the page's thread. The host sets the runtime's address, the function table and the worker's address; a page or a Sutra cannot name a
   file. Every answer is a preview ({preview: true}): the official figure is the server's.

   A call's limit (timeoutMs) counts from the moment the worker has prepared the function (its file fetched and checked, its packages loaded:
   that part has the start-up limit). Cancelling or timing out the RUNNING call ends the worker (Pyodide's interrupt needs SharedArrayBuffer, hence cross-origin isolation, which
   a host page does not have); a cancelled queued call leaves the queue; the other calls go to a fresh worker. Start-up has its own limit.
   The worker ends after idleMs without a call (the tab gets its memory back). No fallback inside: when the runtime cannot start the runner
   says 'unavailable' and the caller chooses drishti-math or the server. */
import { EventBus, staticUrl, trustedScriptUrl, provided, provide } from '../../drishti-kernel/src/drishti_index.js';
import { PythonError, functionTable, checkValue, byteSize, buffersOf, freezeValue } from './drishti_python-shapes.js';

/** The worker's file, relative to the static root. */
export const PYTHON_WORKER = 'elements/drishti-python/drishti_python-worker.js';
/** The runner's states. */
export const PYTHON_STATES = Object.freeze(['off', 'loading', 'ready', 'busy', 'unavailable']);

const START_MS = 60000;

/** Runs declared Python functions in a worker. */
export class PythonRunner {
  /**
   * @param {{runtimeBase: string, functions: (Array<Object>|Object), workerUrl?: string, idleMs?: number, maxBytes?: number, startMs?: number,
   *   Worker?: function}} o runtimeBase, functions and workerUrl are host-set (the runtime's address, e.g. /pyodide/314.0.7/; the table;
   *   the worker's address, default the static one); idleMs: end the worker after this long without a call (default 300000);
   *   maxBytes: the most an argument set or a result may carry (default 32 MiB); startMs: the start-up limit (default 60000);
   *   Worker: the class to start (tests)
   */
  constructor(o) {
    o = o || {};
    this.o = o;
    this.table = functionTable(o.functions || []);
    this.idleMs = o.idleMs === undefined ? 300000 : o.idleMs;
    this.maxBytes = o.maxBytes === undefined ? 32 << 20 : o.maxBytes;
    this.startMs = o.startMs === undefined ? START_MS : o.startMs;
    this.events = new EventBus();
    this.state = 'off';
    this.runtime = null;
    this.queue = [];
    this.current = null;
    this.w = null;
    this.next = 1;
    this.booting = null;
    this.idle = null;
    this.disposed = false;
    this.why = null;
  }

  /**
   * The page's one runner (the kernel registry keeps it): the first call makes it with these options, later calls answer the same one.
   * @param {Object} o as the constructor's
   * @returns {PythonRunner}
   */
  static shared(o) {
    const have = provided('python.runner', 'page');
    if (have && !have.disposed) { return have; }
    const r = new PythonRunner(o);
    provide('python.runner', 'page', r, { replace: true });
    return r;
  }

  /**
   * Listens to 'state' ({state, why}) or 'progress' ({text}).
   * @param {string} type
   * @param {function(Object): void} fn
   * @returns {function(): void} stops listening
   */
  on(type, fn) { return this.events.on(type, fn); }

  /**
   * The functions the host declared, by name.
   * @returns {string[]}
   */
  names() { return Object.keys(this.table).sort(); }

  /** @private */
  setState(state, why) {
    if (this.state === state) { return; }
    this.state = state;
    if (why !== undefined) { this.why = why; }
    this.events.emit('state', { state, why: this.why });
  }

  /** @private the runtime is not to be had on this page: said once, sticky */
  giveUp(why) {
    this.kill();
    this.setState('unavailable', why);
    const err = new PythonError('Python is not available here: ' + why, { code: 'unavailable' });
    if (this.booting) { const b = this.booting; this.booting = null; clearTimeout(b.timer); b.reject(err); }
    if (this.current) { this.current.reject(err); this.current = null; }
    this.queue.splice(0).forEach((j) => j.reject(err));
  }

  /** @private ends the worker (no state change) */
  kill() {
    clearTimeout(this.idle); this.idle = null;
    if (this.w) { try { this.w.terminate(); } catch (e) { /* gone */ } this.w = null; }
    if (this.current) { clearTimeout(this.current.timer); }
  }

  /** @private starts the worker and the runtime; resolves when ready */
  start() {
    if (this.state === 'unavailable') { return Promise.reject(new PythonError('Python is not available here: ' + this.why, { code: 'unavailable' })); }
    if (this.w && this.state !== 'loading') { return Promise.resolve(); }
    if (this.booting) { return this.booting.promise; }
    const b = {};
    b.promise = new Promise((resolve, reject) => { b.resolve = resolve; b.reject = reject; });
    b.promise.catch(() => {});   // silent: every caller of start() gets this promise and hears the failure; this only keeps it from being unhandled
    this.booting = b;
    const W = this.o.Worker || (typeof Worker !== 'undefined' ? Worker : null);
    if (!this.o.runtimeBase) { this.giveUp('no runtime is set for this page'); return b.promise; }
    if (!W) { this.giveUp('this browser has no workers'); return b.promise; }
    this.setState('loading');
    try {
      this.w = new W(trustedScriptUrl(this.o.workerUrl || staticUrl(PYTHON_WORKER)), { type: 'module' });
    } catch (e) { this.giveUp('the worker could not start (' + String((e && e.message) || e) + ')'); return b.promise; }
    const w = this.w;
    w.onmessage = (e) => { if (w === this.w) { this.heard(e.data || {}); } };
    w.onerror = (ev) => { if (ev && ev.preventDefault) { ev.preventDefault(); } if (w === this.w) { this.crashed(ev && ev.message); } };
    const t0 = Date.now();
    b.id = this.next++;
    b.timer = setTimeout(() => { if (this.booting === b) { this.giveUp('the runtime did not start within ' + Math.round(this.startMs / 1000) + ' s'); } }, this.startMs);
    b.t0 = t0;
    w.postMessage({ id: b.id, name: 'drishti.init', args: { runtime: this.o.runtimeBase, functions: Object.values(this.table) } });
    return b.promise;
  }

  /** @private a message of the worker */
  heard(m) {
    if (m.progress !== undefined) { this.events.emit('progress', { text: String(m.progress) }); return; }
    const b = this.booting;
    if (b && m.id === b.id) {
      clearTimeout(b.timer);
      if (!m.ok) { this.giveUp('the runtime could not start (' + ((m.error && m.error.message) || 'unknown') + ')'); return; }   // giveUp rejects b
      this.booting = null;
      this.runtime = (m.value && m.value.runtime) || null;
      this.setState('ready');
      b.resolve();
      this.pump();
      return;
    }
    const j = this.current;
    if (!j || m.id !== j.id) { return; }
    clearTimeout(j.timer);
    if (m.started) {                       // prepared (file fetched and checked, packages loaded): the call's own limit starts now
      j.timer = setTimeout(() => this.stopCurrent(new PythonError(j.name + ': no answer within ' + j.timeoutMs + ' ms (the worker was ended)', { code: 'timeout' })), j.timeoutMs);
      return;
    }
    this.current = null;
    if (j.signal && j.onAbort) { j.signal.removeEventListener('abort', j.onAbort); }
    if (m.ok) {
      if (byteSize(m.value) > this.maxBytes) { j.reject(new PythonError(j.name + ': the result is larger than ' + this.maxBytes + ' bytes', { code: 'too-big' })); } else {
        j.resolve(freezeValue({ value: m.value, preview: true, ms: m.ms, runtime: this.runtime }, true));
      }
    } else {
      const e = m.error || {};
      if (e.fatal) {                       // the interpreter is broken (a wasm trap, Pyodide's fatal error): never kept as ready; the next call starts afresh
        j.reject(new PythonError(j.name + ': the Python runtime failed and the worker was ended (' + (e.message || 'fatal') + '): run again', { code: 'error' }));
        this.kill();
        this.setState('off');
        this.pump();
        return;
      }
      j.reject(new PythonError(e.message || 'the Python function failed', { pythonType: e.pythonType, line: e.line, detail: e.detail, code: e.pythonType ? 'python' : (e.name === 'PythonError' ? 'shape' : 'error') }));
    }
    this.setState('ready');
    this.pump();
  }

  /** @private the worker died: before ready the runtime is unavailable; while running, the call is tried once more on a fresh worker */
  crashed(why) {
    if (this.state === 'loading') { this.giveUp('the worker failed to load' + (why ? ' (' + why + ')' : '')); return; }
    const j = this.current;
    this.kill();
    this.current = null;
    this.setState('off');
    if (j) {
      if (j.moved) { j.reject(new PythonError(j.name + ': the worker stopped and the arrays moved to it are gone: run again', { code: 'run-again' })); } else if (j.tries > 1) {
        j.reject(new PythonError(j.name + ': the worker stopped twice on this call', { code: 'error' }));
      } else { this.queue.unshift(j); }
    }
    this.pump();
  }

  /** @private the next call, if any and if the worker is free */
  pump() {
    if (this.current || this.disposed || this.state === 'unavailable') { return; }
    clearTimeout(this.idle); this.idle = null;
    if (!this.queue.length) {
      if (this.w && this.idleMs > 0) { this.idle = setTimeout(() => { if (!this.current && !this.queue.length) { this.kill(); this.setState('off'); } }, this.idleMs); }
      return;
    }
    if (this.state !== 'ready') { this.start().catch(() => {}); return; }   // silent: a failed start rejects every queued call (giveUp)
    const j = this.queue.shift();
    this.current = j;
    j.id = this.next++;
    j.tries = (j.tries || 0) + 1;
    this.setState('busy');
    const transfer = j.transfer ? buffersOf(j.args) : [];
    j.moved = transfer.length > 0;
    // preparing a function (its file, its packages: SciPy is 14 MB) has the start-up limit; the call's limit starts when the worker says started
    j.timer = setTimeout(() => this.stopCurrent(new PythonError(j.name + ': not prepared within ' + Math.round(this.startMs / 1000) + ' s (the worker was ended)', { code: 'timeout' })), this.startMs);
    try { this.w.postMessage({ id: j.id, name: j.name, args: j.args }, transfer); } catch (e) {
      clearTimeout(j.timer); this.current = null; j.reject(new PythonError(String((e && e.message) || e), { code: 'error' })); this.setState('ready'); this.pump();
    }
  }

  /** @private the running call is ended with the worker; the queue goes to a fresh worker */
  stopCurrent(err) {
    const j = this.current;
    if (!j) { return; }
    clearTimeout(j.timer);
    this.current = null;
    if (j.signal && j.onAbort) { j.signal.removeEventListener('abort', j.onAbort); }
    this.kill();
    this.setState('off');
    j.reject(err);
    this.pump();
  }

  /**
   * Starts the runtime before the first call (optional).
   * @param {{signal?: AbortSignal}} [o]
   * @returns {Promise<void>} rejects with a PythonError (code 'unavailable' or 'cancelled')
   */
  warm(o) {
    if (this.disposed) { return Promise.reject(new PythonError('the Python runner was disposed', { code: 'cancelled' })); }
    const signal = o && o.signal;
    if (signal && signal.aborted) { return Promise.reject(new PythonError('cancelled', { code: 'cancelled' })); }
    const p = this.start();
    if (!signal) { return p; }
    return new Promise((resolve, reject) => {
      const onAbort = () => reject(new PythonError('cancelled', { code: 'cancelled' }));
      signal.addEventListener('abort', onAbort, { once: true });
      p.then((v) => { signal.removeEventListener('abort', onAbort); resolve(v); }, (e) => { signal.removeEventListener('abort', onAbort); reject(e); });
    });
  }

  /**
   * Calls a declared function, e.g. call('risk.var_preview', {pnl: Float64Array, level: 0.99}). The arguments are checked against the
   * declaration on the page; typed arrays are copied, or moved with transfer: true (do not use them after). Resolves with a frozen
   * {value, preview: true, ms, runtime}; rejects with a PythonError whose code says why (python, shape, too-big, timeout, cancelled,
   * unavailable, run-again).
   * @param {string} name
   * @param {Object} args
   * @param {{signal?: AbortSignal, timeoutMs?: number, transfer?: boolean}} [o] timeoutMs: at most the declaration's
   * @returns {Promise<{value: *, preview: boolean, ms: number, runtime: string}>}
   */
  call(name, args, o) {
    o = o || {};
    if (this.disposed) { return Promise.reject(new PythonError('the Python runner was disposed', { code: 'cancelled' })); }
    const f = this.table[name];
    if (!f) { return Promise.reject(new PythonError('no Python function ' + name + ' is declared on this page', { code: 'shape' })); }
    try { checkValue(args, f.in, 'the arguments of ' + name); } catch (e) { return Promise.reject(e); }
    if (byteSize(args) > this.maxBytes) { return Promise.reject(new PythonError(name + ': the arguments are larger than ' + this.maxBytes + ' bytes', { code: 'too-big' })); }
    if (o.signal && o.signal.aborted) { return Promise.reject(new PythonError('cancelled', { code: 'cancelled' })); }
    const timeoutMs = Math.min(f.timeoutMs, Number.isFinite(o.timeoutMs) && o.timeoutMs > 0 ? o.timeoutMs : f.timeoutMs);
    return new Promise((resolve, reject) => {
      const j = { name, args, transfer: !!o.transfer, timeoutMs, signal: o.signal || null, resolve, reject };
      if (j.signal) {
        j.onAbort = () => {
          const err = new PythonError(name + ': cancelled', { code: 'cancelled' });
          const i = this.queue.indexOf(j);
          if (i >= 0) { this.queue.splice(i, 1); reject(err); return; }
          if (this.current === j) { this.stopCurrent(err); }
        };
        j.signal.addEventListener('abort', j.onAbort, { once: true });
      }
      this.queue.push(j);
      this.pump();
    });
  }

  /**
   * Ends the worker for good; every waiting call rejects (code 'cancelled').
   * @returns {void}
   */
  dispose() {
    if (this.disposed) { return; }
    this.disposed = true;
    const err = new PythonError('the Python runner was disposed', { code: 'cancelled' });
    const j = this.current;
    this.kill();
    this.current = null;
    if (j) { j.reject(err); }
    if (this.booting) { clearTimeout(this.booting.timer); this.booting.reject(err); this.booting = null; }
    this.queue.splice(0).forEach((q) => q.reject(err));
    this.setState('off');
    if (provided('python.runner', 'page') === this) { provide('python.runner', 'page', null, { replace: true }); }
  }
}
