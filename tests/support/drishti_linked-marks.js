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
/* The marks harness: the views' vector V001 painted with a linked painter. The Orders table (a row-listing panel) and the By-country bars join one group;
   run() brushes a country and the stub server answers each listener with its marks (partial and stale for the table, thinned for the bars). */
(function () {
  'use strict';
  const E = window.Drishti.elements, V = E.views_core, L = E.linked, D = E['data-core'] || E.libs['drishti-data-core'];
  const q = new URLSearchParams(location.search), H = window.__harness = { ready: false, error: null, said: [] };
  if (q.get('theme')) { document.documentElement.setAttribute('data-theme', q.get('theme')); }
  const rows = []; for (let i = 0; i < 40; i++) { rows.push({ id: 'T-' + i, country: ['FRA', 'DEU', 'ESP', 'ITA'][i % 4] }); }
  const frame = new L.PageFrame().declare('orders', { key: ['id'] });
  frame.ingest('orders', {}, { table: D.ColumnTable.fromRows(rows) });
  const co = H.co = new L.LinkCoordinator({ frame: frame, debounce: 10 });
  const answers = {
    orders: () => ({ historical: true, stale: true, marks: { asOf: '2026-11-06', staleSince: Date.now() - 4 * 60000, partial: true, cap: 200000, rowsSeen: 1412330, cut: 'only the first 200000 of 1412330 rows are shown', why: 'a request returns at most 200000 rows' } }),
    'by-country': () => ({ marks: { thinned: true, thinnedIn: 7449, thinnedOut: 1500, method: 'lttb', rule: 'keeps peaks and dips, at most 1500 points a series' } })
  };
  const lp = H.lp = L.linkedPainter({ coordinator: co, announce: (t) => { H.said.push(t); E.kernel.announce(t); }, ask: (p) => (answers[p.id] ? async () => answers[p.id]() : null) });
  const el = document.getElementById('hx-view');
  fetch('../../elements/drishti-views-spec/spec/drishti_vectors.json').then((r) => r.json()).then((vec) => {
    const view = JSON.parse(JSON.stringify(vec.views[0].view));
    view.panels.forEach((p) => { if (p.id === 'orders' || p.id === 'by-country') { p.entry = 'orders'; p.interact = { as: 'filter', brush: 'pick', by: 'country' }; } });
    H.handle = V.paint(el, view, { shadow: q.get('shadow') !== '0', linked: lp, validate: 'off' });
    return H.handle.ready;
  }).then(() => { H.ready = true; }, (e) => { H.error = String(e && e.stack || e); H.ready = true; });
  /** brushes a country from the bars: the table is asked (partial, stale), and the bars too (thinned) when another panel brushed */
  H.run = async () => { co.publish('by-country', { kind: 'keys', ids: ['T-1'] }); co.publish('orders', { kind: 'keys', ids: ['T-2'] }); await co.flush(); };
})();
