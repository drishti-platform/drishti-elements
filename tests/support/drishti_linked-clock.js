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
/* The clock harness: the views' vector V001 painted with a linked painter and the time strip above it. By-country and Weekly cost read the entry `orders`
   (which can answer as of a date); the Orders table reads `feed`, a table that keeps no history ("live only" in the past). The stub server answers as of the
   clock. Address: ?theme=simple|simple-dark &shadow=0 &delay=ms. */
(function () {
  'use strict';
  const E = window.Drishti.elements, V = E.views_core, L = E.linked, D = E['data-core'] || E.libs['drishti-data-core'];
  const q = new URLSearchParams(location.search), H = window.__harness = { ready: false, error: null, said: [], asked: [], events: [], delay: Number(q.get('delay') || 0) };
  if (q.get('theme')) { document.documentElement.setAttribute('data-theme', q.get('theme')); }
  const rows = []; for (let i = 0; i < 40; i++) { rows.push({ id: 'T-' + i, country: ['FRA', 'DEU', 'ESP', 'ITA'][i % 4] }); }
  const frame = new L.PageFrame().declare('orders', { key: ['id'] }).declare('feed', { key: ['id'], capabilities: { asOf: false } });
  frame.ingest('orders', {}, { table: D.ColumnTable.fromRows(rows) });
  frame.ingest('feed', {}, { table: D.ColumnTable.fromRows(rows) });
  const clock = H.clock = new L.PageClock({ bus: E.kernel.bus });
  const co = H.co = new L.LinkCoordinator({ frame: frame, clock: clock, debounce: 10 });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  E.kernel.bus.on('asof.changed', (p) => H.events.push({ mode: p.mode, source: p.source, paused: p.paused }));
  const asOf = H.asOf = E.app.asOfControl(document, { kind: 'date', min: '2026-11-02', max: '2026-11-27', strip: true, announce: false, label: 'Page as of' });
  document.getElementById('hx-clock').appendChild(asOf.el);
  const lp = H.lp = L.linkedPainter({ coordinator: co, live: () => asOf.goLive(), announce: (t) => { H.said.push(t); E.kernel.announce(t); },
    ask: (p) => async (req) => { H.asked.push({ id: p.id, asOf: req.asOf }); if (H.delay) { await wait(H.delay); }
      return req.asOf === 'live' ? { count: 40, version: { epoch: 1, seq: 1 } } : { count: 31, version: { epoch: 1, seq: 1 }, historical: true, asOf: E.values.asOfWords ? E.values.asOfWords(req.asOf) : JSON.stringify(req.asOf) }; } });
  const el = document.getElementById('hx-view');
  fetch('../../elements/drishti-views-spec/spec/drishti_vectors.json').then((r) => r.json()).then((vec) => {
    const view = JSON.parse(JSON.stringify(vec.views[0].view));
    view.panels.forEach((p) => { if (p.id === 'by-country' || p.id === 'trend') { p.entry = 'orders'; } if (p.id === 'orders') { p.entry = 'feed'; } });
    H.handle = V.paint(el, view, { shadow: q.get('shadow') !== '0', linked: lp, validate: 'off' });
    return H.handle.ready;
  }).then(() => { H.ready = true; }, (e) => { H.error = String(e && e.stack || e); H.ready = true; });
})();
