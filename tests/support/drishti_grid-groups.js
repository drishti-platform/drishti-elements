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
/* The group display harness: window.__harness = {ready, grid, bottom}. The bottom row's figure is the stand-in server's (never summed here). */
(function () {
  'use strict';
  var q = new URLSearchParams(location.search), h = window.__harness = { ready: false, bottom: { DESK: 'All desks', MTM: 98765 } };
  var theme = q.get('theme'); if (theme) { document.documentElement.setAttribute('data-theme', theme); }
  var rows = [];
  ['Rates', 'FX', 'Credit'].forEach(function (d, i) { for (var b = 1; b <= 4; b++) { for (var t = 1; t <= 20; t++) { rows.push({ ID: d + b + '-' + t, DESK: d, BOOK: d + ' book ' + b, MTM: (i + 1) * 100 + b * 10 + t }); } } });
  var cols = [{ field: 'DESK', header: 'Desk', enableRowGroup: true }, { field: 'BOOK', header: 'Book', enableRowGroup: true }, { field: 'ID', header: 'Trade' },
    { field: 'MTM', header: 'MTM', type: 'number', aggFunc: 'sum', enableValue: true }];
  var el = document.createElement('drishti-grid');
  el.setAttribute('layout', 'terminal'); el.setAttribute('density', q.get('density') || 'compact');
  document.getElementById('stage').appendChild(el);
  el.options = { columns: cols, rows: rows, getRowId: function (r) { return r.ID; }, layout: 'terminal', density: q.get('density') || 'compact', label: 'Trades by desk and book',
    stickyGroups: q.get('sticky') !== '0', pinnedBottomRows: q.get('bottom') === '0' || q.get('grand') ? [] : [h.bottom],
    groupFooters: q.get('footers') === '1', groupDisplay: q.get('display') || 'first',
    grandTotalRow: q.get('grand') || undefined, grandTotal: q.get('grand') ? { MTM: 424242 } : undefined };
  h.grid = el.grid;
  el.grid.model.setRowGroups(['DESK', 'BOOK']);
  el.grid.model.rowModel.expandToLevel(2);
  el.grid.model.viewport.setRowCount(el.grid.model.rowCount());
  el.grid.body.schedule();
  h.ready = true;
})();
