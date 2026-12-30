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
/* The brush harness: the views' vector V001 with a line (26 weeks), bars, a table and a scatter, painted with a linked painter and the chip strip. The stub
   server answers each listener after H.delay ms with the count of rows the brush leaves (it does not compute figures: it only stands for the server). The
   orders entry has country and week; the plans entry has week and cost only, so a country brush says "not filtered (no such field)" on the scatter. */
(function () {
  'use strict';
  const E = window.Drishti.elements, V = E.views_core, L = E.linked, D = E['data-core'] || E.libs['drishti-data-core'];
  const q = new URLSearchParams(location.search), H = window.__harness = { ready: false, error: null, said: [], delay: Number(q.get('delay') || 0), asked: [] };
  if (q.get('theme')) { document.documentElement.setAttribute('data-theme', q.get('theme')); }
  const countries = ['FRA', 'DEU', 'ESP', 'ITA'], weeks = []; for (let i = 1; i <= 26; i++) { weeks.push('W' + i); }
  const rows = []; for (let i = 0; i < 40; i++) { rows.push({ id: 'T-' + i, country: countries[i % 4], week: 'W' + (1 + (i % 26)) }); }
  const frame = new L.PageFrame().declare('orders', { key: ['id'] }).declare('plans', { key: ['id'] });
  frame.ingest('orders', {}, { table: D.ColumnTable.fromRows(rows) });
  frame.ingest('plans', {}, { table: D.ColumnTable.fromRows([{ id: 'P-1', week: 'W1', cost: 3 }]) });
  const co = H.co = new L.LinkCoordinator({ frame: frame, debounce: Number(q.get('debounce') || 20) });   // ?debounce=ms: a test whose keys must land in one debounce on a loaded machine
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const lp = H.lp = L.linkedPainter({ coordinator: co, announce: (t) => { H.said.push(t); E.kernel.announce(t); },
    ask: (p) => (p.id === 'by-country' || p.id === 'orders' || p.id === 'trend' || p.id === 'sc' || p.id === 'hist' ? async (req) => { H.asked.push({ id: p.id, filter: req.filter, highlight: req.highlight }); if (H.delay) { await wait(H.delay); } return { count: p.id === "orders" ? 7 : 26, version: { epoch: 1, seq: 1 } }; } : null) });
  const el = document.getElementById('hx-view');
  fetch('../../elements/drishti-views-spec/spec/drishti_vectors.json').then((r) => r.json()).then((vec) => {
    const view = JSON.parse(JSON.stringify(vec.views[0].view)), by = {};
    view.panels.forEach((p) => { by[p.id] = p; });
    const trend = by.trend, orders = by.orders, bars = by['by-country'];
    trend.title = 'Weekly cost'; trend.data = { x: weeks, series: [{ label: 'Cost', values: weeks.map((_, i) => 40 + (i * 7) % 23), tone: 'accent' }], unit: 'k$' };
    trend.entry = 'orders'; trend.interact = { as: 'filter', brush: 'x', by: 'week' };
    bars.entry = 'orders'; bars.interact = { as: 'filter', brush: 'pick', by: 'country' };
    orders.entry = 'orders'; orders.interact = { as: 'filter', brush: 'pick', by: 'country' };
    const sc = { id: 'sc', kind: 'scatter', title: 'Cost by week', area: 'main', inferred: false, empty: false, entry: 'plans', interact: { as: 'filter', brush: 'xy', by: ['week', 'cost'] }, data: { points: [{ x: 1, y: 9, label: 'a' }, { x: 5, y: 3, label: 'b' }, { x: 3, y: 4, label: 'c' }, { x: 8, y: 8, label: 'd' }], xLabel: 'week', yLabel: 'cost' } };
    view.panels = [trend, bars, orders, sc];
    if (q.get('hist')) {      // a histogram of bins the server computed: a drag over its bins ranges the field they cover (from the first bin's start to the last bin's end)
      const bins = []; for (let i = 0; i < 10; i++) { bins.push({ from: i * 10, to: (i + 1) * 10, count: 3 + (i * 5) % 7, label: (i * 10) + ' to ' + ((i + 1) * 10) }); }
      view.panels.push({ id: 'hist', kind: 'histogram', title: 'Cost bins', area: 'main', inferred: false, empty: false, entry: 'plans', interact: { as: 'filter', brush: 'x', by: ['cost'] }, data: { bins: bins, count: 100, fmt: null } });
    }
    H.handle = V.paint(el, view, { shadow: q.get('shadow') !== '0', linked: lp, validate: 'off' });
    return H.handle.ready;
  }).then(() => { H.ready = true; }, (e) => { H.error = String(e && e.stack || e); H.ready = true; });
  /** more brushes than one row holds: n synthetic publishers on the page, each with a long word */
  H.crowd = (n) => { for (let i = 0; i < n; i++) { const id = 'x' + i; co.register({ id: id, kind: 'hbar', title: 'Crowd panel number ' + i, entry: 'orders', interact: { as: i % 2 ? 'highlight' : 'filter', brush: 'pick', by: 'country' } }); co.publish(id, L.pickContext(['country'], [['Country number ' + i]])); } };
})();
