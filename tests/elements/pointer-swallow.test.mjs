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
/* The hub's drag: the click that ends a drag is swallowed, and only that one. A press that follows at once (before the timer that takes the swallower
   off has run, as on a busy page) is a new pointerdown, which takes it off, so its click is never lost. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { trackPointer } from '../../elements/drishti-kernel/src/drishti_index.js';

function fakeDoc() {
  const L = {}, timers = [];
  const doc = { addEventListener: (t, f) => { (L[t] = L[t] || []).push(f); }, removeEventListener: (t, f) => { L[t] = (L[t] || []).filter((x) => x !== f); },
    defaultView: { setTimeout: (f) => timers.push(f) } };
  doc.fire = (t, ev) => { ev = Object.assign({ stopPropagation() { this.stopped = true; }, preventDefault() {} }, ev); (L[t] || []).slice().forEach((f) => f(ev)); return ev; };
  doc.timers = timers;
  return doc;
}
const press = (doc) => ({ target: { ownerDocument: doc }, pointerId: 1, clientX: 0, clientY: 0 });

test('the click that ends a drag is swallowed', () => {
  const doc = fakeDoc(), ended = [];
  trackPointer(press(doc), { move() {}, end: (e, c, m) => ended.push(m) });
  doc.fire('pointermove', { pointerId: 1, clientX: 40, clientY: 0 });
  doc.fire('pointerup', { pointerId: 1, clientX: 40, clientY: 0 });
  assert.deepEqual(ended, [true]);
  assert.equal(doc.fire('click', {}).stopped, true, 'the drag\'s own click');
  doc.timers.forEach((f) => f());
  assert.notEqual(doc.fire('click', {}).stopped, true, 'the timer took it off');
});

test('a click after a quick new press is not lost, though the timer has not run', () => {
  const doc = fakeDoc();
  trackPointer(press(doc), { move() {}, end() {} });
  doc.fire('pointermove', { pointerId: 1, clientX: 40, clientY: 0 });
  doc.fire('pointerup', { pointerId: 1 });
  doc.fire('pointerdown', { pointerId: 2 });               // the next press, before the 0 ms timer
  assert.notEqual(doc.fire('click', {}).stopped, true);
});

test('a press that did not move swallows nothing', () => {
  const doc = fakeDoc();
  trackPointer(press(doc), { move() {}, end() {} });
  doc.fire('pointerup', { pointerId: 1 });
  assert.notEqual(doc.fire('click', {}).stopped, true);
});
