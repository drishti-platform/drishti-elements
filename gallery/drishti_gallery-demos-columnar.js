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
/* The gallery's demos of the columnar libraries: the column vectors and their kernels (drishti-data-core: the bytes a table of text and numbers
   takes by column, a filter as a bitmap, a sort as an index) and a grid whose rows are held by column (drishti-grid-columnar: no object per row).
   The rows are made up by a seeded generator, the same on every load. */
(function (root) {
  'use strict';
  const NS = (root.Drishti = root.Drishti || {});
  const GAL = (NS.gallery = NS.gallery || {});
  const demos = (GAL.demos = GAL.demos || []);

  const DESKS = ['Rates', 'FX', 'Credit', 'Equities', 'Commodities'], CCYS = ['USD', 'EUR', 'GBP', 'JPY', 'CHF'], STATUS = ['live', 'pending', 'matured'];
  const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  GAL.dataset('column-rows', { as: 'tradeRows', words: '100,000 synthetic trades as objects (your rows)', make: () => {
    const r = rng(20261205);
    return Array.from({ length: 100000 }, (_, i) => ({ id: 'T-' + (100000 + i), desk: DESKS[Math.floor(r() * DESKS.length)], ccy: CCYS[Math.floor(r() * CCYS.length)],
      status: STATUS[Math.floor(r() * STATUS.length)], mtm: Math.round((r() - 0.45) * 2000000) / 100, qty: Math.floor(r() * 500) * 10 }));
  } });

  /** The made-up rows as a ColumnTable of the library (columns written one by one: the rows are never made as objects). */
  function table(E, n) {
    const r = rng(20261205), D = E.data_core, id = new Array(n), desk = new Array(n), ccy = new Array(n), status = new Array(n), mtm = new Float64Array(n), qty = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      id[i] = 'T-' + (100000 + i); desk[i] = DESKS[Math.floor(r() * DESKS.length)]; ccy[i] = CCYS[Math.floor(r() * CCYS.length)]; status[i] = STATUS[Math.floor(r() * STATUS.length)];
      mtm[i] = Math.round((r() - 0.45) * 2000000) / 100; qty[i] = Math.floor(r() * 500) * 10;
    }
    return new D.ColumnTable(['id', 'desk', 'ccy', 'status', 'mtm', 'qty'], [D.vectorOf((i) => id[i], n), D.vectorOf((i) => desk[i], n), D.vectorOf((i) => ccy[i], n), D.vectorOf((i) => status[i], n),
      new D.NumberVector(mtm), new D.NumberVector(qty)]);
  }
  const kb = (b) => (b / 1024 >= 1024 ? (b / 1048576).toFixed(1) + ' MB' : Math.round(b / 1024) + ' KB');
  const COLUMNS = [{ field: 'id', header: 'Trade', width: 110 }, { field: 'desk', header: 'Desk', width: 110 }, { field: 'ccy', header: 'Ccy', width: 70 }, { field: 'status', header: 'Status', width: 90 },
    { field: 'mtm', header: 'MTM', type: 'number', width: 110, agg: 'sum' }, { field: 'qty', header: 'Qty', type: 'number', width: 90, agg: 'sum' }];

  const fn = (spec) => Object.assign({ kind: 'function', keys: [], events: [], sutra: () => null, types: [] }, spec);

  demos.push({ id: 'columnar-data', library: 'drishti-data-core', title: 'Column vectors and kernels', about: 'drishti_kernels.js', types: [], events: [], keys: [],
    summary: 'A table held by column: numbers as a typed array, words as one code per row into the list of distinct words. A filter is a bitmap and a sort is an index over one typed key per column; the data is never moved.',
    examples: [{ id: 'columnar-filter-sort', title: 'Filter and sort 100,000 rows', words: 'columnBits makes the bitmap, sortIndex the order.', height: 320, data: ['column-rows'], component: 'drishti-data-core#ColumnTable',
      create: function (host, data) {
        const box = host.appendChild(document.createElement('div'));
        const ready = Drishti.elements.kernel.load('drishti-data-core').then(() => {
          const D = Drishti.elements.data_core;
          const table = D.ColumnTable.fromRows(data.tradeRows);
          const bits = D.columnBits(table.vector('desk'), (v) => v === 'Rates');
          const kept = bits.toIndex();
          const keys = D.sortKeyOf(table.vector('mtm'), (a, b) => a - b);
          const order = D.sortIndex(kept.slice(), [keys], [-1]);
          const say = (text) => { box.appendChild(document.createElement('p')).textContent = text; };
          say(table.length.toLocaleString('en') + ' rows held by column, ' + Math.round(table.bytes() / 1024) + ' KB.');
          table.names.forEach((name) => { const v = table.vector(name); say(name + ': ' + v.kind + ', ' + Math.round(v.bytes() / 1024) + ' KB'); });
          say('desk = Rates keeps ' + kept.length.toLocaleString('en') + ' rows.');
          say('Largest MTM first: ' + table.value('id', order[0]) + ' (' + table.value('mtm', order[0]) + ').');
        });
        return { ready, destroy: () => { box.remove(); } };
      } }] });

  demos.push(fn({
    id: 'columnar-rows', library: 'drishti-grid-columnar', title: 'Columnar row model', about: 'drishti_columnar-rows.js',
    summary: 'The grid over rows held by column (rowModel: \'columnar\' with a table): sorting, filtering and groups give the answers of the client model on the same rows, and the grid draws a small view of each row in sight, never a million objects.',
    extra: [{ name: 'rows', control: { kind: 'select', values: ['10000', '100000', '1000000'] }, desc: 'Made-up trades held by column.' }],
    values: { rows: '100000' }, examples: [{ title: '100,000 rows', values: {} }, { title: 'A million rows', values: { rows: '1000000' } }],
    mount: function (host, values, ctx) {
      const E = ctx.E, doc = host.ownerDocument, h = ctx.h, n = +values.rows || 100000;
      const t = ctx.memo('columnar:' + n, () => table(E, n));
      const note = h(doc, 'p', { text: n.toLocaleString('en') + ' rows, ' + kb(t.bytes()) + ' held by column.' });
      const g = doc.createElement('drishti-grid');
      g.style.height = '420px';
      host.append(note, g);
      g.options = { columns: COLUMNS, rowModel: 'columnar', table: t, idField: 'id', title: 'Trades (held by column)', layout: 'terminal', density: 'compact', checkboxes: false };
      return { target: g, element: g, ready: Promise.resolve(), destroy: () => { g.grid.destroy(); g.remove(); note.remove(); } };
    },
    code: () => ({ js: "import { ColumnTable } from '/elements/drishti-data-core/src/drishti_index.js';\nimport '/elements/drishti-grid-columnar/src/drishti_index.js';   // registers the row model \"columnar\"\n\nconst table = ColumnTable.fromRows(rows);   // or ColumnTable.fromFrame(frame) for an Arrow frame\ngrid.options = { columns, rowModel: 'columnar', table, idField: 'id' };", element: '<drishti-grid></drishti-grid>' })
  }));
}(typeof window !== 'undefined' ? window : globalThis));
