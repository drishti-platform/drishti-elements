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
/* <drishti-python-runner>: one declared Python function as an element (preview). The host sets what may run (the property `host`, the
   options of PythonRunner: runtimeBase, functions, workerUrl; or `runner`, one it already has) and the arguments (`args`, with typed
   arrays). The library drishti-python-element defines it when it loads:
   Drishti.elements.load('drishti-python-element'). The attribute `function` only names a function of that table: no attribute names a file or carries code. Nothing runs until
   run() or the button; the answer is shown marked "Preview" (the official figure is the server's). No shadow root; text only, no markup. */
import { tx } from '../../drishti-kernel/src/drishti_index.js';
import { PythonRunner } from '../../drishti-python/src/drishti_index.js';

/** The element's tag name. */
export const RUNNER_ELEMENT = 'drishti-python-runner';

/** The element's words in English: the keys of the page's word table (tx). The mark's two are drishti-math's preview marker's. */
export const RUNNER_TEXT = Object.freeze({
  run: 'Run', cancel: 'Cancel', running: 'Running…', cancelled: 'Cancelled', preview: 'Preview',
  official: 'Computed in the browser as a preview; the official figure comes from the server.'
});

const SHOWN = 8;   // the most entries of an array written out

/** @private a result as one line of text */
function describe(v) {
  if (ArrayBuffer.isView(v)) {
    const head = Array.from(v.subarray(0, SHOWN)).join(', ');
    return v.length > SHOWN ? head + ', … (' + v.length + ')' : head;
  }
  if (v && typeof v === 'object') {
    if (v.shape && ArrayBuffer.isView(v.data)) { return v.shape.join(' × ') + ': ' + describe(v.data); }
    return Object.keys(v).map((k) => k + ': ' + describe(v[k])).join('; ');
  }
  return String(v);
}

/**
 * Defines <drishti-python-runner> in a registry (once; a host calls it).
 * @param {CustomElementRegistry} [registry] default: the window's
 * @param {Window} [win] the window whose HTMLElement the element extends
 * @returns {boolean} whether it was defined now
 */
export function defineRunnerElement(registry, win) {
  const w = win || (typeof window !== 'undefined' ? window : null);
  const reg = registry || (w && w.customElements);
  if (!w || !reg || reg.get(RUNNER_ELEMENT)) { return false; }
  class DrishtiPythonRunnerElement extends w.HTMLElement {
    static get observedAttributes() { return ['function', 'label']; }

    constructor() { super(); this._runner = null; this._host = null; this._args = {}; this.parts = null; this.abort = null; this.off = []; }

    connectedCallback() { this.build(); }

    disconnectedCallback() { this.cancel(); this.unlisten(); }

    attributeChangedCallback(name, old, value) {
      if (old === value) { return; }
      if (name === 'function') { this.cancel(); this.clear(); }
      if (this.parts) { this.words(); }
    }

    set host(o) { this.cancel(); this.unlisten(); this._host = o || null; this._runner = null; }

    get host() { return this._host; }

    set runner(r) { this.cancel(); this.unlisten(); this._runner = r || null; }

    get runner() {
      if ((!this._runner || this._runner.disposed) && this._host) { this.unlisten(); this._runner = PythonRunner.shared(this._host); }
      return this._runner;
    }

    set args(a) { this._args = a || {}; this.clear(); }

    get args() { return this._args; }

    /** @private */
    build() {
      if (this.parts) { return; }
      const d = this.ownerDocument, make = (tag, cls) => { const n = d.createElement(tag); n.className = 'drishti-python-' + cls; this.appendChild(n); return n; };
      const p = (this.parts = { run: make('button', 'run'), stop: make('button', 'cancel'), status: make('span', 'status'), out: make('output', 'result') });
      p.run.setAttribute('type', 'button'); p.stop.setAttribute('type', 'button'); p.status.setAttribute('role', 'status');
      p.stop.hidden = true;
      p.run.addEventListener('click', () => { this.run().catch(() => {}); });   // silent: the status line and drishti:error say it
      p.stop.addEventListener('click', () => this.cancel());
      this.words();
    }

    /** @private */
    words() {
      this.parts.run.textContent = this.getAttribute('label') || tx(RUNNER_TEXT.run);
      this.parts.stop.textContent = tx(RUNNER_TEXT.cancel);
    }

    /** @private */
    say(text) { if (this.parts) { this.parts.status.textContent = text; } }

    /** @private takes the shown answer (and its mark) away */
    clear() {
      if (!this.parts) { return; }
      this.parts.out.textContent = '';
      this.parts.out.removeAttribute('data-drishti-preview');
      this.say('');
    }

    /** @private */
    show(value) {
      const out = this.parts.out, mark = this.ownerDocument.createElement('span');
      out.textContent = describe(value);
      out.setAttribute('data-drishti-preview', 'true');
      mark.className = 'drishti-preview-mark';
      mark.textContent = tx(RUNNER_TEXT.preview);
      mark.setAttribute('title', tx(RUNNER_TEXT.official));
      mark.setAttribute('aria-description', tx(RUNNER_TEXT.official));
      out.appendChild(mark);
    }

    /** @private */
    busy(on) { if (this.parts) { this.parts.run.disabled = on; this.parts.stop.hidden = !on; this.setAttribute('aria-busy', String(on)); } }

    /** @private */
    unlisten() { this.off.splice(0).forEach((f) => f()); }

    /** @private */
    send(event) { this.dispatchEvent(event); }

    /** @private */
    failed(detail) { this.send(new w.CustomEvent('drishti:error', { detail, bubbles: true })); }

    /** @private */
    answered(detail) { this.send(new w.CustomEvent('drishti:result', { detail, bubbles: true })); }

    /**
     * Runs the function named by the attribute `function` with `args`; a run already going is cancelled. Resolves with the runner's
     * frozen answer and rejects with its PythonError.
     * @returns {Promise<{value: *, preview: boolean, ms: number, runtime: string}>}
     */
    run() {
      this.build();
      this.cancel();
      const r = this.runner, name = this.getAttribute('function') || '';
      if (!r) { const err = new Error('no runner is set for this element'); this.say(err.message); this.failed({ error: err }); return Promise.reject(err); }
      if (!this.off.length) { this.off.push(r.on('progress', (e) => { if (this.abort) { this.say(e.text); } })); }
      const abort = (this.abort = new AbortController());
      this.clear();
      this.busy(true);
      this.say(tx(RUNNER_TEXT.running));
      return r.call(name, this._args, { signal: abort.signal }).then((answer) => {
        if (this.abort === abort) { this.abort = null; this.busy(false); this.say(''); this.show(answer.value); this.answered({ name, answer }); }
        return answer;
      }, (error) => {
        if (this.abort === abort) { this.abort = null; this.busy(false); this.say(error.message); this.failed({ name, error }); }
        throw error;
      });
    }

    /** Cancels the run in progress (a running call ends the worker, as PythonRunner does). */
    cancel() {
      const a = this.abort;
      if (!a) { return; }
      this.abort = null;
      a.abort();
      this.busy(false);
      this.say(tx(RUNNER_TEXT.cancelled));
    }
  }
  reg.define(RUNNER_ELEMENT, DrishtiPythonRunnerElement);
  return true;
}

/**
 * Defines the element in a window, as a library's install does (the web-component contract reads the part through it).
 * @param {Window} [root]
 * @returns {boolean} whether it was defined now
 */
export function install(root) { return defineRunnerElement(root && root.customElements, root); }

/**
 * One declared Python function, run in the browser as a preview.
 * @element drishti-python-runner
 * @fires drishti:result {{ name: string, answer: object }} The answer arrived; `detail.answer` is the runner's frozen preview answer.
 * @fires drishti:error {{ name: string, error: Error }} The run failed.
 * @attr function {string} The name of a function in the host's table.
 * @attr label {string} The words of the run button.
 * @prop host {object} The options of PythonRunner, set by the host.
 * @prop runner {object} A PythonRunner the host already has.
 * @prop args {object} The arguments by name, with typed arrays.
 * @method run Runs the function.
 * @method cancel Cancels the run.
 */
