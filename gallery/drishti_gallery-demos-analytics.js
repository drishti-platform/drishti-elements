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
/* The gallery's demo of drishti-analytics (preview, off as shipped): a seeded table of a million rows handed to the analytics worker by transfer,
   a grid over it through analyticsSource (sort, filter and group levels asked of the worker), one chart fed by chartFeed from a grouped plan,
   and the worker's ledger. A step the vendored kernel file cannot answer yet is shown with its words (AN-422), not hidden. */
(function (root) {
  'use strict';
  const NS = (root.Drishti = root.Drishti || {});
  const GAL = (NS.gallery = NS.gallery || {});
  const demos = (GAL.demos = GAL.demos || []);

  const create = function (host, data, options) {
    const AN = Drishti.elements.analytics;
    /** A seeded table held by column: words as arrays, numbers as typed arrays. */
    const seeded = function (n) {
      const DESK = ['Rates', 'Credit', 'FX', 'Equities', 'Commodities', 'Treasury'];
      const CCY = ['USD', 'CAD', 'EUR', 'JPY'];
      const desk = new Array(n);
      const ccy = new Array(n);
      const book = new Array(n);
      const mtm = new Float64Array(n);
      const qty = new Float64Array(n);
      let s = 20261229;
      const next = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      for (let i = 0; i < n; i++) {
        desk[i] = DESK[Math.floor(next() * 6)]; ccy[i] = CCY[Math.floor(next() * 4)]; book[i] = 'B' + Math.floor(next() * 40);
        mtm[i] = Math.round((next() - 0.48) * 2000000) / 100; qty[i] = Math.floor(next() * 200) - 100;
      }
      return { desk: desk, ccy: ccy, book: book, mtm: mtm, qty: qty };
    };
    const an = new AN.AnalyticsRunner({ enabled: true });              // off unless the page says so: this demo is the page saying so
    const top = host.appendChild(document.createElement('p'));
    top.setAttribute('role', 'status');
    const ledger = host.appendChild(document.createElement('p'));
    const gridBox = host.appendChild(document.createElement('div'));
    gridBox.style.height = '300px';
    const chart = host.appendChild(document.createElement('drishti-chart'));
    let grid = null;
    let feed = null;
    let gone = false;
    if (an.state !== 'ready') { top.textContent = 'The analytics preview is unavailable here (' + an.state + '): a page keeps its server source.'; return { destroy: () => { host.textContent = ''; } }; }
    top.textContent = 'Handing ' + options.rows.toLocaleString('en') + ' seeded rows to the analytics worker…';
    const t0 = performance.now();
    an.table({ columns: seeded(options.rows), name: 'trades', load: () => ({ columns: seeded(options.rows) }) }).then(function (t) {
      if (gone) { return null; }
      top.textContent = t.rows.toLocaleString('en') + ' rows in the worker in ' + Math.round(performance.now() - t0) + ' ms (kernel ' + t.wasm.slice(0, 12) + '…). Figures here are previews.';
      grid = new Drishti.elements.grid_view.Grid(gridBox, { rowModel: 'server', datasource: AN.analyticsSource(an, t), title: 'Trades (page-held, asked of the worker)', layout: 'terminal', density: 'compact',
        columns: [{ field: 'desk', header: 'Desk', filter: 'set', values: ['Rates', 'Credit', 'FX', 'Equities', 'Commodities', 'Treasury'] }, { field: 'ccy', header: 'Ccy' }, { field: 'book', header: 'Book' },
          { field: 'mtm', header: 'MTM', type: 'number', agg: 'sum' }, { field: 'qty', header: 'Qty', type: 'number', agg: 'sum' }] });
      const view = { el: chart, spec: null, setSpec: function (next) { view.spec = next; chart.spec = next; } };
      view.setSpec({ kind: 'bar', title: 'MTM by desk (preview)', x: 'desk', series: ['mtm'], y: { format: 'money' }, data: { columns: ['desk', 'mtm'], values: [] } });
      feed = AN.chartFeed(an, t, { v: 1, groupBy: ['desk'], aggregates: [{ as: 'mtm', op: 'sum', col: 'mtm' }] }, view,
        { onError: function (e) { top.textContent = 'The chart\'s plan was refused: ' + e.message; } });
      return feed.ready.then(() => an.stats());
    }).then(function (st) {
      if (st && !gone) { ledger.textContent = 'Ledger: ' + st.tables.length + ' table(s), ' + Math.round(st.bytes / 1048576) + ' MB held in the worker.'; }
    }, function (e) { if (!gone) { top.textContent = 'Refused: ' + e.message; } });
    return { destroy: function () { gone = true; if (feed) { feed.stop(); } if (grid) { grid.destroy(); } an.dispose(); host.textContent = ''; } };
  };

  demos.push({
    id: 'analytics-preview', library: 'drishti-analytics', title: 'Analytics in the browser (preview): a million page-held rows', about: 'drishti_analytics-source.js', types: [], events: [], keys: [],
    summary: 'A table the page already holds, handed to the one data worker by transfer and asked by JSON plans that the vendored WebAssembly kernel runs: a grid\'s sort, filter and group levels and a chart from a grouped plan, off the page\'s thread. Preview and off as shipped; official figures stay the server\'s.',
    examples: [{ id: 'analytics-million', title: 'A grid and a chart over 1,000,000 rows', words: 'AnalyticsRunner({enabled: true}) is the page turning the preview on; analyticsSource is the grid\'s server-side source, chartFeed the chart\'s. A step this kernel file cannot run yet is refused in words.',
      height: 640, component: 'drishti-analytics#AnalyticsRunner', options: { rows: 1000000 }, create: create }]
  });
}(typeof window !== 'undefined' ? window : globalThis));
