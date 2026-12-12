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
/* The incremental live chart harness: window.__harness = {ready, push(n), optionOf(which), rows, stats}. */
(function () {
  'use strict';
  var E = window.Drishti.elements, h = window.__harness = { ready: false, i: 0 };
  try {
    var spec = function () { return { kind: 'line', x: { field: 'TS', type: 'time' }, y: { field: 'PX' }, id: 'id', height: 220, live: { keep: 40, throttleMs: 0 } }; };
    var live = new E.chart_core.Chart(document.getElementById('live'), spec(), { echarts: window.echarts }), ref = new E.chart_core.Chart(document.getElementById('ref'), spec(), { echarts: window.echarts });
    var lc = new E.linked_live.LiveChart(live);
    var tick = function (i) { return { id: 'k' + i, TS: 1700000000000 + i * 10, PX: 100 + (i % 7) * 0.25 }; };
    h.push = function (n) { var rows = []; for (var k = 0; k < n; k++) { rows.push(tick(h.i++)); } lc.push(rows); };
    h.flush = function () { lc.flush(); ref.rows = live.rows.slice(); ref.draw(); };
    h.dataOf = function (which) { var c = which === 'ref' ? ref : live; return c.engine.getOption().series[0].data.map(function (p) { return Array.isArray(p) ? p : p.value; }); };
    h.stats = function () { return lc.stats; };
    h.rowsLen = function () { return live.rows.length; };
    live.ready.then(function () { return ref.ready; }).then(function () { h.ready = true; });
  } catch (e) { h.error = String(e && e.stack || e); h.ready = true; }
})();
