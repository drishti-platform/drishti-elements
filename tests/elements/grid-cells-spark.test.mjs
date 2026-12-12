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
/* Grid parity E32: sparklines II in a grid cell (area, column, win/loss, markers, tooltips) on a small DOM stand-in. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../elements/drishti-grid-view/src/drishti_index.js';

class El {
  constructor(tag) { this.tag = tag; this.attrs = {}; this.kids = []; this.text = ''; this.style = { setProperty() {} }; this.dataset = {}; }
  setAttribute(k, v) { this.attrs[k] = v; }
  appendChild(c) { this.kids.push(c); return c; }
  insertBefore(c, ref) { this.kids.splice(Math.max(0, this.kids.indexOf(ref)), 0, c); return c; }
  get firstChild() { return this.kids[0] || null; }
  set textContent(t) { this.text = t; }
  get textContent() { return this.text; }
  addEventListener() {}
}
const doc = { createElement: (t) => new El(t), createElementNS: (_, t) => new El(t), createTextNode: (t) => { const e = new El('#text'); e.text = t; return e; } };
const draw = (o, series, row) => G.sparklineCell(o)({ value: series, text: '1', row: row || {}, doc });
const svgOf = (cell) => cell.kids[0];
const all = (e, tag) => [].concat(e.tag === tag ? [e] : [], ...e.kids.map((k) => all(k, tag)));

test('the plain sparkline is unchanged: the line of drishti-visual', () => {
  const svg = svgOf(draw({}, [1, 3, 2]));
  assert.match(svg.attrs.class, /dg-cell-spark/);
  assert.equal(all(svg, 'polyline').length, 1);
  assert.equal(all(svg, 'title').length, 0);
});

test('an area draws a polygon under the line; markers sit on the last point, the extremes or every point, each with its figure as a tooltip', () => {
  const area = svgOf(draw({ kind: 'area', markers: 'extremes' }, [1, 5, 2, 3]));
  assert.equal(all(area, 'polygon').length, 1);
  assert.equal(all(area, 'polyline').length, 1);
  assert.deepEqual(all(area, 'circle').map((c) => c.kids[0].text), ['1', '5', '3']);
  assert.equal(all(svgOf(draw({ markers: 'all' }, [1, 2, 3])), 'circle').length, 3);
  assert.equal(all(svgOf(draw({ markers: 'last' }, [1, 2, 3])), 'circle').length, 1);
  assert.equal(area.kids[0].tag, 'title');
  assert.match(area.kids[0].text, /4 points: low 1, high 5, last 3/);
});

test('columns put negatives below the zero line; win/loss squares are the same height, up or down, none for zero', () => {
  const col = svgOf(draw({ kind: 'column' }, [2, -1, 3]));
  const rects = all(col, 'rect');
  assert.equal(rects.length, 3);
  assert.match(rects[1].attrs.class, /dg-cell-spark-neg/);
  assert.match(rects[0].attrs.class, /dg-cell-spark-pos/);
  assert.ok(Number(rects[1].attrs.y) >= Number(rects[0].attrs.y) + Number(rects[0].attrs.height) - 0.1, 'a loss starts at the zero line');
  const wl = all(svgOf(draw({ kind: 'winloss' }, [4, -2, 0, 7])), 'rect');
  assert.equal(wl.length, 3);
  assert.equal(new Set(wl.map((r) => r.attrs.height)).size, 1);
  assert.ok(Number(wl[0].attrs.y) < Number(wl[1].attrs.y));
});

test('format shapes the tooltips; an unknown kind is refused; no series draws nothing', () => {
  const svg = svgOf(draw({ kind: 'column', format: (v) => v + ' bp' }, [1, 2]));
  assert.equal(all(svg, 'rect')[0].kids[0].text, '1 bp');
  assert.throws(() => G.sparklineCell({ kind: 'pie' }), /kind is one of/);
  assert.equal(draw({ kind: 'area' }, []), null);
  assert.equal(draw({ values: 'trend', kind: 'column' }, 1, { trend: [1, 2] }) !== null, true);
});
