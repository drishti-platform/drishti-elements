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
/* <drishti-python-runner> under Node with a stand-in DOM and a stand-in runner: what it calls, the preview mark, errors, cancel, and that
   nothing runs by itself. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { defineRunnerElement, RUNNER_ELEMENT, RUNNER_TEXT } from '../../elements/drishti-python/src/drishti_python-element.js';
import { PREVIEW_TEXT, markPreview } from '../../elements/drishti-math/src/drishti_index.js';

class Node_ {
  constructor() { this.kids = []; this.attrs = {}; this.on = {}; this.hidden = false; this.disabled = false; this.className = ''; this._text = ''; this.events = []; }
  set textContent(t) { this._text = String(t); this.kids = []; }
  get textContent() { return this._text + this.kids.map((k) => k.textContent).join(''); }
  appendChild(n) { this.kids.push(n); return n; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(t, f) { this.on[t] = f; }
  dispatchEvent(e) { this.events.push(e); return true; }
  get ownerDocument() { return { createElement: () => new Node_() }; }
}

function make() {
  const m = new Map(), registry = { get: (t) => m.get(t), define: (t, c) => m.set(t, c) };
  const win = { HTMLElement: Node_, customElements: registry, CustomEvent: class { constructor(type, o) { this.type = type; this.detail = o.detail; } } };
  assert.equal(defineRunnerElement(registry, win), true);
  assert.equal(defineRunnerElement(registry, win), false, 'once');
  const el = new (registry.get(RUNNER_ELEMENT))();
  el.setAttribute('function', 'demo.sum');
  el.connectedCallback();
  return el;
}

function runner(answer) {
  const calls = [], listeners = new Set();
  return { calls, listeners, on(t, f) { listeners.add(f); return () => listeners.delete(f); },
    call(name, args, o) { calls.push({ name, args, o }); return answer(o); } };
}

const part = (el, cls) => el.kids.find((k) => k.className === 'drishti-python-' + cls);

test('nothing runs until asked; run() calls the named function with the args and marks the answer as a preview', async () => {
  const el = make(), args = { x: new Float64Array([1, 2]) };
  const r = runner(() => Promise.resolve({ value: new Float64Array(10).fill(1), preview: true, ms: 1, runtime: '314.0.7' }));
  el.runner = r; el.args = args;
  assert.equal(r.calls.length, 0);
  await el.run();
  assert.equal(r.calls[0].name, 'demo.sum'); assert.equal(r.calls[0].args, args);
  const out = part(el, 'result');
  assert.equal(out.getAttribute('data-drishti-preview'), 'true');
  assert.match(out.textContent, /^1, 1, 1, 1, 1, 1, 1, 1, … \(10\)Preview$/);
  assert.equal(out.kids[0].className, 'drishti-preview-mark');
  assert.deepEqual(el.events.map((e) => e.type), ['drishti:result']);
  el.args = {};
  assert.equal(out.textContent, '', 'new arguments take the old answer away');
  assert.equal(out.getAttribute('data-drishti-preview'), null);
});

test('a failure is said in the status line and as drishti:error; no runner is an error too', async () => {
  const el = make();
  await assert.rejects(el.run(), /no runner/);
  el.runner = runner(() => Promise.reject(new Error('division by zero')));
  await assert.rejects(el.run(), /division by zero/);
  assert.equal(part(el, 'status').textContent, 'division by zero');
  assert.equal(part(el, 'result').textContent, '');
  assert.equal(part(el, 'run').disabled, false);
  assert.deepEqual(el.events.map((e) => e.type), ['drishti:error', 'drishti:error']);
});

test('cancel and leaving the page abort the call; its late outcome changes nothing', async () => {
  const el = make(), ends = [];
  el.runner = runner((o) => new Promise((resolve, reject) => { ends.push(o.signal); o.signal.addEventListener('abort', () => reject(new Error('cancelled'))); }));
  const first = el.run();
  assert.equal(part(el, 'cancel').hidden, false);
  part(el, 'cancel').on.click();
  await assert.rejects(first, /cancelled/);
  assert.equal(ends[0].aborted, true); assert.equal(part(el, 'status').textContent, 'Cancelled'); assert.equal(part(el, 'cancel').hidden, true);
  const second = el.run();
  el.disconnectedCallback();
  await assert.rejects(second, /cancelled/);
  assert.equal(ends[1].aborted, true);
  assert.equal(el.runner.listeners.size, 0);
  assert.deepEqual(el.events, []);
});

test("the answer's mark is drishti-math's preview mark: the same class, words, title and description", async () => {
  assert.equal(RUNNER_TEXT.preview, PREVIEW_TEXT.label);
  assert.equal(RUNNER_TEXT.official, PREVIEW_TEXT.description);
  const el = make();
  el.runner = runner(() => Promise.resolve({ value: 1, preview: true, ms: 1, runtime: 'x' }));
  await el.run();
  const theirs = new Node_();
  markPreview(theirs);
  const out = part(el, 'result'), mine = out.kids[0], want = theirs.kids[0];
  assert.equal(out.getAttribute('data-drishti-preview'), theirs.getAttribute('data-drishti-preview'));
  assert.deepEqual([mine.className, mine.textContent, mine.attrs], [want.className, want.textContent, want.attrs]);
});
