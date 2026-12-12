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
/* The row-model conformance kit: one set of cases run over every row model (the client model, the server model over a memory datasource, the
   columnar model ...). A model passes when it keeps the contract of drishti_row-model.js the same way as the others do: the same order, the same
   rows after a sort or a filter, the same groups and open state, the same ids, the same events. It is not a test file itself
   (row-model.test.mjs runs it for each model, and again for models that come later with their own factory).
   runKit(name, make, o): make(rows, columns) returns a model over those rows; o.skip lists case names a model is not asked (with a reason); o.coalesces: the model answers later and draws only the newest of quick changes. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../elements/drishti-grid-model/src/drishti_index.js';

export const COLS = [{ field: 'id' }, { field: 'desk' }, { field: 'ccy' }, { field: 'name' }, { field: 'qty', type: 'number', aggFunc: 'sum' },
  { field: 'price', type: 'number', aggFunc: 'sum' }, { field: 'note' }];
const DESKS = ['Rates', 'Credit', 'FX', 'Equities'], CCYS = ['USD', 'EUR', 'JPY'];
/** 36 rows: 4 desks by 3 currencies by 3; a blank note on every third row, a quantity that repeats (ties), a price that does not. */
export const ROWS = () => Array.from({ length: 36 }, (_, i) => ({ id: 'r' + String(i).padStart(2, '0'), desk: DESKS[i % 4], ccy: CCYS[Math.floor(i / 4) % 3],
  name: 'Trade ' + String.fromCharCode(65 + ((i * 7) % 26)) + i, qty: 10 * ((i * 5) % 7 + 1), price: 100 + ((i * 37) % 53) + i / 100, note: i % 3 === 0 ? null : 'n' + (i % 5) }));

const grid = () => new G.ColumnModel(COLS);

/** Every row now at the display, waiting for what a model must load first (a block of a source): [{kind, id, depth, count, value, expanded, row}]. */
export async function shown(m) {
  if (typeof m.idle === 'function') { await m.idle(); }                      // a model that answers later (the columnar model in a worker) first lands its newest request
  for (let k = 0; k < 40; k++) {
    const n = m.rowCount(), out = [];
    let wait = false;
    for (let i = 0; i < n; i++) { const x = m.rowAt(i); if (!x || x.kind === 'loading') { wait = true; } out.push(x); }
    if (!wait) { return out; }
    await m.ensureRange(0, Math.max(0, n - 1));
  }
  throw new Error('the model kept loading');
}
const ids = (xs) => xs.filter((x) => x.kind === 'leaf').map((x) => x.id);
const same = (a, b) => assert.deepEqual(a, b);

/** The expected leaf ids after a sort and a filter, computed here from the rows (the kit's own reference). */
function expected(rows, o) {
  let r = rows.slice();
  if (o.keep) { r = r.filter(o.keep); }
  if (o.sort) {
    const idx = new Map(rows.map((x, i) => [x.id, i]));
    r.sort((a, b) => {
      for (const s of o.sort) {
        const x = a[s.col], y = b[s.col], bx = x === null || x === undefined || x === '', by = y === null || y === undefined || y === '';
        if (bx || by) { if (bx && by) { continue; } return bx ? 1 : -1; }
        const c = typeof x === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true });
        if (c) { return s.dir === 'desc' ? -c : c; }
      }
      return idx.get(a.id) - idx.get(b.id);
    });
  }
  return r.map((x) => x.id);
}

const SORTS = [['qty up', [{ col: 'qty', dir: 'asc' }]], ['qty down', [{ col: 'qty', dir: 'desc' }]], ['price up', [{ col: 'price', dir: 'asc' }]],
  ['name up', [{ col: 'name', dir: 'asc' }]], ['name down', [{ col: 'name', dir: 'desc' }]], ['desk then qty down', [{ col: 'desk', dir: 'asc' }, { col: 'qty', dir: 'desc' }]],
  ['a blank column sorts blanks last up', [{ col: 'note', dir: 'asc' }]], ['a blank column sorts blanks last down', [{ col: 'note', dir: 'desc' }]]];
const FILTERS = [
  ['text contains', { desk: { type: 'text', op: 'contains', value: 'r' } }, (r) => /r/i.test(r.desk)],
  ['text equals', { ccy: { type: 'text', op: 'equals', value: 'eur' } }, (r) => r.ccy === 'EUR'],
  ['text starts with', { name: { type: 'text', op: 'startsWith', value: 'trade a' } }, (r) => /^trade a/i.test(r.name)],
  ['number between', { qty: { type: 'number', op: 'between', value: 20, valueTo: 40 } }, (r) => r.qty >= 20 && r.qty <= 40],
  ['number greater', { price: { type: 'number', op: 'gt', value: 130 } }, (r) => r.price > 130],
  ['set of members', { desk: { type: 'set', values: ['Rates', 'FX'] } }, (r) => r.desk === 'Rates' || r.desk === 'FX'],
  ['set without members', { ccy: { type: 'set', excluded: ['USD'] } }, (r) => r.ccy !== 'USD'],
  ['blank', { note: { type: 'blank', op: 'blank' } }, (r) => r.note === null],
  ['not blank', { note: { type: 'blank', op: 'notBlank' } }, (r) => r.note !== null],
  ['two columns together', { desk: { type: 'set', values: ['Credit'] }, qty: { type: 'number', op: 'gte', value: 30 } }, (r) => r.desk === 'Credit' && r.qty >= 30]];

/**
 * Runs the kit for one model.
 * @param {string} name the model's name in the test titles
 * @param {function(Object[], Object): Object} make a row model over rows and a ColumnModel
 * @param {{skip: Object<string, string>}} [o]
 * @returns {void}
 */
export function runKit(name, make, o) {
  const skip = (o && o.skip) || {};
  const t = (title, fn) => test(name + ': ' + title, { skip: skip[title] || false }, async () => { const rows = ROWS(); const m = make(rows, grid()); await fn(m, rows); });

  t('keeps the contract and states its capabilities', (m) => {
    same(G.rowModelProblems(m), []);
    G.ROW_MODEL_CAPABILITIES.forEach((k) => assert.ok([false, 'here', 'source'].includes(m.capabilities[k]), k));
  });
  t('shows every row in the rows\' order, as leaves with their ids', async (m, rows) => {
    const xs = await shown(m);
    same(xs.map((x) => x.kind), rows.map(() => 'leaf'));
    same(ids(xs), rows.map((r) => r.id));
    assert.equal(xs[3].row.name, rows[3].name);
    assert.equal(m.rowCount(), 36);
  });
  t('answers null outside its rows', async (m) => { await shown(m); assert.equal(m.rowAt(-1), null); assert.equal(m.rowAt(36), null); });
  t('ensureRange answers a promise', async (m) => { const p = m.ensureRange(0, 10); assert.equal(typeof p.then, 'function'); await p; assert.equal(m.rowAt(0).kind, 'leaf'); });
  SORTS.forEach(([title, sort]) => t('sorts: ' + title, async (m, rows) => {
    m.setSortModel(sort.map((s) => ({ colId: s.col, sort: s.dir })));
    same(ids(await shown(m)), expected(rows, { sort: sort }));
  }));
  t('sorting again by nothing puts the rows back in their order', async (m, rows) => {
    m.setSortModel([{ colId: 'qty', sort: 'desc' }]); await shown(m);
    m.setSortModel([]);
    same(ids(await shown(m)), rows.map((r) => r.id));
  });
  FILTERS.forEach(([title, model, keep]) => t('filters: ' + title, async (m, rows) => {
    m.setFilterModel(model);
    same(ids(await shown(m)), expected(rows, { keep: keep }));
  }));
  t('filters by words in any column, every word needed', async (m, rows) => {
    m.setQuickFilter('credit usd');
    same(ids(await shown(m)), expected(rows, { keep: (r) => /credit/i.test(Object.values(r).join(' ')) && /usd/i.test(Object.values(r).join(' ')) }));
  });
  t('a filter cleared brings every row back', async (m, rows) => {
    m.setFilterModel(FILTERS[0][1]); await shown(m); m.setFilterModel({}); m.setQuickFilter('');
    same(ids(await shown(m)), rows.map((r) => r.id));
  });
  t('a filter and a sort work together', async (m, rows) => {
    m.setFilterModel(FILTERS[3][1]); m.setSortModel([{ colId: 'price', sort: 'desc' }]);
    same(ids(await shown(m)), expected(rows, { keep: FILTERS[3][2], sort: [{ col: 'price', dir: 'desc' }] }));
  });
  t('the row count follows a filter', async (m, rows) => {
    m.setFilterModel(FILTERS[5][1]); await shown(m);
    assert.equal(m.rowCount(), rows.filter(FILTERS[5][2]).length);
  });
  t('finds a row\'s display index by its id, and -1 for one that is not shown', async (m, rows) => {
    await shown(m);
    assert.equal(m.indexOfId('r07'), 7);
    m.setFilterModel({ desk: { type: 'set', values: ['Rates'] } }); await shown(m);
    assert.equal(m.indexOfId('r07'), -1);
    assert.equal(m.indexOfId('r04'), 1);
    assert.equal(m.indexOfId('nope'), -1);
  });
  t('finds a row\'s index after a sort', async (m, rows) => {
    m.setSortModel([{ colId: 'qty', sort: 'desc' }]);
    const xs = await shown(m), want = ids(xs).indexOf('r12');
    assert.equal(m.indexOfId('r12'), want);
  });
  // ---- groups ----
  const groupLines = (xs) => xs.filter((x) => x.kind === 'group').map((x) => x.depth + ':' + x.value + ':' + x.count).sort();
  t('groups by a column: closed groups with their counts', async (m) => {
    m.setGrouping({ rowGroupCols: ['desk'] });
    const xs = await shown(m);
    same(xs.map((x) => x.kind), ['group', 'group', 'group', 'group']);
    same(groupLines(xs), ['0:Credit:9', '0:Equities:9', '0:FX:9', '0:Rates:9']);
    assert.ok(xs.every((x) => x.expanded === false && x.depth === 0));
  });
  t('opens a group by its path and shows its rows under it', async (m, rows) => {
    m.setGrouping({ rowGroupCols: ['desk'] }); await shown(m);
    m.setExpanded(['FX'], true);
    const xs = await shown(m), at = xs.findIndex((x) => x.kind === 'group' && x.value === 'FX');
    assert.equal(xs[at].expanded, true);
    same(ids(xs), rows.filter((r) => r.desk === 'FX').map((r) => r.id));
    assert.ok(xs.slice(at + 1, at + 10).every((x) => x.kind === 'leaf' && x.depth === 1));
  });
  t('closes an open group again', async (m) => {
    m.setGrouping({ rowGroupCols: ['desk'] }); m.setExpanded(['FX'], true); await shown(m);
    m.setExpanded(['FX'], false);
    same((await shown(m)).map((x) => x.kind), ['group', 'group', 'group', 'group']);
  });
  t('toggles a group with no state given', async (m) => {
    m.setGrouping({ rowGroupCols: ['desk'] }); await shown(m);
    m.setExpanded(['Rates']); assert.equal((await shown(m)).length, 13);
    m.setExpanded(['Rates']); assert.equal((await shown(m)).length, 4);
  });
  t('opens every group down to a level', async (m, rows) => {
    m.setGrouping({ rowGroupCols: ['desk', 'ccy'] });
    m.expandToLevel(1);
    const xs = await shown(m);
    assert.equal(xs.filter((x) => x.kind === 'group' && x.depth === 0).length, 4);
    assert.equal(xs.filter((x) => x.kind === 'group' && x.depth === 1).length, 12);
    assert.equal(ids(xs).length, 0);
    m.expandToLevel(Infinity);
    assert.equal(ids(await shown(m)).length, 36);
  });
  t('two group levels count their rows', async (m) => {
    m.setGrouping({ rowGroupCols: ['desk', 'ccy'] }); m.expandToLevel(1);
    const xs = await shown(m);
    assert.ok(groupLines(xs).includes('1:USD:3') || groupLines(xs).some((l) => /^1:USD:\d+$/.test(l)));
    assert.equal(xs.filter((x) => x.kind === 'group' && x.depth === 1).reduce((s, x) => s + x.count, 0), 36);
  });
  t('collapses everything with level 0', async (m) => {
    m.setGrouping({ rowGroupCols: ['desk'] }); m.expandToLevel(Infinity); await shown(m);
    m.expandToLevel(0);
    assert.equal((await shown(m)).length, 4);
  });
  t('a filter narrows the groups\' rows and counts', async (m) => {
    m.setGrouping({ rowGroupCols: ['desk'] });
    m.setFilterModel({ ccy: { type: 'set', values: ['EUR'] } });
    const xs = await shown(m);
    assert.equal(xs.filter((x) => x.kind === 'group').reduce((s, x) => s + x.count, 0), 36 / 3);
  });
  t('ungrouping shows the rows flat again', async (m, rows) => {
    m.setGrouping({ rowGroupCols: ['desk'] }); await shown(m);
    m.setGrouping({ rowGroupCols: [] });
    same(ids(await shown(m)), rows.map((r) => r.id));
  });
  t('a sort orders the rows inside each group', async (m, rows) => {
    m.setGrouping({ rowGroupCols: ['desk'] }); m.setSortModel([{ colId: 'qty', sort: 'desc' }]); m.setExpanded(['Credit'], true);
    same(ids(await shown(m)), expected(rows, { keep: (r) => r.desk === 'Credit', sort: [{ col: 'qty', dir: 'desc' }] }));
  });
  // ---- events and refresh ----
  const reasons = (m) => { const got = []; m.events.on('rowsChanged', (e) => got.push(e && e.reason)); return got; };
  t('says rowsChanged after a sort, a filter and a group', async (m) => {
    const got = reasons(m);
    m.setSortModel([{ colId: 'qty', sort: 'asc' }]); m.setFilterModel({}); m.setQuickFilter('x'); m.setGrouping({ rowGroupCols: ['desk'] });
    await shown(m);
    assert.ok(got.every((r) => typeof r === 'string'));
    if (o && o.coalesces) { assert.ok(got.length >= 1 && got.includes('group')); return; }        // a model that answers later draws only the newest of quick changes
    assert.ok(got.length >= 4);
    assert.ok(got.includes('sort') && got.includes('group'));
  });
  t('says rowsChanged when a group opens', async (m) => {
    m.setGrouping({ rowGroupCols: ['desk'] }); await shown(m);
    const got = reasons(m); m.setExpanded(['FX'], true);
    assert.ok(got.includes('expand'));
  });
  t('refresh keeps the order and says why', async (m, rows) => {
    m.setSortModel([{ colId: 'qty', sort: 'desc' }]); const before = ids(await shown(m));
    const got = reasons(m); m.refresh('refresh');
    same(ids(await shown(m)), before);
    assert.ok(got.length >= 1);
  });
  t('refresh without a word keeps working', async (m, rows) => { m.refresh(); same(ids(await shown(m)), rows.map((r) => r.id)); });
  // ---- changes in the page (the models that hold the rows) ----
  const w = (title, fn) => t(title, async (m, rows) => { if (!m.capabilities.write) { assert.equal(typeof m.applyTransaction, 'undefined'); return; } await fn(m, rows); });
  w('adds rows at the end', async (m, rows) => {
    const r = m.applyTransaction({ add: [{ id: 'x1', desk: 'FX', ccy: 'USD', name: 'New', qty: 5, price: 1, note: null }] });
    assert.equal(r.added, 1); assert.equal(m.rowCount(), 37); assert.equal(m.rowAt(36).id, 'x1');
  });
  w('removes rows by id', async (m) => {
    const r = m.applyTransaction({ remove: ['r03', 'r05'] });
    assert.equal(r.removed, 2); assert.equal(m.rowCount(), 34); assert.equal(m.indexOfId('r03'), -1);
  });
  w('updates a row by id and puts it where the sort now has it', async (m) => {
    m.setSortModel([{ colId: 'qty', sort: 'asc' }]);
    const before = m.indexOfId('r00');
    m.applyTransaction({ update: [Object.assign({}, ROWS()[0], { qty: 9999 })] });
    if (typeof m.idle === 'function') { await m.idle(); }                    // a model that answers later lands its newest request first
    assert.equal(m.rowAt(m.rowCount() - 1).id, 'r00'); assert.notEqual(m.indexOfId('r00'), before);
  });
  w('an update reports the cells that changed', async (m) => {
    const r = m.applyTransaction({ update: [Object.assign({}, ROWS()[2], { name: 'Renamed' })] });
    assert.equal(r.updated, 1); assert.deepEqual(Object.keys(r.changes[0].cells), ['name']);
  });
  w('says rowsChanged after a transaction that adds', async (m) => {
    const got = reasons(m); m.applyTransaction({ add: [{ id: 'x2', desk: 'FX', ccy: 'USD', name: 'N', qty: 1, price: 1, note: null }] });
    assert.ok(got.includes('transaction'));
  });
  w('lists the distinct members of a column with counts', async (m) => {
    const xs = m.members('desk');
    same(xs.map((x) => x.text).sort(), ['Credit', 'Equities', 'FX', 'Rates']); assert.ok(xs.every((x) => x.count === 9));
  });
}
