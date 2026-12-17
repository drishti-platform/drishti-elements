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
import test from 'node:test';
import assert from 'node:assert/strict';
import { pace } from '../../elements/drishti-kernel/src/drishti_index.js';

/** A fake clock and frame timer (a frame every 16 ms) and a fake document. */
function world() {
  const w = { t: 0, q: [], hidden: false, ls: [] };
  globalThis.requestAnimationFrame = (f) => { w.q.push(f); return w.q.length; };
  globalThis.document = { get hidden() { return w.hidden; }, addEventListener: (n, f) => { w.ls.push(f); }, removeEventListener: () => {} };
  w.now = () => w.t;
  w.advance = (ms, each) => { for (let end = w.t + ms; w.t < end;) { w.t += 16; if (each) { each(); } const q = w.q; w.q = []; q.forEach((f) => f()); } };
  w.show = () => { w.hidden = false; w.ls.forEach((f) => f()); };
  return w;
}

test('pace: 100 pushes in a second draw at most 4 + 1 times, the last value last, never an older one after a newer', () => {
  const w = world(), seen = [];
  const p = pace((v) => seen.push(v), { now: w.now });
  let i = 0;
  w.advance(1000, () => { for (let k = 0; k < 2 && i < 100; k++) { p.push(++i); } });
  w.advance(400);
  assert.ok(seen.length <= 5 && seen.length >= 3, 'draws: ' + seen.length);
  assert.equal(seen[seen.length - 1], 100);
  assert.deepEqual(seen, seen.slice().sort((a, b) => a - b));
  assert.equal(seen[0], 1, 'the leading edge draws at once');
});

test('pace: a hidden tab draws nothing, then the newest once on return', () => {
  const w = world(), seen = [];
  const p = pace((v) => seen.push(v), { now: w.now });
  w.hidden = true;
  [1, 2, 3].forEach((v) => p.push(v));
  w.advance(1000);
  assert.deepEqual(seen, []);
  w.show();
  w.advance(100);
  assert.deepEqual(seen, [3]);
});

test('pace: minMs sets the rate, cancel drops what waits', () => {
  const w = world(), seen = [];
  const p = pace((v) => seen.push(v), { now: w.now, minMs: 100 });
  let i = 0;
  w.advance(1000, () => { p.push(++i); });
  assert.ok(seen.length >= 9 && seen.length <= 11, String(seen.length));
  p.push('x'); p.cancel(); w.advance(500);
  assert.ok(!seen.includes('x'));
});
