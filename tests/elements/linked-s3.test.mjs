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
/* Linked and live S3: the time strip (the AsOf control's strip face: Live | Paused | Date, the scrubber read on release, Back to live, the past said in
   words), the page clock's pause, the "live only" panel in the past, the page's one announcement, and the library split (the painter takes the brush and
   the chip strip as lazy parts). Synthetic data only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../../elements/drishti-linked/src/drishti_index.js';
import * as B from '../../elements/drishti-linked-brush/src/drishti_brush-entry.js';
import * as K from '../../elements/drishti-linked-chips/src/drishti_chips-entry.js';
import * as D from '../../elements/drishti-data-core/src/drishti_index.js';
import { EventBus } from '../../elements/drishti-kernel/src/drishti_index.js';
import { asOfWords, LIVE } from '../../elements/drishti-values/src/drishti_index.js';
import { AsOf } from '../../elements/drishti-core/src/drishti_index.js';
import { makeDoc } from '../support/fake_dom.mjs';

const timers = () => { const t = { fn: null, set: (fn) => { t.fn = fn; return 1; }, cancel: () => { t.fn = null; }, fire: () => { const f = t.fn; t.fn = null; if (f) { f(); } } }; return t; };
const strip = (extra) => { const doc = makeDoc(), bus = new EventBus(), seen = []; bus.on('asof.changed', (p) => seen.push(p));
  const a = new AsOf(doc, Object.assign({ kind: 'date', min: '2026-11-02', max: '2026-11-27', strip: true, bus: bus, announce: false }, extra)); return { doc, bus, a, seen }; };

test('S3: asOfWords says a value as a person does', () => {
  assert.equal(asOfWords(LIVE), 'Live');
  assert.equal(asOfWords({ date: '2026-11-06' }), '6 Nov 2026');
  assert.equal(asOfWords({ instant: '2026-11-27T16:00:00Z' }), '27 Nov 2026 16:00 UTC');
  assert.equal(asOfWords({ position: 4812 }), 'position 4812');
});

test('S3: the strip is the AsOf control: Live | Paused | Date, the past says "figures are as of then", Back to live', () => {
  const { a, seen } = strip();
  assert.equal(a.el.getAttribute('data-mode'), 'live');
  assert.deepEqual(a.el.children.filter((c) => c.className.indexOf('drishti-asof-seg') >= 0)[0].children.map((c) => c.textContent), ['Live', 'Paused', 'Date']);
  assert.equal(a.toLive.disabled, true, 'nothing to go back to');
  a.optDate.click();
  assert.equal(a.mode(), 'date'); assert.equal(a.el.getAttribute('data-mode'), 'date');
  assert.match(a.words.textContent, /^Viewing 27 Nov 2026\. Figures are as of then; writes are off\.$/);
  assert.equal(a.optDate.getAttribute('aria-pressed'), 'true'); assert.equal(a.toLive.disabled, false);
  assert.equal(seen.length, 1); assert.equal(seen[0].actionsDisabled, true); assert.equal(seen[0].mode, 'date');
  a.toLive.click();
  assert.equal(a.mode(), 'live'); assert.equal(a.words.textContent, 'Live'); assert.equal(seen.length, 2); assert.equal(seen[1].live, true);
});

test('S3: the scrubber reads on release, not while it is dragged; End is live, a date field and a step work', () => {
  const { a, seen } = strip();
  a.slider.value = '4'; a.slider.dispatch('input');
  assert.equal(seen.length, 0, 'a drag reads nothing');
  assert.match(a.words.textContent, /6 Nov 2026 \(release to read\)/);
  assert.equal(a.slider.getAttribute('aria-valuetext'), '6 Nov 2026');
  a.slider.dispatch('change');
  assert.equal(seen.length, 1); assert.deepEqual(seen[0].value, { date: '2026-11-06' });
  a.fwd.click(); assert.deepEqual(a.get(), { date: '2026-11-07' });
  const e = a.slider.dispatch('keydown', { key: 'End' });
  assert.equal(e.defaultPrevented || a.get() === LIVE, true); assert.equal(a.get(), LIVE);
});

test('S3: Paused keeps the present and stops live changes; a date leaves the pause; one event each way', () => {
  const { a, seen } = strip();
  a.optPause.click();
  assert.equal(a.mode(), 'paused'); assert.equal(a.get(), LIVE); assert.equal(seen.length, 1); assert.equal(seen[0].paused, true); assert.equal(seen[0].historical, false);
  assert.match(a.words.textContent, /^Paused\./);
  a.optPause.click(); assert.equal(a.mode(), 'live'); assert.equal(seen[1].paused, false);
  a.optPause.click(); a.set({ date: '2026-11-06' }); assert.equal(a.paused, false); assert.equal(a.mode(), 'date');
  a.optPause.click(); assert.equal(a.get(), LIVE, 'pausing from a past view first returns to the present'); assert.equal(a.mode(), 'paused');
});

test('S3: the page clock hears the pause and does not read again for it', async () => {
  const bus = new EventBus(), clock = new L.PageClock({ bus: bus }), tm = timers();
  const frame = new L.PageFrame().declare('t', { key: ['id'] });
  frame.ingest('t', { query: null, asOf: 'live' }, { table: D.ColumnTable.fromRows([{ id: 1 }]) });
  const co = new L.LinkCoordinator({ frame: frame, clock: clock, schedule: tm.set, cancel: tm.cancel });
  let asked = 0; co.register({ id: 'p', kind: 'table', entry: 't' }, { ask: async () => { asked++; return {}; } });
  const a = new AsOf(makeDoc(), { kind: 'date', min: '2026-11-02', max: '2026-11-27', strip: true, bus: bus, announce: false });
  a.optPause.click(); await co.flush();
  assert.equal(clock.paused, true); assert.equal(asked, 0, 'a pause reads nothing');
  a.set({ date: '2026-11-06' }); await co.flush();
  assert.equal(clock.paused, false); assert.equal(asked, 1, 'a date reads every following panel once');
  a.goLive(); await co.flush(); assert.equal(asked, 2);
});

const frameOf = (doc, id) => { const section = doc.createElement('section'), head = doc.createElement('header'), acts = doc.createElement('span'), body = doc.createElement('div'); head.appendChild(acts); section.appendChild(head); section.appendChild(body); doc.body.appendChild(section); return { id: id, element: section, head: head, acts: acts, body: body, panel: null }; };

test('S3: a table with no history shows "Live only" in the past, never today\'s rows; Back to live; one announcement with the counts', async () => {
  const doc = makeDoc(), bus = new EventBus(), clock = new L.PageClock({ bus: bus }), tm = timers(), said = [];
  const frame = new L.PageFrame().declare('t', { key: ['id'] }).declare('feed', { key: ['id'], capabilities: { asOf: false } });
  frame.ingest('t', { query: null, asOf: 'live' }, { table: D.ColumnTable.fromRows([{ id: 1 }]) });
  frame.ingest('feed', { query: null, asOf: 'live' }, { table: D.ColumnTable.fromRows([{ id: 1 }]) });
  const co = new L.LinkCoordinator({ frame: frame, clock: clock, schedule: tm.set, cancel: tm.cancel });
  const a = new AsOf(doc, { kind: 'date', min: '2026-11-02', max: '2026-11-27', strip: true, bus: bus, announce: false });
  const lp = L.linkedPainter({ coordinator: co, parts: { brush: B, chips: K }, announce: (t) => said.push(t), live: () => a.goLive(), ask: () => async () => ({ count: 1 }) });
  const f1 = frameOf(doc, 'sum'), f2 = frameOf(doc, 'feed');
  lp.panel(f1, { id: 'sum', kind: 'table', entry: 't', title: 'Sum' }); lp.panel(f2, { id: 'feed', kind: 'table', entry: 'feed', title: 'Feed' });
  a.set({ date: '2026-11-06' }); await co.flush();
  assert.equal(f2.body.hidden, true, 'nothing is drawn');
  const lo = f2.element.querySelector('.dl-liveonly');
  assert.equal(lo.hidden, false); assert.match(lo.querySelector('.dl-lo-why').textContent, /keeps no history, so it cannot show 6 Nov 2026\. Nothing is drawn rather than today's rows\./);
  assert.notEqual(f1.body.hidden, true, 'a panel that can answer is drawn');
  assert.deepEqual(said, ['Page as of 6 Nov 2026: 1 panel re-read, 1 live only']);
  lo.querySelector('.dl-lo-live').click(); await co.flush();
  assert.equal(clock.value, LIVE); assert.equal(f2.body.hidden, false); assert.equal(lo.hidden, true);
  assert.equal(said[1], 'Page live: 2 panels re-read');
  lp.dispose();
});

test('S3: the painter takes the brush and the chip strip as parts, only for a panel that says interact', () => {
  const doc = makeDoc(), frame = new L.PageFrame().declare('t', { key: ['id'] });
  frame.ingest('t', { query: null, asOf: 'live' }, { table: D.ColumnTable.fromRows([{ id: 1, g: 'a' }]) });
  const co = new L.LinkCoordinator({ frame: frame });
  const lp = L.linkedPainter({ coordinator: co, parts: { brush: B, chips: K } });
  const f1 = frameOf(doc, 'plain'), f2 = frameOf(doc, 'pick');
  lp.panel(f1, { id: 'plain', kind: 'table', entry: 't', title: 'Plain' });
  assert.equal(lp.strip(), null, 'no interact, no strip'); assert.equal(f1.element.querySelector('.dl-badge'), null);
  lp.panel(f2, { id: 'pick', kind: 'hbar', entry: 't', title: 'Pick', interact: { as: 'filter', brush: 'pick', by: 'g' }, data: { bars: [{ label: 'a', value: 1 }] } });
  assert.notEqual(lp.strip(), null); assert.notEqual(f2.element.querySelector('.dl-badge'), null);
  lp.dispose();
});
