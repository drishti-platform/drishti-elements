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
/* drishti-views' dense screens as pure logic under Node: the drawn cells' texts read (spark, bullet, strip, chip and toned; a text that
   does not read answers null and is printed), the draw hints as column places, the large picture (layout.large) chosen in arrange and
   the arrangement for a width (fitMode). */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../elements/drishti-views-core/src/drishti_index.js';

test('a spark cell reads two or more numbers, oldest first; anything else is printed', () => {
  assert.deepEqual(V.parseSpark('1.2 1.4 -0.3 2e3'), [1.2, 1.4, -0.3, 2000]);
  assert.deepEqual(V.parseSpark('  5   6 '), [5, 6]);
  for (const t of ['', '7', '1 2 x', '1,2 3', null, undefined, 42, '1 NaN', 'Infinity 2']) { assert.equal(V.parseSpark(t), null, String(t)); }
});

test('a bullet cell reads a ratio of a limit and an optional tone word', () => {
  assert.deepEqual(V.parseBullet('0.94'), { ratio: 0.94, tone: null });
  assert.deepEqual(V.parseBullet('1.12 bad'), { ratio: 1.12, tone: 'bad' });
  assert.deepEqual(V.parseBullet(' .5 accent '), { ratio: 0.5, tone: 'accent' });
  for (const t of ['', 'x', '0.9 purple', '0.9 ok extra', '-0.2', '94%', {}]) { assert.equal(V.parseBullet(t), null, String(t)); }
});

test('a strip cell reads tone words or 0/1 (0 a muted tick, 1 a bad one) and says its counts', () => {
  assert.deepEqual(V.parseStrip('0 0 1 0'), ['muted', 'muted', 'bad', 'muted']);
  assert.deepEqual(V.parseStrip('ok warn bad none muted'), ['ok', 'warn', 'bad', 'none', 'muted']);
  assert.equal(V.parseStrip('ok 2'), null);
  assert.equal(V.parseStrip(''), null);
  const days = Array(250).fill('0');
  days[3] = days[90] = days[200] = '1';
  assert.equal(V.stripWords(V.parseStrip(days.join(' '))), '3 of 250 bad');
  assert.equal(V.stripWords(['ok', 'warn', 'bad']), '1 of 3 bad, 1 warn');
});

test('a chip (or toned) cell keeps its words and takes a trailing tone word', () => {
  assert.deepEqual(V.parseChip('Breach bad'), { text: 'Breach', tone: 'bad' });
  assert.deepEqual(V.parseChip('+6.2m pos'), { text: '+6.2m', tone: 'pos' });
  assert.deepEqual(V.parseChip('Cut-off passed'), { text: 'Cut-off passed', tone: null });
  assert.deepEqual(V.parseChip('ok'), { text: 'ok', tone: 'ok' });
  assert.equal(V.parseChip('  '), null);
  assert.deepEqual(V.DRAWS, ['spark', 'bullet', 'strip', 'chip', 'toned']);
});

test('draw hints name columns by their header labels; an unknown way or label is left out', () => {
  const cols = ['Desk', 'VaR', '30d', 'Use', 'State'];
  assert.deepEqual(V.drawsOf({ draw: { '30d': 'spark', Use: 'bullet', State: 'chip', Desk: 'paint', Nope: 'spark' } }, cols), { 2: 'spark', 3: 'bullet', 4: 'chip' });
  assert.deepEqual(V.drawsOf(null, cols), {});
  assert.deepEqual(V.drawsOf({ draw: ['spark'] }, cols), {});
});

const panels = ['kpi', 'exc', 'chg', 'var', 'bt', 'go'].map((id) => ({ id: id, kind: 'table', data: { columns: ['A'], rows: [] } }));
const view = (layout) => ({ contract: '1.0', ref: { kind: 'home', id: 'risk' }, title: { id: 'Risk' }, panels: panels, layout: layout });
const MAIN = { areas: ['kpi kpi kpi', 'exc chg var', 'bt bt bt', 'go go go'], columns: [4, 5, 3],
  place: { kpi: { area: 'kpi' }, exc: { area: 'exc' }, chg: { area: 'chg' }, var: { area: 'var' }, bt: { area: 'bt' }, go: { area: 'go' } } };

test('the large picture is kept when it names every area with panels, with its own columns; an area it alone names takes panels', () => {
  const large = { areas: ['kpi kpi kpi kpi', 'exc chg var more', 'bt bt bt bt', 'go go go go'], columns: [4, 5, 4, 3] };
  const p = V.arrange(view(Object.assign({}, MAIN, { large: large, place: Object.assign({}, MAIN.place, { bt: { area: 'more' } }) })));
  assert.equal(p.mode, 'areas');
  assert.deepEqual(p.large.picture, large.areas);
  assert.deepEqual(p.large.columns, [4, 5, 4, 3]);
  assert.deepEqual(p.largeOnly, ['more']);
  assert.deepEqual(p.areas.find((a) => a.name === 'more').panels, ['bt']);
  assert.deepEqual(p.areas.find((a) => a.name === 'bt').panels, []);
  assert.equal(typeof p.phone.bt, 'number');
  const even = V.arrange(view(Object.assign({}, MAIN, { large: { areas: large.areas } })));
  assert.deepEqual(even.large.columns, [1, 1, 1, 1]);                     // no columns, or the wrong count: equal weights
});

test('a large picture that leaves out an area with panels, or is not whole, is not used; the main picture stays at every width', () => {
  const short = V.arrange(view(Object.assign({}, MAIN, { large: { areas: ['kpi kpi', 'exc chg'] } })));
  assert.equal(short.large, null);
  assert.deepEqual(short.areas.map((a) => a.name), ['kpi', 'exc', 'chg', 'var', 'bt', 'go']);
  assert.equal(V.arrange(view(Object.assign({}, MAIN, { large: { areas: ['a b', 'c'] } }))).large, null);
  assert.equal(V.arrange(view(Object.assign({}, MAIN, { large: 'big' }))).large, null);
  assert.equal(V.arrange(view(MAIN)).large, null);
});

test('the arrangement for a container width: narrow, medium, wide, and large only from 1600 px with a large picture', () => {
  assert.deepEqual(V.WIDTHS, { narrow: 640, medium: 1000, large: 1600 });
  assert.equal(V.fitMode(390, true), 'narrow');
  assert.equal(V.fitMode(640, true), 'narrow');
  assert.equal(V.fitMode(1000, true), 'medium');
  assert.equal(V.fitMode(1599, true), 'wide');
  assert.equal(V.fitMode(1600, true), 'large');
  assert.equal(V.fitMode(2400, false), 'wide');
});

test('a restricted cell is the one mask chip in a drawn cell, producer text or not, and never the producer text', async () => {
  const { makeDoc } = await import('../support/fake_dom.mjs');
  const { drawnCell } = await import('../../elements/drishti-views-core/src/drishti_views-drawn.js');
  const doc = makeDoc(), ctx = { doc, messages: {} }, masked = { $masked: true, reason: 'desk' };
  const all = (n, out) => { out = out || [n]; (n.children || []).forEach((c) => { out.push(c); all(c, out); }); return out; };
  for (const how of ['spark', 'bullet', 'strip', 'chip', 'toned']) {
    const el = drawnCell(ctx, { text: how === 'spark' ? '1 2 3 SECRET' : '0.9 SECRET', masked }, how, 'tile');
    assert.ok(!/SECRET/.test(el.textContent), how);
    assert.ok(all(el).some((n) => /drishti-mask/.test(n.className || '')), how + ' draws the chip');
    assert.ok(!all(el).some((n) => /dv-draw-/.test(n.className || '')), how + ' is not drawn as ' + how);
  }
});

test('tiles, line and chips draw a restricted cell as the chip: not skipped, not a dash, not the producer text', async () => {
  const { makeDoc } = await import('../support/fake_dom.mjs');
  const { PresentView } = await import('../../elements/drishti-views-dense/src/drishti_views-present.js');
  const doc = makeDoc(), masked = { $masked: true, reason: 'desk' };
  const all = (n, out) => { out = out || [n]; (n.children || []).forEach((c) => { out.push(c); all(c, out); }); return out; };
  const chips = (n) => all(n).filter((x) => /(^|\s)drishti-mask(\s|$)/.test(x.className || '')).length;
  for (const how of ['tiles', 'line', 'chips']) {
    const panel = { id: 'p', title: 'T', data: { columns: ['A', 'B', 'C', 'D'], rows: [{ cells: [{ text: 'SECRET-A', masked }, { text: 'SECRET-B', masked }, { text: 'SECRET-C', masked }, { text: 'SECRET-D', masked }] }] } };
    const body = doc.createElement('div');
    new PresentView(body, panel, { doc, messages: {}, place: () => null }, how);
    assert.ok(!/SECRET/.test(body.textContent), how);
    assert.ok(!/—/.test(body.textContent), how + ' prints no dash');
    assert.ok(chips(body) >= 1, how);
    if (how === 'tiles') { assert.equal(chips(body), 4, 'every restricted cell, the caption one too'); }
    if (how === 'line') { assert.equal(chips(body), 4); }
  }
});
