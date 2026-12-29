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
  var cols = [{ field: 'ID', header: 'Trade', width: 110, fixedPlace: true }, { field: 'DESK', header: 'Desk', width: 100, fixedPin: true, canGroup: true },
    { field: 'BOOK', header: 'Book', width: 90, canGroup: true }, { field: 'QTY', header: 'Qty', type: 'number', width: 90 },
    { field: 'MTM', header: 'MTM', type: 'number', format: 'amount0', width: 100 }, { field: 'NOTE', header: 'Note', width: 90, movable: false }];
  var el = document.createElement('drishti-grid');
  document.getElementById('stage').appendChild(el);
  var o = { columns: cols, rows: rows, getRowId: function (r) { return r.ID; }, layout: 'terminal', density: 'compact', label: 'Trades', title: 'Trades', checkboxes: false };
  if (feature === 'headings') { o.headingDrag = true; o.groupWell = true; }
  if (feature === 'sidebar') {
    o.sidePanel = { panes: ['columns', 'filters', { id: 'host', label: 'Notes', icon: '✎', render: function (el) { el.setAttribute('data-host-pane', '1'); var p = document.createElement('p'); p.id = 'host-text'; p.textContent = 'Host pane for ' + rows.length + ' trades'; el.appendChild(p); return function () { h.hostClosed = (h.hostClosed || 0) + 1; }; } }] };
    if (q.get('open')) { o.sidePanel.open = q.get('open'); }
  }
  if (feature === 'extras') {
    cols[3].tooltip = function (v, r) { return v > 150 ? 'Large: ' + r.ID : null; };
    cols[4].headerTooltip = 'Mark to market';
    o.statusItems = ['rows', 'selected', 'filtered', { id: 'desk', align: 'right', text: function (c) { return 'Grid ' + c.model.rowCount(); } }];
    o.cellNotes = { 'Rates-1': { QTY: 'check this' } };
    o.pinRows = true;
    o.menuItems = { column: [{ label: 'Host column', items: [{ label: 'Say hello', run: function (c) { h.said = 'hello ' + c.column; } }, { label: 'Deeper', items: [{ label: 'Deepest', run: function (c) { h.said = 'deepest ' + c.column; } }] }] }],
      cell: [{ label: 'Host cell', run: function (c) { h.said = 'cell ' + c.rowId + ' ' + c.column; } },
        { label: 'Desk only', icon: '★', visible: function (c) { return c.column === 'DESK'; }, run: function (c) { h.said = 'desk ' + c.rowId; } },
        { label: 'Not yet', disabled: function () { return true; }, why: 'Turned off by the host', run: function () { h.said = 'not yet'; } }] };
    cols[5].headerRenderer = function (c) {                                        // the host draws the Note heading's words (a kit's component does the same)
      var s = document.createElement('span'); s.setAttribute('data-host-head', c.sort || 'none'); s.textContent = c.label + ' ✎'; return s;
    };
    if (q.get('overlay')) { o.overlay = q.get('overlay'); }
  }
  if (feature === 'spans') { cols[1].rowSpan = function (r) { return (r.QTY / 10 - 1) % 3 === 0 ? 3 : 1; }; o.checkboxes = false; }
  if (feature === 'rowdrag') {
    var small = rows.slice(0, 8).map(function (r) { return Object.assign({}, r, { ID: 'S-' + r.ID }); });
    o.rowDrag = { group: 'trades', onDrop: function (c) { h.dropped = c.ids; } };
    o.rows = rows.slice(0, 12);
    o.checkboxes = true;
    var other = document.createElement('drishti-grid');
    other.id = 'other';
    document.getElementById('stage').appendChild(other);
    var zone = document.createElement('div'); zone.id = 'zone'; zone.textContent = 'Drop here'; document.getElementById('stage').appendChild(zone);
    o.rowDrag.dropZone = '#zone';
    other.options = { columns: cols, rows: small, getRowId: function (r) { return r.ID; }, layout: 'terminal', density: 'compact', label: 'Other', checkboxes: false, rowDrag: { group: 'trades' } };
    h.other = other.grid;
    if (q.get('tree')) {
      var tree = [{ id: 'r1', name: 'Root one', parent: null, QTY: 1 }, { id: 'c1', name: 'Child one', parent: 'r1', QTY: 2 }, { id: 'c2', name: 'Child two', parent: 'r1', QTY: 3 }, { id: 'r2', name: 'Root two', parent: null, QTY: 4 }, { id: 'c3', name: 'Child three', parent: 'r2', QTY: 5 }];
      var t = document.createElement('drishti-grid'); t.id = 'tree'; document.getElementById('stage').appendChild(t);
      t.options = { columns: [{ field: 'name', header: 'Name' }, { field: 'QTY', header: 'Qty', type: 'number' }], rows: tree, getRowId: function (r) { return r.id; }, layout: 'terminal', density: 'compact', label: 'Tree', checkboxes: false,
        treeData: true, parentIdField: 'parent', treeLabelField: 'name', openLevels: -1, rowDrag: {} };
      h.tree = t.grid;
    }
  }
  if (feature === 'align') {
    var low = document.createElement('drishti-grid'); low.id = 'low'; document.getElementById('stage').appendChild(low);
    low.options = { columns: cols.map(function (c) { return Object.assign({}, c, { fixedPlace: false, fixedPin: false, movable: true }); }), rows: rows.slice(0, 6), getRowId: function (r) { return r.ID; }, layout: 'terminal', density: 'compact', label: 'Totals', checkboxes: false };
    h.other = low.grid;
    o.alignWith = [low.grid];
  }
  el.options = o;
  h.grid = el.grid;
  h.ready = true;
})();
