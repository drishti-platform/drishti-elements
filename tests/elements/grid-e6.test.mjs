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
 */
/* The restricted value, the mask chip and the notice slot (drishti-core, drishti_restricted.js) under Node, drawn into a minimal document:
/* The grid's restricted column (sort, filter, group and pivot refused in words, the cell the one chip), flex widths, link and chip cells,
   a pivot label for a restricted member, and the Data Protocol source as a server-side datasource and as a live set. Wrapped rows and
   autoHeight are measured in a browser: test_elements_grid_e6_browser.py. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G_0 from '../../elements/drishti-grid-live/src/drishti_index.js';
import * as G_1 from '../../elements/drishti-grid-model/src/drishti_index.js';
const G = { ...G_0, ...G_1 };
import * as C from '../../elements/drishti-values/src/drishti_index.js';
import * as D from '../../elements/drishti-data-rdp/src/drishti_index.js';

const rows = Array.from({ length: 12 }, (_, i) => ({ id: 'T' + i, desk: ['FX', 'RATES'][i % 2], pnl: i, secret: i }));
const COLS = [{ field: 'id' }, { field: 'desk' }, { field: 'pnl', type: 'number' }, { field: 'secret', type: 'number', header: 'Secret', restricted: 'entitlement' }];

test.beforeEach(() => { C.clearMaskReasons(); C.registerMaskReasons({ entitlement: 'no entitlement to this desk' }); });

test('a restricted column: every cell is the restricted value, it is never a group, a pivot field or a value', () => {
  const col = G.normalizeColumn(COLS[3]);
  assert.deepEqual([col.sortable, col.filterable, col.enableRowGroup, col.enablePivot, col.enableValue, col.aggFunc], [false, false, false, false, false, null]);
  assert.deepEqual(G.getValue({ secret: 5 }, col), { $masked: true, reason: 'entitlement' });
  assert.equal(G.formatValue(G.getValue({ secret: 5 }, col), col), 'Restricted (entitlement)');
  assert.equal(G.restrictedWords(col, 'sort'), 'Cannot sort by Secret: it is restricted for you (no entitlement to this desk).');
  assert.equal(G.restrictedWords(G.normalizeColumn({ field: 'x', header: 'X', restricted: true }), 'group'), 'Cannot group by X: it is restricted for you.');
});

test('sort, filter and group on a restricted column are refused in words and dropped; others pass', () => {
  const g = G.createGridModel({ columns: COLS, rows: rows });
  const said = [];
  g.on('refused', (p) => said.push(p));
  g.setSortModel([{ colId: 'secret', sort: 'asc' }, { colId: 'pnl', sort: 'desc' }]);
  assert.deepEqual(g.sortModel, [{ colId: 'pnl', sort: 'desc' }]);
  assert.equal(said[0].what, 'sort');
  assert.match(said[0].words, /Cannot sort by Secret: it is restricted for you \(no entitlement to this desk\)\./);
  g.setFilterModel({ secret: { type: 'number', op: 'gt', value: 3 }, desk: { op: 'equals', value: 'FX' } });
  assert.deepEqual(Object.keys(g.filterModel), ['desk']);
  assert.equal(said[1].what, 'filter');
  g.setRowGroups(['secret']);
  assert.equal(said[2].what, 'group');
  assert.deepEqual(g.rowModel.groupBy || [], []);
  g.setSortModel([{ colId: 'pnl', sort: 'asc' }]);
  assert.equal(said.length, 3, 'nothing restricted: nothing said');
  const wells = g.wells.canDrop('secret', 'rows');
  assert.equal(wells.ok, false);
  assert.match(wells.why, /Cannot pivot on Secret/);
  assert.equal(g.wells.canDrop('secret', 'values').ok, false);
});

test('a pivot label of a restricted member is one text, never an object', () => {
  assert.equal(G.memberText({ $masked: true, reason: 'entitlement' }), 'Restricted (entitlement)');
  assert.equal(G.memberText({ $masked: true }), 'Restricted');
  assert.equal(G.memberText('FX'), 'FX');
});

test('flexWidths: the rest of the width shared by flex, within each column\'s limits; fixed columns keep theirs', () => {
  const d = (flex, width, minWidth, maxWidth) => ({ width: width, col: { flex: flex, minWidth: minWidth || 40, maxWidth: maxWidth || null } });
  assert.deepEqual(G.flexWidths([d(0, 100), d(1, 120), d(2, 120)], 700), [100, 200, 400]);
  assert.deepEqual(G.flexWidths([d(0, 100), d(1, 120, 40, 150), d(1, 120)], 700), [100, 150, 450], 'a column at its most gives its surplus to the others');
  assert.deepEqual(G.flexWidths([d(0, 100), d(1, 120, 90)], 120), [100, 90], 'no room: the least');
  assert.deepEqual(G.flexWidths([d(0, 100), d(0, 120)], 700), [100, 120], 'no flex: unchanged');
  const col = new G.ColumnModel([{ field: 'a', flex: 1 }, { field: 'b' }]);
  col.setWidth('a', 300);
  assert.equal(col.get('a').flex, null, 'a width of the person\'s own ends the share');
});

class El { constructor(t) { this.tag = t; this.attrs = {}; this.dataset = {}; this.children = []; this.className = ''; this.text = ''; this.style = { setProperty() {} }; }
  setAttribute(k, v) { this.attrs[k] = v; } addEventListener() {} appendChild(c) { this.children.push(c); return c; } set textContent(t) { this.text = String(t); } get textContent() { return this.text; } }
const doc = { createElement: (t) => new El(t), createTextNode: (t) => Object.assign(new El('#text'), { text: t }) };

test('link and chip cells: a safe address becomes an anchor, an unsafe one stays text; a chip carries its tone', () => {
  const link = G.normalizeColumn({ field: 'id', link: '/trade/{id}?d={desk}' });
  const a = link.cellRenderer({ value: 'T 1', text: 'T 1', row: { id: 'T 1', desk: 'F&X' }, doc: doc });
  assert.equal(a.tag, 'a');
  assert.equal(a.attrs.href, '/trade/T%201?d=F%26X');
  assert.equal(link.cellRenderer({ value: 'x', text: 'x', row: {}, doc: doc }) !== null, true);
  const bad = G.normalizeColumn({ field: 'id', link: (r) => 'javascript:alert(1)' });
  assert.equal(bad.cellRenderer({ value: 'x', text: 'x', row: {}, doc: doc }), null);
  const chip = G.normalizeColumn({ field: 'st', chips: { LATE: 'bad', OPEN: 'good', ODD: 'purple' } });
  assert.equal(chip.cellRenderer({ value: 'LATE', text: 'LATE', row: {}, doc: doc }).dataset.tone, 'bad');
  assert.equal(chip.cellRenderer({ value: 'ODD', text: 'ODD', row: {}, doc: doc }).dataset.tone, 'info');
  assert.equal(chip.cellRenderer({ value: 'NEW', text: 'NEW', row: {}, doc: doc }).dataset.tone, undefined);
  const own = G.normalizeColumn({ field: 'x', link: '/a', cellRenderer: () => 'mine' });
  assert.equal(own.cellRenderer(), 'mine', 'the host\'s own renderer wins');
});

const SCHEMA = { name: 'sales', key: ['id'], can: ['sort', 'filter', 'offset', 'count', 'changes'], version: { epoch: 'e1', seq: 5 },
  columns: [{ name: 'id', type: 'string' }, { name: 'desk', type: 'string' }, { name: 'pnl', type: 'decimal' }, { name: 'secret', type: 'string', masked: true, maskReason: 'entitlement' }] };
function host(frames) {
  const calls = [], json = (status, body) => ({ status: status, text: () => Promise.resolve(JSON.stringify(body)) });
  const fetch = (url, init) => {
    let path = url.replace('http://h/rdp', ''), body = init.body ? JSON.parse(init.body) : null;
    const plain = path.match(/^(\/tables\/[^/?]+)\/rows(?:\?(.*))?$/);      // PROTOCOL 4: a plain read is GET rows (limit, cursor, offset, asOf); answered as the same query
    if (plain) { path = plain[1] + '/query'; body = {}; new URLSearchParams(plain[2] || '').forEach((v, k) => { body[k] = k === 'limit' || k === 'offset' ? Number(v) : v; }); }
    calls.push({ path: path, body: body });
    if (path === '') return Promise.resolve(json(200, { protocol: 'rdp', v: 1, maskReasons: { entitlement: 'no entitlement to this desk' } }));
    if (path === '/tables/sales') return Promise.resolve(json(200, SCHEMA));
    if (path === '/tables/sales/query') return Promise.resolve(json(200, { table: 'sales', columns: ['id', 'desk', 'pnl', 'secret'], total: 12, version: { epoch: 'e1', seq: 5 },
      values: rows.slice(body.offset || 0, (body.offset || 0) + body.limit).map((r) => [r.id, r.desk, r.pnl, { $masked: true, reason: 'entitlement' }]) }));
    if (path.startsWith('/changes')) {
      const enc = new TextEncoder(), text = frames.map((f) => 'event: msg\ndata: ' + JSON.stringify(f) + '\n\n').join('');
      let done = false;
      return Promise.resolve({ status: 200, body: { getReader: () => ({ read: () => (done ? new Promise(() => {}) : (done = true, Promise.resolve({ done: false, value: enc.encode(text) }))) }) } });
    }
    return Promise.resolve(json(404, { error: { code: 'rdp.table.unknown' } }));
  };
  return { fetch, calls };
}

test('the server-side row model takes an rdpSource as its datasource: windows from the host, restricted cells kept', async () => {
  const h = host([]);
  const src = D.rdpSource({ base: 'http://h/rdp', origin: 'http://h', table: 'sales', fetch: h.fetch });
  const m = new G.ServerRowModel({ datasource: src, blockSize: 5 });
  const done = new Promise((r) => m.events.on('blockLoaded', r));
  m.rowAt(0);
  await done;
  const x = m.rowAt(2);
  assert.equal(x.row.id, 'T2');
  assert.equal(C.isMasked(x.row.secret), true);
  assert.equal(h.calls.find((c) => c.path.endsWith('/query')).body.offset, 0);
});

test('rdpLiveSet: the spec marks a restricted column, the snapshot is the host\'s page, patches merge into whole rows, a gap asks for the snapshot again', async () => {
  const frames = [{ t: 'msg', epoch: 'e1', seq: 6, data: { update: [{ id: 'T1', pnl: 99 }], add: [{ id: 'N1', desk: 'FX', pnl: 1 }] } }, { t: 'msg', epoch: 'e1', seq: 8, data: {} }];
  const h = host(frames);
  const src = D.rdpSource({ base: 'http://h/rdp', origin: 'http://h', table: 'sales', fetch: h.fetch, live: true });
  const live = await D.rdpLiveSet(src, { title: 'Sales' });
  assert.equal(live.spec.columns.find((c) => c.field === 'secret').restricted, 'entitlement');
  assert.equal(live.spec.columns.find((c) => c.field === 'pnl').type, 'number');
  assert.equal(live.spec.title, 'Sales');
  const cols = G.gridColumns(live.spec);
  assert.equal(cols.find((c) => c.id === 'secret').restricted, 'entitlement');
  const snap = await live.api.rows({ limit: 100 });
  assert.equal(snap.total, 12);
  assert.equal(snap.rows[1].id, 'T1');
  assert.equal(snap.live, true);
  const got = [];
  await new Promise((resolve) => {
    live.channel.subscribe({ hello: (m) => got.push(['hello', m.live]), rows: (m) => got.push(['rows', m]), resync: (m) => { got.push(['resync', m.reason]); resolve(); }, error: (e) => { got.push(['error', e.message]); resolve(); } });
  });
  assert.deepEqual(got[0], ['hello', true]);
  const ev = got.find((x) => x[0] === 'rows')[1];
  const t1 = ev.upserts.find((u) => u.id === 'T1');
  assert.equal(t1.doc.desk, 'RATES', 'the patch is merged into the row held');
  assert.equal(t1.doc.pnl, 99);
  assert.ok(ev.upserts.some((u) => u.id === 'N1'));
  assert.deepEqual(got[got.length - 1], ['resync', 'missed changes']);
  const again = G.LiveRows ? new G.LiveRows() : null;
  const tx = again.merge({ upserts: [t1] });
  assert.equal(tx.add.length, 1);
});
