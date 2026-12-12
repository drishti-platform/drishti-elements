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
/* The tree and filter harness: window.__harness = {ready, grid}. ?mode=tree: 7 rows that name their parent (one orphan); ?mode=filter: 40 flat rows. */
(function () {
  'use strict';
  var q = new URLSearchParams(location.search), h = window.__harness = { ready: false };
  var theme = q.get('theme'); if (theme) { document.documentElement.setAttribute('data-theme', theme); }
  var mode = q.get('mode') || 'tree', opts;
  if (mode === 'tree') {
    var rows = [{ id: 'bank', parent: null, name: 'Bank', qty: 1 }, { id: 'rates', parent: 'bank', name: 'Rates', qty: 2 }, { id: 'irs1', parent: 'rates', name: 'IRS-1', qty: 10 },
      { id: 'irs2', parent: 'rates', name: 'IRS-2', qty: 20 }, { id: 'fx', parent: 'bank', name: 'FX', qty: 4 }, { id: 'fwd', parent: 'fx', name: 'Fwd', qty: 40 },
      { id: 'orphan', parent: 'gone', name: 'Orphan', qty: 7 }];
    opts = { columns: [{ field: 'name', header: 'Name' }, { field: 'qty', header: 'Qty', type: 'number', aggFunc: 'sum' }], rows: rows, getRowId: function (r) { return r.id; },
      treeData: true, parentIdField: 'parent', treeLabelField: 'name', groupDefaultExpanded: -1, treeFilterMode: q.get('filter') || undefined, treeRollup: q.get('rollup') === '1' };
  } else if (mode === 'edit') {
    var desks = []; for (var k = 1; k <= 12; k++) { desks.push('Desk ' + k); }
    var erows = [{ id: 'a', note: 'one', when: '2026-11-06T14:30', desk: 'Desk 1', stars: 2, live: true }, { id: 'b', note: 'two', when: null, desk: 'Desk 2', stars: 1, live: false }];
    opts = { columns: [{ field: 'id', header: 'Id' }, { field: 'note', header: 'Note', editable: true, editor: 'largeText' }, { field: 'when', header: 'When', editable: true, editor: 'datetime' },
      { field: 'desk', header: 'Desk', editable: true, loadOptions: function () { h.loads = (h.loads || 0) + 1; return new Promise(function (ok) { setTimeout(function () { ok(desks); }, 20); }); } },
      { field: 'stars', header: 'Stars', type: 'number', editable: true, editor: 'stars' }, { field: 'plain', header: 'Plain', editable: function (r) { return r.live; } }],
      rows: erows, getRowId: function (r) { return r.id; },
      editors: { stars: function (c) { var b = document.createElement('button'), n = c.value || 0; b.type = 'button'; b.className = 'host-stars'; b.textContent = String(n); b.setAttribute('aria-label', c.label);
        b.addEventListener('click', function () { n = (n % 5) + 1; b.textContent = String(n); }); c.host.appendChild(b); return { getValue: function () { return n; }, focus: function () { b.focus(); } }; } } };
  } else {
    var words = ['Alpha', 'Beta', 'Café', 'Delta', 'cafe au lait'], data = [];
    for (var i = 0; i < 40; i++) { data.push({ id: 'r' + i, name: words[i % 5] + ' ' + i, qty: i, day: '2026-01-' + (10 + (i % 20)) }); }
    opts = { columns: [{ field: 'name', header: 'Name' }, { field: 'qty', header: 'Qty', type: 'number' }, { field: 'day', header: 'Day', type: 'date' }], rows: data, getRowId: function (r) { return r.id; } };
  }
  opts.layout = 'terminal'; opts.density = 'compact'; opts.label = 'Test grid';
  var el = document.createElement('drishti-grid');
  el.setAttribute('layout', 'terminal'); el.setAttribute('density', 'compact');
  document.getElementById('stage').appendChild(el);
  el.options = opts;
  h.grid = el.grid;
  h.ready = true;
})();
