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
/* A surface's Heatmap | 3D button finds its chart by the HOST's selector, not by the attribute that marks a chart still to draw: the console marks a surface
   with data-surface while its other charts carry data-chart (the 3D button did nothing there). Under Node, with a stand-in DOM. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../../elements/drishti-chart-panels/src/drishti_index.js';

/** A surface box: the two buttons and the chart element that matches the selector given (and not other selectors). */
function box(marker) {
  const set = {};
  const el = { classList: { contains: (c) => c === 'surface' }, matches: (sel) => sel.split(',').some((s) => s.trim() === '.surface[' + marker + ']' || s.trim() === '[' + marker + ']'),
    setAttribute: (k, v) => { set[k] = v; }, getAttribute: () => null };
  const b3d = { getAttribute: () => '3d', setAttribute() {}, closest: (s) => (s === '.pnl-b' ? pnl : b3d) };
  const pnl = { querySelectorAll: (s) => (s === '.surface' ? [el] : [b3d]), querySelector: () => null };
  return { el, set, b3d };
}

test('the 3D button finds a surface marked with the host\'s own attribute (the console: data-surface)', () => {
  const { set, b3d } = box('data-surface');
  const pc = new P.PanelCharts({ addEventListener() {} }, { selector: '.chart[data-chart], .surface[data-surface]', attr: 'data-chart', engine: () => new Promise(() => {}) });
  pc.surfaceButton({ target: { closest: () => b3d } });
  assert.equal(set['data-view'], '3d');
});

test('the default marker still works (the renderer: data-r-chart)', () => {
  const { set, b3d } = box('data-r-chart');
  const pc = new P.PanelCharts({ addEventListener() {} }, { engine: () => new Promise(() => {}) });
  pc.surfaceButton({ target: { closest: () => b3d } });
  assert.equal(set['data-view'], '3d');
});
