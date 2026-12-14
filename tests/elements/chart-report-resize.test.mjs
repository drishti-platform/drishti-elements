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
/* A chart of the report part fits its drawing again when its box changes size: an instance made while the box measured 0 (its style sheet arrived late, in a
   shadow root) stayed 0 high for ever, a line chart that was drawn and invisible. Under Node, with stand-ins for the engine and the browser's observer. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { OptionChart } from '../../elements/drishti-chart-report/src/drishti_index.js';

function world() {
  const log = { resized: 0, inits: [], observers: [], disposed: false };
  class RO { constructor(fn) { this.fn = fn; this.on = []; this.off = false; log.observers.push(this); } observe(el) { this.on.push(el); } disconnect() { this.off = true; } }
  const engine = { resize() { log.resized += 1; }, isDisposed: () => log.disposed, dispose() { log.disposed = true; }, setOption() {} };
  const echarts = { init: (el, theme, o) => { log.inits.push(o); return engine; } };
  const el = { ownerDocument: { defaultView: { ResizeObserver: RO } } };
  return { log, echarts, el };
}

test('a box that changes size fits the drawing again, and the observer goes with the chart', () => {
  const { log, echarts, el } = world();
  const c = new OptionChart(el, { echarts });
  assert.equal(log.observers.length, 1);
  assert.deepEqual(log.observers[0].on, [el]);
  log.observers[0].fn();                                   // the box got its height
  assert.equal(log.resized, 1);
  c.dispose();
  assert.equal(log.observers[0].off, true);
  assert.equal(log.disposed, true);
});

test('an instance given a fixed size keeps it: no observer', () => {
  const { log, echarts, el } = world();
  new OptionChart(el, { echarts, width: 300, height: 200 });
  assert.equal(log.observers.length, 0);
});
