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
/* The export harness: window.__harness = {ready, grid, served}. ?server=1 gives the grid an exportServer function (the stand-in server's file). */
(function () {
  'use strict';
  var q = new URLSearchParams(location.search), h = window.__harness = { ready: false, served: [] };
  var theme = q.get('theme'); if (theme) { document.documentElement.setAttribute('data-theme', theme); }
  var rows = [];
  ['Rates', 'FX'].forEach(function (d, i) { for (var t = 1; t <= 30; t++) { rows.push({ ID: d + '-' + t, DESK: d, MTM: (i + 1) * 100 + t }); } });
  var cols = [{ field: 'DESK', header: 'Desk' }, { field: 'ID', header: 'Trade' }, { field: 'MTM', header: 'MTM', type: 'number', format: 'amount0' }];
  var el = document.createElement('drishti-grid');
  el.setAttribute('layout', 'terminal');
  document.getElementById('stage').appendChild(el);
  var o = { columns: cols, rows: rows, getRowId: function (r) { return r.ID; }, layout: 'terminal', density: 'compact', label: 'Trades', title: 'Trades', fileName: 'trades', exportTitle: 'Trades as shown' };
  if (q.get('server') === '1') { o.exportServer = function (req) { h.served.push(req); return new Uint8Array([80, 75, 5, 6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]); }; }
  el.options = o;
  h.grid = el.grid;
  h.ready = true;
})();
