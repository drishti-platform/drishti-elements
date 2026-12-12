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
/* The graph canvas harness: window.__harness = {ready, doc, sel, canvas, stack, ops}. Synthetic formation. */
(function () {
  'use strict';
  var E = window.Drishti.elements, K = E.designer, G = E.designer_graph, h = window.__harness = { ready: false, ops: [] };
  try {
    var theme = new URLSearchParams(location.search).get('theme');
    if (theme) { document.documentElement.setAttribute('data-theme', theme); }
    var kinds = {
      role: { label: 'Role', ports: [{ id: 'in', dir: 'in', type: 'message', label: 'In' }, { id: 'out', dir: 'out', type: 'message', label: 'Out' }, { id: 'log', dir: 'out', type: 'log', label: 'Log' }] },
      board: { label: 'Board', ports: [{ id: 'in', dir: 'in', type: 'message', label: 'In' }, { id: 'notes', dir: 'in', type: 'any', label: 'Notes' }] },
      topic: { label: 'Topic', ports: [{ id: 'in', dir: 'in', type: 'log', label: 'Log in' }, { id: 'out', dir: 'out', type: 'message', label: 'Out' }] }
    };
    var sel = new K.Selection(), hub = new K.DragHub(), stack = new K.CommandStack(), doc = new G.GraphDoc({ kinds: kinds, stack: stack });
    var canvas = new G.GraphCanvas(document.getElementById('canvas'), { doc: doc, selection: sel, hub: hub, label: 'Formation canvas' });
    var palette = new K.Palette(document.getElementById('palette'), { hub: hub, label: 'Node kinds', entries: Object.keys(kinds).map(function (k) { return { id: k, label: kinds[k].label, category: 'Nodes' }; }) });
    palette.on('add', function (a) { canvas.addAt(a.entry.id); });
    doc.on('ops', function (e) { h.ops.push(e); });
    sel.on('change', function (s) { document.getElementById('selection').textContent = 'selected: ' + s.ids.join(','); });
    h.doc = doc; h.sel = sel; h.canvas = canvas; h.stack = stack; h.palette = palette;
    h.load = function (d) { doc.load(d); };
    h.ready = true;
  } catch (e) { h.error = String(e && e.stack || e); h.ready = true; }
})();
