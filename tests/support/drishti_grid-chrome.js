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
/* The chrome harness: window.__harness = {ready, grid, events}. ?feature=headings gives the heading drag and the group well, with three locks. */
(function () {
  'use strict';
  var q = new URLSearchParams(location.search), h = window.__harness = { ready: false, events: [] };
  var theme = q.get('theme'); if (theme) { document.documentElement.setAttribute('data-theme', theme); }
  var feature = q.get('feature') || 'headings';
  var rows = [];
  ['Rates', 'FX', 'Credit'].forEach(function (d, i) { for (var t = 1; t <= 20; t++) { rows.push({ ID: d + '-' + t, DESK: d, BOOK: 'B' + (t % 4), QTY: t * 10, MTM: (i + 1) * 100 + t, NOTE: 'n' + t }); } });
  var cols = [{ field: 'ID', header: 'Trade', width: 110, lockPosition: true }, { field: 'DESK', header: 'Desk', width: 100, lockPinned: true, enableRowGroup: true },
    { field: 'BOOK', header: 'Book', width: 90, enableRowGroup: true }, { field: 'QTY', header: 'Qty', type: 'number', width: 90 },
    { field: 'MTM', header: 'MTM', type: 'number', format: 'amount0', width: 100 }, { field: 'NOTE', header: 'Note', width: 90, movable: false }];
  var el = document.createElement('drishti-grid');
  document.getElementById('stage').appendChild(el);
  var o = { columns: cols, rows: rows, getRowId: function (r) { return r.ID; }, layout: 'terminal', density: 'compact', label: 'Trades', title: 'Trades', checkboxes: false };
  if (feature === 'headings') { o.headingDrag = true; o.groupWell = true; }
  if (feature === 'sidebar') {
    o.sideBar = { panes: ['columns', 'filters', { id: 'host', label: 'Notes', icon: '✎', render: function (el) { el.setAttribute('data-host-pane', '1'); var p = document.createElement('p'); p.id = 'host-text'; p.textContent = 'Host pane for ' + rows.length + ' trades'; el.appendChild(p); return function () { h.hostClosed = (h.hostClosed || 0) + 1; }; } }] };
    if (q.get('open')) { o.sideBar.open = q.get('open'); }
  }
  if (feature === 'extras') {
    cols[3].tooltip = function (v, r) { return v > 150 ? 'Large: ' + r.ID : null; };
    cols[4].headerTooltip = 'Mark to market';
    o.statusPanels = ['rows', 'selected', 'filtered', { id: 'desk', align: 'right', text: function (c) { return 'Grid ' + c.model.rowCount(); } }];
    o.cellNotes = { 'Rates-1': { QTY: 'check this' } };
    o.menuItems = { column: [{ label: 'Host column', items: [{ label: 'Say hello', run: function (c) { h.said = 'hello ' + c.column; } }, { label: 'Deeper', items: [{ label: 'Deepest', run: function (c) { h.said = 'deepest ' + c.column; } }] }] }],
      cell: [{ label: 'Host cell', run: function (c) { h.said = 'cell ' + c.rowId + ' ' + c.column; } }] };
    if (q.get('overlay')) { o.overlay = q.get('overlay'); }
  }
  el.options = o;
  h.grid = el.grid;
  h.ready = true;
})();
