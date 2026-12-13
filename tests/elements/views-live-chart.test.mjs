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
/* The live chart panel's logic without a page (Rachana 1.7 chart `last`, mock-up 2 option A): the windows a panel offers, the window counted back from the
   newest x held (never from the clock), the reader's pause (the chart keeps the rows it shows, the count of what came since), the stale state, the patches.
   The toolbar and the drawing are tested in a browser (tests/test_views_live_chart_panel_browser.py). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { LiveWindow, lastChoices, windowText, MAKERS } from '../../elements/drishti-views-makers/src/drishti_makers.js';

const at = (s) => '2026-01-15T10:' + String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0') + 'Z';
const tick = (i, s) => ({ id: 'T-' + i, at: at(s), px: 100 + i });

test('the windows a panel offers: DataChart.last read, the default one of them, none when it offers none', () => {
  assert.deepEqual(lastChoices({ last: { choicesMs: [30000, 60000, 300000], defaultMs: 60000 } }), { choices: [30000, 60000, 300000], def: 60000 });
  assert.equal(lastChoices({ last: { choicesMs: [30000, 300000], defaultMs: 99 } }).def, 30000);
  assert.equal(lastChoices({}), null);
  assert.equal(lastChoices({ last: { choicesMs: [], defaultMs: 0 } }), null);
  assert.equal(lastChoices({ last: { choicesMs: ['x', -1], defaultMs: 0 } }), null);
});

test('a window as the chip says it', () => {
  assert.deepEqual([30000, 60000, 300000, 3600000, 1500].map(windowText), ['30s', '1m', '5m', '1h', '1500ms']);
});

test('the window is counted back from the newest x held, oldest first', () => {
  const w = new LiveWindow({ x: 'at', key: ['id'], ms: 30000, size: 100 });
  w.apply({ reset: [tick(1, 0), tick(2, 20), tick(3, 40), tick(4, 70)] });
  assert.deepEqual(w.rows().map((r) => r.id), ['T-3', 'T-4']);             // 70 - 30 = 40: T-3 stays, T-2 left
  w.setWindow(60000);
  assert.deepEqual(w.rows().map((r) => r.id), ['T-2', 'T-3', 'T-4']);
  assert.equal(new LiveWindow({ x: 'at', key: ['id'], ms: 1000, size: 10 }).rows().length, 0);
});

test('adds are reported as rows to draw on the end; an update or a remove asks for a rebuild', () => {
  const w = new LiveWindow({ x: 'at', key: ['id'], ms: 60000, size: 100 });
  w.apply({ reset: [tick(1, 0)] });
  let r = w.apply({ add: [tick(2, 10), tick(3, 20)] });
  assert.deepEqual([r.added.length, r.rebuild], [2, false]);
  r = w.apply({ update: [{ id: 'T-2', px: 999 }] });
  assert.deepEqual([r.added.length, r.rebuild], [0, true]);
  assert.equal(w.rows().find((x) => x.id === 'T-2').px, 999);
  r = w.apply({ remove: [['T-3']] });
  assert.equal(r.rebuild, true);
  assert.deepEqual(w.rows().map((x) => x.id), ['T-1', 'T-2']);
});

test('no more rows are held than the panel follows: the oldest leave', () => {
  const w = new LiveWindow({ x: 'at', key: ['id'], ms: 600000, size: 3 });
  w.apply({ reset: [tick(1, 0), tick(2, 10), tick(3, 20)] });
  const r = w.apply({ add: [tick(4, 30)] });
  assert.equal(r.rebuild, true);
  assert.deepEqual(w.rows().map((x) => x.id), ['T-2', 'T-3', 'T-4']);
  assert.equal(new LiveWindow({ x: 'at', key: ['id'], ms: 1, size: 99999 }).size, 5000);
});

test('Pause keeps the rows shown and counts what came since; Resume draws them', () => {
  const w = new LiveWindow({ x: 'at', key: ['id'], ms: 600000, size: 100 });
  w.apply({ reset: [tick(1, 0), tick(2, 10)] });
  w.pause();
  assert.equal(w.status(), 'paused');
  w.apply({ add: [tick(3, 20), tick(4, 30)] });
  assert.equal(w.behind, 2);
  assert.deepEqual(w.rows().map((x) => x.id), ['T-1', 'T-2']);
  w.setWindow(15000);                                                           // a window picked while paused is read of the frozen rows
  assert.deepEqual(w.rows().map((x) => x.id), ['T-1', 'T-2']);
  w.resume();
  assert.equal(w.status(), 'live');
  assert.deepEqual(w.rows().map((x) => x.id), ['T-3', 'T-4']);                  // 30 - 15 = 15: T-3 (20) and T-4 (30)
});

test('a stale feed says stale, and the reader\'s pause says paused first; the line is never extended', () => {
  const w = new LiveWindow({ x: 'at', key: ['id'], ms: 30000, size: 100 });
  w.apply({ reset: [tick(1, 0), tick(2, 10)] });
  w.stale = true;
  assert.equal(w.status(), 'stale');
  assert.deepEqual(w.rows().map((x) => x.id), ['T-1', 'T-2']);                  // nothing moves with the clock
  w.pause();
  assert.equal(w.status(), 'paused');
});

test('the chart kind of the makers part is the live chart maker for a chart that follows a table with last', () => {
  assert.equal(typeof MAKERS.chart.make, 'function');
  assert.equal(MAKERS.chart.lib, 'drishti-chart-core');
});

test('the width of a bucket (DataChart.bucketMs, Rachana 1.8): read as milliseconds, none when it is none; the words say it', async () => {
  const { bucketOf } = await import('../../elements/drishti-views-makers/src/drishti_makers-livechart.js');
  const { MAKER_WORDS } = await import('../../elements/drishti-views-makers/src/drishti_makers-words.js');
  assert.equal(bucketOf({ bucketMs: 5000 }), 5000);
  assert.equal(bucketOf({}), 0);
  assert.equal(bucketOf({ bucketMs: -1 }), 0);
  assert.equal(bucketOf({ bucketMs: 'x' }), 0);
  assert.equal(bucketOf(null), 0);
  assert.equal(MAKER_WORDS.liveBucket, '{width} buckets');
});
