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
/* The view handle's subscribe (the stream of a host's own channel, a topic or an address) and export (a panel's download), under Node. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ViewHandle } from '../../elements/drishti-views-core/src/drishti_index.js';
import { exportPanel } from '../../elements/drishti-views-makers/src/drishti_makers.js';

/* a handle with no document: subscribe and what it calls, the painting replaced by a record of the calls */
const handle = (live) => {
  const h = Object.create(ViewHandle.prototype);
  Object.assign(h, { options: { live: live }, calls: [], ready: Promise.resolve(), patcher: { lastSeq: 7 }, vm: { ref: { id: 'A-7' } }, errors: [],
    emit(n, d) { if (n === 'error') { h.errors.push(d); } }, setLink() {} });
  h.patch = (f) => h.calls.push(['patch', f]);
  h.update = (v) => h.calls.push(['update', v]);
  return h;
};
const events = () => {
  const ev = { topics: [], stopped: 0, subscribe: (t) => { ev.topics.push(t); return { off: () => { ev.stopped++; } }; }, on: () => () => {}, destroy() {} };
  return ev;
};
const tick = () => new Promise((r) => setTimeout(r, 0));

test('a host channel feeds frames to patch and view models to update, until it is stopped', async () => {
  const h = handle();
  let send, closed = 0;
  const stop = h.subscribe((on) => { send = on; return () => { closed++; }; });
  await tick();
  send({ seq: 1, patches: [] });
  send([{ op: 'done' }]);
  send({ contract: '1.0' });
  assert.deepEqual(h.calls.map((c) => c[0]), ['patch', 'patch', 'update']);
  assert.equal(h.patcher.lastSeq, null);
  stop();
  send({ seq: 2, patches: [] });
  assert.equal(h.calls.length, 3);
  assert.equal(closed, 1);
});

test('a second subscription ends the first, and one stopped before the view is ready never starts', async () => {
  const h = handle();
  let opened = 0, closed = 0;
  const channel = () => () => { opened++; return () => { closed++; }; };
  h.subscribe(channel())();
  await tick();
  assert.equal(opened, 0);
  h.subscribe(channel());
  await tick();
  const first = h.subscribe(channel());
  await tick();
  assert.deepEqual([opened, closed], [2, 1]);
  first();
  assert.equal(closed, 2);
});

test('ending a stream lets go of its link, so a host channel leaves none behind', async () => {
  const h = handle({ events: events() });
  h.subscribe();
  await tick(); await tick();
  assert.ok(h.liveLink);
  h.subscribe(() => () => {});
  await tick();
  assert.equal(h.liveLink, null);
});

test('the source is a topic, an address or live options over the paint option', async () => {
  const ev = events(), h = handle({ events: ev });
  for (const source of [undefined, 'orders.9', { topic: 'other.1' }, 'api/live']) { h.subscribe(source); await tick(); await tick(); }
  assert.deepEqual(ev.topics, ['views.A-7', 'orders.9', 'other.1', 'api/live']);
  assert.equal(ev.stopped, 3);
  const urls = [];
  h.library = () => Promise.resolve({ connect: (u) => { urls.push(u); return events(); } });
  for (const u of ['/events', './events', 'https://h/e', 'wss://h/e']) { h.subscribe(u); await tick(); await tick(); }
  assert.deepEqual(urls, ['/events', './events', 'https://h/e', 'wss://h/e']);
  const none = handle();
  none.subscribe();
  await tick(); await tick();
  assert.equal(none.errors.length, 1);
});

const win = { Blob: Blob, atob: atob };
const frameOf = (panel, more) => Object.assign({ panel: panel, element: { getAttribute: () => 'ready' }, body: { querySelector: () => null }, instance: {} }, more);
const ctx = { messages: {}, doc: { defaultView: win }, dataset: () => null };
const text = async (f, fmt, c) => (await exportPanel(c || ctx, f, fmt)).text();
const cell = (t, extra) => Object.assign({ text: t }, extra);

test('a table exports every row that matches as CSV, restricted cells as their words, hidden columns left out', async () => {
  const panel = { id: 't', kind: 'table', data: { columns: ['Name', 'Secret'], rows: [{ cells: [cell('a,b'), cell('x', { masked: { $masked: true } })] },
    { cells: [cell('z'), cell('w')], children: [{ cells: [cell('child'), cell('c')] }] }] } };
  const csv = await text(frameOf(panel), 'csv');
  assert.equal(csv.replace('\ufeff', '').split('\r\n')[0], 'Name,Secret');
  assert.match(csv, /"a,b",Restricted/);
  assert.doesNotMatch(csv, /\bx\b/);
  assert.match(csv, /child,c/);
  const view = { hide: new Set([1]), ordered: (r) => r.slice().reverse(), matches: (r) => r.cells[0].text !== 'z' };
  assert.equal((await text(frameOf(panel, { instance: view }), 'csv')).replace('\ufeff', ''), 'Name\r\n"a,b"\r\n');
});

test('a chart exports its data table, a grid what the grid holds, a dataset its rows', async () => {
  const chart = { id: 'c', kind: 'hbar', data: { bars: [{ label: 'EMEA', text: '12' }] } };
  assert.match(await text(frameOf(chart), 'csv'), /EMEA,12/);
  const grid = { component: () => ({ model: { exportCsv: () => 'from,the,grid' } }) };
  assert.equal(await text(frameOf({ id: 'g', kind: 'grid', data: { dataset: 'o' } }, { instance: grid }), 'csv'), 'from,the,grid');
  const ds = { fields: [{ name: 'k', label: 'Key' }, { name: 'v' }], held: null, rows: () => Promise.resolve([{ k: 'a', v: 2 }]) };
  const c = Object.assign({}, ctx, { dataset: () => ds });
  const tree = { id: 'tr', kind: 'tree', data: { dataset: 'o' } };
  assert.equal((await text(frameOf(tree), 'csv', c)).replace('\ufeff', ''), 'Key,v\r\na,2\r\n');
  assert.deepEqual(JSON.parse(await text(frameOf(tree), 'json', c)), [{ k: 'a', v: 2 }]);
  assert.deepEqual(JSON.parse(await text(frameOf(chart), 'json')), chart.data);
});

test('an export that cannot be made says why', async () => {
  const kv = { id: 'k', kind: 'note', data: { text: 'x' } };
  await assert.rejects(text(frameOf(kv), 'csv'), /nothing to write as csv/);
  await assert.rejects(text(frameOf(kv), 'png'), /draws no picture/);
  await assert.rejects(text(frameOf(kv), 'xlsx'), /formats are csv, json, png, svg/);
  await assert.rejects(text(frameOf(kv, { element: { getAttribute: () => 'denied' } }), 'json'), /denied/);
});
