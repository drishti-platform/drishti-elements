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
/* i10b linked and live, slice S1 (panel views with the marks): the coordinator reads `to` and `combine`; the marks as pills (order, numbers, at most two,
   the server's words in the popover, focus in and out, one announcement); the linked painter; the four old options injected with a coordinator, and the
   core libraries never importing drishti-linked. Synthetic data only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as L from '../../elements/drishti-linked/src/drishti_index.js';
import { keysContext } from '../../elements/drishti-linked/src/drishti_contexts.js';
import { ROW_LISTING, ageText, pillsOf } from '../../elements/drishti-linked/src/drishti_mark-pills.js';
import * as B from '../../elements/drishti-linked-brush/src/drishti_brush-entry.js';
import * as K from '../../elements/drishti-linked-chips/src/drishti_chips-entry.js';
import * as D from '../../elements/drishti-data-core/src/drishti_index.js';
import { EventBus, linkGrid } from '../../elements/drishti-kernel/src/drishti_index.js';
import { makeDoc } from '../support/fake_dom.mjs';
import { FilterBar } from '../../elements/drishti-inputs-filters/src/drishti_index.js';
import { GridModel } from '../../elements/drishti-grid-model/src/drishti_index.js';

const DESKS = ['Rates', 'Credit', 'FX', 'Equity'];
const rows = (n) => { const out = []; for (let i = 0; i < n; i++) { out.push({ id: 'T-' + i, desk: DESKS[i % 4], qty: i % 10 }); } return out; };
const P = (id, kind, interact) => Object.assign({ id: id, kind: kind, entry: 'trades', title: id }, interact === undefined ? {} : { interact: interact });
const timers = () => { const t = { fn: null, set: (fn) => { t.fn = fn; return 1; }, cancel: () => { t.fn = null; }, fire: () => { const f = t.fn; t.fn = null; if (f) { f(); } } }; return t; };
function setup(extra) {
  const frame = new L.PageFrame().declare('trades', { key: ['id'] }), tm = timers();
  frame.ingest('trades', { query: null, asOf: 'live' }, { table: D.ColumnTable.fromRows(rows(40)) });
  const co = new L.LinkCoordinator(Object.assign({ frame: frame, schedule: tm.set, cancel: tm.cancel }, extra || {}));
  return { frame, co, tm };
}

test('S1: `to` is the publisher\'s word for one target, and `none` leaves that target out', () => {
  const { co } = setup();
  co.register(P('a', 'bar', { as: 'filter', brush: 'pick', by: 'desk', to: { b: 'highlight', c: 'none', zz: 'sideways' } }));
  co.register(P('b', 'grid', { as: 'filter' })); co.register(P('c', 'grid', { as: 'filter' })); co.register(P('d', 'grid', { as: 'filter' }));
  assert.deepEqual(L.readInteract(P('a', 'bar', { as: 'filter', to: { b: 'highlight', zz: 'sideways' } })).to, { b: 'highlight' }, 'an unknown word is not kept');
  assert.equal(co.publish('a', L.pickContext(['desk'], [['Rates']])).ok, true);
  assert.equal(co.filterFor('b').filter, null); assert.ok(co.filterFor('b').highlight, 'b highlights');
  assert.deepEqual(co.filterFor('c'), { filter: null, highlight: null, from: [], skipped: [] }, 'c is left out');
  assert.ok(co.filterFor('d').filter && !co.filterFor('d').highlight, 'd filters (the publisher\'s own word)');
});

test('S1: `combine: single` keeps one brush in the group; the default combines all', () => {
  const { co } = setup();
  co.register(P('a', 'bar', { as: 'filter', combine: 'single', by: 'desk' })); co.register(P('b', 'bar', { as: 'filter', combine: 'single', by: 'desk' })); co.register(P('l', 'grid', { as: 'filter' }));
  co.publish('a', L.pickContext(['desk'], [['Rates']])); co.publish('b', L.pickContext(['desk'], [['FX']]));
  assert.deepEqual(Object.keys(co.contexts()), ['b'], 'a went when b was picked');
  const all = setup().co;
  all.register(P('a', 'bar', { as: 'filter', by: 'desk' })); all.register(P('b', 'bar', { as: 'filter', by: 'desk' }));
  all.publish('a', L.pickContext(['desk'], [['Rates']])); all.publish('b', L.pickContext(['desk'], [['FX']]));
  assert.deepEqual(Object.keys(all.contexts()).sort(), ['a', 'b']);
});

test('S1: the pills: fixed order, the warn numbers, at most two then +N, words as the server gave them', () => {
  const m = L.marksOf({ stale: true, historical: true, liveOnly: true, marks: { staleSince: 1000, asOf: '2026-11-06', partial: true, cap: 200000, rowsSeen: 1412330, cut: 'row cap reached', thinned: true, thinnedIn: 7449, thinnedOut: 1500, method: 'lttb', rule: 'keeps peaks and dips' } });
  const pills = pillsOf(m, { now: 1000 + 4 * 60000 });
  assert.deepEqual(pills.map((p) => p.key), ['stale', 'partial', 'thinned', 'asOf', 'liveOnly']);
  assert.deepEqual(pills.map((p) => p.text), ['Stale 4 min', 'Partial 200,000 of 1,412,330', 'Thinned 7,449 → 1,500', 'As of 2026-11-06', 'Live only']);
  assert.deepEqual(pills[1].why, ['row cap reached']);
  assert.deepEqual(pills[2].fields.map((f) => f[0]), ['in', 'out', 'method', 'rule']);
  assert.equal(ageText(30000), 'under 1 min'); assert.equal(ageText(3 * 3600000), '3 h');
  assert.deepEqual(pillsOf(L.marksOf(null)), []);
});

const open = (mp) => mp.el.children[0];
test('S1: every mark is a real button; the popover takes focus, shows the server\'s words, closes on Esc and gives focus back; one announcement', () => {
  const doc = makeDoc(), said = [], mp = new L.MarkPills(doc, { title: 'Tasks', announce: (t) => said.push(t), now: () => 1000 + 240000 });
  const panel = doc.createElement('section'); doc.body.appendChild(panel); panel.appendChild(mp.el); panel.appendChild(mp.note);
  const m = L.marksOf({ stale: true, marks: { staleSince: 1000, asOf: '2026-11-06', partial: true, cap: 200000, rowsSeen: 1412330, cut: 'only the first 200000 rows', why: 'the row cap was reached' }, historical: true });
  mp.set(m, { rowListing: true });
  const btns = mp.el.children;
  assert.deepEqual(btns.map((b) => b.tagName), ['BUTTON', 'BUTTON', 'BUTTON'], 'two pills and +1, all real buttons');
  assert.equal(btns[2].textContent, '+1');
  assert.equal(btns[0].getAttribute('aria-haspopup'), 'dialog');
  assert.ok(btns[0].children[0].getAttribute('aria-hidden') === 'true', 'the glyph is hidden from a screen reader');
  assert.match(btns[0].textContent, /Stale 4 min/);
  assert.match(mp.note.textContent, /List shows the first 200,000 rows\. Totals cover every row\./);
  assert.equal(mp.note.children[0].tagName, 'BUTTON');
  assert.deepEqual(said, ['Tasks: stale 4 min', 'Tasks: partial 200,000 of 1,412,330'], 'one polite announcement per mark that appears');
  mp.set(m, { rowListing: true }); assert.equal(said.length, 2, 'the same marks again: nothing is said again');
  btns[1].focus(); btns[1].click();
  const pop = doc.body.querySelector('[role="dialog"]');
  assert.ok(pop && doc.activeElement === pop, 'the popover takes focus');
  assert.match(pop.textContent, /only the first 200000 rows/); assert.match(pop.textContent, /the row cap was reached/);
  assert.equal(btns[1].getAttribute('aria-expanded'), 'true');
  pop.dispatch('keydown', { key: 'Escape' });
  assert.equal(doc.body.querySelector('[role="dialog"]'), null);
  assert.equal(doc.activeElement, btns[1], 'focus returned to the mark');
  assert.equal(btns[1].getAttribute('aria-expanded'), 'false');
  btns[2].click();
  assert.match(doc.body.querySelector('[role="dialog"]').textContent, /As of/, '+1 opens the marks that did not fit');
  mp.set(L.marksOf({}), { rowListing: true });
  assert.ok(mp.el.hidden && mp.note.hidden && !doc.body.querySelector('[role="dialog"]'), 'no marks: nothing shown');
});

test('S1: the inline note is for a partial answer on a row-listing panel only', () => {
  const doc = makeDoc(), mp = new L.MarkPills(doc, { announce: () => {} });
  mp.set(L.marksOf({ marks: { partial: true, cap: 10, rowsSeen: 20 } }), { rowListing: false });
  assert.ok(mp.note.hidden && !mp.el.hidden, 'a chart: the pill, no note');
  mp.set(L.marksOf({ marks: { partial: true, cap: 10, rowsSeen: 20 } }), { rowListing: true });
  assert.ok(!mp.note.hidden);
  assert.ok(ROW_LISTING.includes('grid') && !ROW_LISTING.includes('line'));
});

test('S1: the linked painter registers each panel once with its mapping and draws the marks of an answer', async () => {
  const doc = makeDoc(), { co, tm } = setup(), said = [];
  const frames = {};
  const mk = (id, kind) => { const section = doc.createElement('section'), head = doc.createElement('header'), acts = doc.createElement('span'); head.appendChild(acts); section.appendChild(head); doc.body.appendChild(section); return (frames[id] = { id: id, element: section, head: head, acts: acts, panel: { id: id, kind: kind, title: id } }); };
  const lp = L.linkedPainter({ coordinator: co, parts: { brush: B, chips: K }, announce: (t) => said.push(t), now: () => 5000, ask: (p) => (p.id === 'g' ? async () => ({ marks: { partial: true, cap: 5, rowsSeen: 40 } }) : null) });
  const pa = P('a', 'bar', { as: 'filter', by: 'desk' }), pg = P('g', 'grid', { as: 'filter' }), pn = P('n', 'grid');
  lp.panel(mk('a', 'bar'), pa); lp.panel(mk('g', 'grid'), pg); lp.panel(mk('n', 'grid'), pn); lp.panel(frames.g, pg);
  assert.deepEqual(co.contexts(), {});
  assert.equal(co.publish('n', keysContext(['T-1'])).ok, false, 'a panel whose view says nothing is not linked: no fallback');
  assert.equal(co.publish('a', L.pickContext(['desk'], [['Rates']])).ok, true);
  tm.fire(); await co.flush();
  assert.equal(frames.g.head.parentNode.querySelector('.dl-note').hidden, false, 'a partial answer on a grid: the inline note');
  assert.match(frames.g.head.querySelector('.dl-marks').textContent, /Partial 5 of 40/);
  assert.deepEqual(said, ['g: partial 5 of 40', 'Desk is Rates: 1 panel filtered'], 'the mark, then the chip strip says the change once (S2)');
  lp.gone('g');
  assert.equal(frames.g.head.querySelector('.dl-marks'), null);
  lp.dispose();
});

test('S1: the old options go through an injected coordinator; the old topic goes out from it once', () => {
  const bus = new EventBus(), { co } = setup({ bus: bus }), seen = [];
  bus.on('ui.selection.risk', (p) => seen.push(p));
  const handlers = {}, model = { events: { on: (n, f) => { handlers[n] = f; return () => {}; } }, selection: { selectAll: (ids) => { model.sel = ids; } } };
  const off = linkGrid(model, { channel: 'risk', bus: bus, coordinator: co, id: 'g1', panel: { entry: 'trades' } });
  co.register(P('c', 'bar', { as: 'filter', group: 'risk' }));
  handlers.selectionChanged({ ids: ['T-1', 'T-2'] });
  assert.equal(seen.length, 1); assert.equal(seen[0].source, 'g1'); assert.deepEqual(co.contexts('risk').g1.ids, ['T-1', 'T-2']);
  assert.ok(co.filterFor('c').filter, 'a listener of the group gets the grid\'s brush');
  assert.equal(model.sel, undefined, 'the grid does not re-apply its own selection');
  bus.emit('ui.selection.risk', { channel: 'risk', ids: ['T-9'], source: 'other' }); assert.deepEqual(model.sel, ['T-9']);
  off();
});

test('S1: followFilters(bus, {coordinator}) hears the coordinator\'s model, not the bus; the filter bar says it with `coordinator`', () => {
  const bus = new EventBus(), { co } = setup({ bus: bus }), got = [], onBus = [];
  const self = { columns: { get: (k) => (k === 'desk' ? { id: 'desk' } : null), all: () => [] }, rowModel: { setQuickFilter: (q) => got.push(['quick', q]) }, setFilterModel: (m) => got.push(['model', m]) };
  const off = GridModel.prototype.followFilters.call(self, bus, { channel: 'risk', coordinator: co });
  bus.on('ui.filter.risk', (p) => onBus.push(p));
  co.setFilterModel('risk', { model: { desk: { type: 'set', values: ['FX'] }, nope: { type: 'text' } }, quickFilter: 'fx' }, 'bar-1');
  assert.deepEqual(got, [['quick', 'fx'], ['model', { desk: { type: 'set', values: ['FX'] } }]], 'known columns only');
  assert.equal(onBus.length, 1, 'the old topic goes out once, from the coordinator');
  off();
  co.setFilterModel('risk', { model: {}, quickFilter: '' }, 'bar-1'); assert.equal(got.length, 2, 'stopped');
  const doc = makeDoc(), host = doc.createElement('div'); doc.body.appendChild(host);
  doc.defaultView = { CustomEvent: class { constructor(t, i) { this.type = t; this.detail = i && i.detail; } } }; host.dispatchEvent = () => true;
  const bar = new FilterBar(host, { fields: [{ id: 'desk', type: 'set', values: ['FX', 'Rates'] }], channel: 'risk', bus: bus, coordinator: co });
  const heard = []; co.onFilterModel('risk', (m) => heard.push(m));
  bar.state.set('desk', { type: 'set', values: ['FX'] }); bar.changed();
  assert.equal(heard.length, 2, 'the bar\'s model reached the coordinator'); assert.equal(heard[1].source, bar.id); assert.deepEqual(heard[1].model.desk.values, ['FX']);
  assert.equal(onBus.length, 3, 'the old topic went out once more, from the coordinator, not from the bar');
});

test('S1: the core libraries never import drishti-linked (the coordinator is injected through the painter)', () => {
  const root = new URL('../../elements/', import.meta.url).pathname, bad = [];
  const walk = (d) => readdirSync(d).forEach((n) => {
    const f = join(d, n);
    if (statSync(f).isDirectory()) { walk(f); } else if (n.endsWith('.js') && /from\s+['"][^'"]*drishti-linked/.test(readFileSync(f, 'utf8'))) { bad.push(f); }
  });
  readdirSync(root).filter((n) => n !== 'drishti-linked' && n.indexOf('drishti-linked-') !== 0).forEach((n) => { const d = join(root, n); if (statSync(d).isDirectory()) { walk(d); } });
  assert.deepEqual(bad, []);
});
