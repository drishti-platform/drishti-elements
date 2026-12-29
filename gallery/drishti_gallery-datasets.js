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
/* The gallery's named samples: what an example descriptor reads as data.<name>. A descriptor writes { $data: 'trades' } where a value goes;
   the mounter puts the sample there (made once per page) and the code writer prints data.trades with one comment line saying what the
   reader passes instead. A sample may be a value (rows, columns, series) or a function (a stand-in for a server's hook: an Explain call, a
   search). Every figure is synthetic and seeded (drishti_gallery-data.js). Any demo file may add its own with Drishti.gallery.dataset(). */
(function (root) {
  'use strict';
  const NS = (root.Drishti = root.Drishti || {});
  const GAL = (NS.gallery = NS.gallery || {});
  const registry = (GAL.datasets = GAL.datasets || {});

  /**
   * Registers a named sample.
   * @param {string} name the name a descriptor uses ({ $data: name })
   * @param {{as?: string, words: string, make: function({data: Object, E: Object}): *}} spec as: the name in printed code (data.<as>, default the
   *   camelCase of name); words: what it is and what a real page passes; make: builds it once from the gallery's data and libraries
   * @returns {void}
   */
  GAL.dataset = function (name, spec) {
    if (!/^[a-z][a-z0-9-]*$/.test(name)) { throw new Error('dataset name must be kebab-case: ' + name); }
    if (registry[name]) { throw new Error('dataset registered twice: ' + name); }
    if (!spec || typeof spec.make !== 'function' || !spec.words) { throw new Error('dataset ' + name + ' needs words and make'); }
    registry[name] = { name: name, as: spec.as || name.replace(/-([a-z0-9])/g, (m, c) => c.toUpperCase()), words: spec.words, make: spec.make };
  };

  const grid = (E) => Object.assign({}, E.tables, E.grid_model, E.grid_window, E.grid_view, E.grid_live);
  const ds = GAL.dataset;
  ds('trades', { words: '231 synthetic trades: ID, DESK, BOOK, TRADER, REGION, CCY, MTM, VAR, ES, TRADES (your rows)', make: (G) => G.data.trades(231) });
  ds('trades-2000', { words: '2,000 synthetic trades with the same fields (your rows)', make: (G) => G.data.trades(2000) });
  ds('trades-20000', { words: '20,000 synthetic trades with the same fields (your rows)', make: (G) => G.data.trades(20000) });
  ds('trade-columns', { as: 'columns', words: 'the grid columns of the trades: MTM additive, VaR and ES not (your column definitions)', make: (G) => G.data.COLUMNS });
  ds('row-id', { as: 'getRowId', words: 'the row identity, (row) => row.ID (your key)', make: () => (r) => r.ID });
  ds('trades-explain', { as: 'explain', words: 'a stand-in for the server\'s Explain call over the 231 trades (your server\'s Explain)',
    make: (G) => G.data.gridExplain(grid(G.E), G.make('trades')) });
  ds('trades-pivot-server', { as: 'serverPivot', words: 'a stand-in server that pivots the 231 trades, VaR diversified per cell (your server\'s pivot call)',
    make: (G) => G.data.serverPivot(grid(G.E), G.make('trades')) });
  ds('chart-series', { as: 'series', words: 'the chart samples: backtest, scenarios, desks, tenors, exposure, flows, prices (your series)', make: (G) => G.data.chart() });
  ds('world-exposure', { as: 'world', words: 'exposure by country, ISO codes (your figures by place)', make: (G) => G.data.world });
  ds('chart-explain', { as: 'explain', words: 'a stand-in for the server\'s Explain of a mark (your server\'s Explain)',
    make: (G) => G.data.chartExplain((v) => (Math.round(v / 1e5) / 10) + 'm') });
}(typeof window !== 'undefined' ? window : globalThis));
