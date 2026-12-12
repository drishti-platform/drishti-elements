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
/* The grid benchmark page (drishti_bench.html). One grid at a time, on rows loaded from a generated Arrow file (tools/bench/gen_rows.mjs).
   Drishti's grid is built through the public Grid API only; AG Grid Community (a local copy the runner serves, never part of Elements) is
   built the same way for the comparison. window.__bench.step(name) runs one measured step and returns its numbers; every time the runner
   divides by the calibration loop's, so a slower machine does not move the ratios. */
(function () {
  'use strict';
  const q = new URLSearchParams(location.search);
  const KIND = q.get('grid') || 'drishti', N = +(q.get('n') || 100000), FORM = q.get('rows') || 'views';
  const host = document.getElementById('bn-host');
  const T0 = performance.now();
  const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const median = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
  const B = window.__bench = { kind: KIND, n: N, form: FORM, marks: {}, ready: false, error: null };
  let grid = null, rows = null, ag = null, table = null;

  const NUMS = ['notional', 'mtm', 'delta', 'gamma', 'vega', 'theta', 'rate', 'spread', 'qty', 'price'];
  const TEXTS = ['desk', 'book', 'ccy', 'status', 'trade_id', 'cpty_id'], DATES = ['trade_date', 'maturity', 'settle'];

  /** A fixed amount of plain work, timed: the machine's own speed (the runner divides every time by it). */
  B.calibrate = function () {
    const runs = [];
    for (let k = 0; k < 5; k++) { const t = performance.now(); let s = 0; for (let i = 1; i < 3e6; i++) { s += Math.sqrt(i) % 7; } runs.push(performance.now() - t); if (s < 0) { throw new Error('x'); } }
    return median(runs);
  };

  function script(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('no ' + src)); document.head.appendChild(s); }); }

  /** The same 20 columns as the generated file, made here from typed arrays with a fixed seed (?synthetic=1: a test needs no data file; the form is columnar). */
  function synthetic(n) {
    const C = window.Drishti.elements.data_core;
    let s = 20261205;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const words = (prefix, k) => Array.from({ length: k }, (_, i) => prefix + String(i).padStart(2, '0'));
    const names = [], vecs = [];
    const text = (name, dict, pick) => { const codes = new Int32Array(n); for (let i = 0; i < n; i++) { codes[i] = pick(i); } names.push(name); vecs.push(new C.DictVector(codes, dict)); };
    text('desk', words('D', 8), () => Math.floor(rnd() * 8)); text('book', words('B', 40), () => Math.floor(rnd() * 40));
    text('ccy', ['USD', 'EUR', 'JPY', 'GBP', 'CAD', 'CHF'], () => Math.floor(rnd() * 6)); text('status', ['live', 'pending', 'done', 'void', 'new'], () => Math.floor(rnd() * 5));
    text('trade_id', Array.from({ length: n }, (_, i) => 'T' + String(i).padStart(8, '0')), (i) => i); text('cpty_id', words('C', 2000), () => Math.floor(rnd() * 2000));
    DATES.forEach((d) => { const a = new Float64Array(n); for (let i = 0; i < n; i++) { a[i] = 19000 + Math.floor(rnd() * 1500); } names.push(d); vecs.push(new C.NumberVector(a, null)); });
    NUMS.forEach((f, k) => {
      const a = new Float64Array(n), nulls = k === 3 || k === 7 ? new Uint8Array(n) : null;
      for (let i = 0; i < n; i++) { if (nulls && rnd() < 0.05) { nulls[i] = 1; a[i] = NaN; } else { a[i] = Math.round((rnd() - 0.45) * 2e6) / 100; } }
      names.push(f); vecs.push(new C.NumberVector(a, nulls));
    });
    return new C.ColumnTable(names, vecs);
  }

  /** Runs work and reports the longest time between two animation frames while it ran (and the two frames after), and its own time. */
  B.gaps = async function (work) {
    let last = performance.now(), max = 0, run = true;
    const tick = (now) => { max = Math.max(max, now - last); last = now; if (run) { requestAnimationFrame(tick); } };
    requestAnimationFrame(tick);
    const t = performance.now();
    await work();
    await settle();
    const ms = performance.now() - t;
    run = false;
    await frames();
    return { ms: ms, maxGapMs: max };
  };


  /** E06: builds the grid over an empty columnar model and fills it from an Arrow stream the page fetches from url and then hands on in `chunks` pieces a delay apart
   *  (a throttled stream); reports what was on screen when the first rows were drawn and how many chunks had been sent by then. */
  B.stream = async function (url, chunks, delay) {
    await script('../../vendor/apache-arrow/21.1.0/Arrow.es2015.min.js');
    const A = window.Arrow, bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
    const size = Math.ceil(bytes.length / chunks), state = { sent: 0, chunks: Math.ceil(bytes.length / size) };
    let at = 0;
    const body = new ReadableStream({ async pull(c) { await new Promise((r) => setTimeout(r, delay)); if (at >= bytes.length) { c.close(); return; } c.enqueue(bytes.subarray(at, at + size)); at += size; state.sent++; } });
    host.textContent = '';
    grid = new window.Drishti.elements.grid_view.Grid(host, { columns: [{ field: 'id', type: 'number' }, { field: 'desk' }, { field: 'qty', type: 'number' }, { field: 'big' }], layout: 'terminal', density: 'compact', rowModel: 'columnar', rows: [] });
    B.grid = grid;
    const rm = grid.model.rowModel, seen = { firstDrawnSent: null, firstRows: 0 };
    const watch = setInterval(() => { if (seen.firstDrawnSent === null && host.querySelector('.dg-row')) { seen.firstDrawnSent = state.sent; seen.firstRows = rm.rowCount(); } }, 5);
    const done = rm.stream(body, { Arrow: A });
    B.streamDone = done;
    await done; await settle(); clearInterval(watch);
    return { firstDrawnSent: seen.firstDrawnSent, firstRows: seen.firstRows, chunks: state.chunks, rows: rm.rowCount(), masked: host.querySelectorAll('.dg-row .dg-cell .drishti-mask').length };
  };

  /** Fetches the Arrow file and makes the rows (views over the columns as the product does, or plain objects). */
  B.load = async function () {
    const t = performance.now();
    if (q.get('synthetic')) { table = synthetic(N); rows = null; B.table = table; return { fetchMs: 0, decodeMs: performance.now() - t, rows: table.length }; }
    await script('../../vendor/apache-arrow/21.1.0/Arrow.es2015.min.js');
    const buf = await (await fetch('/__data/rows-' + N + '.arrow')).arrayBuffer();
    const t1 = performance.now();
    const D = window.Drishti.elements.data_core, fr = D.fromArrow(buf, window.Arrow);
    if (FORM === 'columnar') { table = window.Drishti.elements.data_core.ColumnTable.fromFrame(fr); rows = null; B.table = table; }
    else { rows = FORM === 'objects' ? fr.objects() : fr.rows(); }
    B.frame = fr;
    if (FORM === 'columnar') { B.frame = null; }                                  // the frame is dropped: the columns are all the page holds
    return { fetchMs: t1 - t, decodeMs: performance.now() - t1, rows: rows ? rows.length : table.length };
  };

  /** The grid's data options: the rows (views or objects) with their id, or the columnar table. */
  const page = () => (q.get('pagination') ? { pagination: { pageSize: +q.get('pagination') } } : {});
  const source = () => Object.assign(page(), FORM === 'columnar' ? Object.assign(q.get('worker') === '0' ? { worker: false } : q.get('worker') === '1' ? { worker: true } : {},  { rowModel: 'columnar', table: table, idField: 'trade_id' }) : { rows: rows, getRowId: (r) => r.trade_id });
  const columns = () => TEXTS.concat(DATES, NUMS).map((f) => ({ field: f, header: f, type: DATES.indexOf(f) >= 0 ? 'date' : NUMS.indexOf(f) >= 0 ? 'number' : 'text',
    width: 110, aggFunc: NUMS.indexOf(f) >= 0 ? 'sum' : undefined }));

  const drawn = () => !!host.querySelector(KIND === 'ag' ? '.ag-row' : '.dg-row') && !host.querySelector('[data-dg-drawing]');
  /** A row model that answers later (the columnar model in the data worker) lands its newest request first. */
  const landed = () => (grid && grid.model && grid.model.rowModel && grid.model.rowModel.idle ? grid.model.rowModel.idle() : Promise.resolve());
  async function settle() { await landed(); await frames(); for (let i = 0; i < 600 && !drawn(); i++) { await frames(); } await frames(); }

  /** Builds the grid and waits for the first row to be drawn: the first paint (page time) and the time from the call. */
  B.build = async function (opts) {
    host.textContent = '';
    const t = performance.now();
    if (KIND === 'ag') {
      await script('/__third/ag-grid-community.min.js');
      const A = window.agGrid;
      ag = A.createGrid(host, Object.assign({ columnDefs: TEXTS.concat(DATES, NUMS).map((f) => ({ field: f, filter: NUMS.indexOf(f) >= 0 ? 'agNumberColumnFilter' : 'agTextColumnFilter', width: 110 })),
        rowData: rows, theme: A.themeQuartz, rowHeight: 28, headerHeight: 32 }, opts || {}));
      B.api = ag;
    } else {
      const E = window.Drishti.elements.grid_view;
      grid = new E.Grid(host, Object.assign({ columns: columns(), layout: 'terminal', density: 'compact' }, source(), opts || {}));
      B.grid = grid;
    }
    const t1 = performance.now();
    await settle();
    const t2 = performance.now();
    B.marks.firstPaint = t2;
    return { constructMs: t1 - t, firstRowMs: t2 - t, firstPaintPageMs: t2 - T0, dom: host.getElementsByTagName('*').length };
  };

  /** One step: the call to the rows redrawn (two frames after the work). */
  async function timed(work) { const t = performance.now(); await work(); await settle(); return performance.now() - t; }
  const scroller = () => host.querySelector(KIND === 'ag' ? '.ag-body-vertical-scroll-viewport' : '.dg-scroll');
  const hscroller = () => host.querySelector(KIND === 'ag' ? '.ag-body-horizontal-scroll-viewport' : '.dg-scroll');

  /** A scripted scroll: down for 2.5 s at 24 rows a frame (or the rows a frame given), then across for 2.5 s; every frame's time, from requestAnimationFrame. */
  B.scroll = function (ms, rowsPerFrame) {
    ms = ms || 2500;
    rowsPerFrame = rowsPerFrame || 24;
    const run = (axis) => new Promise((res) => {
      const el = axis === 'y' ? scroller() : hscroller(), out = [];
      if (!el) { res({ frames: 0, p50: NaN, p95: NaN, max: NaN, over16: NaN, longTasks: 0, dom: 0 }); return; }
      let last = 0, start = 0, long = 0;
      const obs = typeof PerformanceObserver === 'function' ? new PerformanceObserver((l) => { long += l.getEntries().length; }) : null;
      if (obs) { try { obs.observe({ entryTypes: ['longtask'] }); } catch (e) { /* none */ } }
      const tick = (now) => {
        if (!start) { start = now; last = now; requestAnimationFrame(tick); return; }
        out.push(now - last); last = now;
        if (axis === 'y') { el.scrollTop += 28 * rowsPerFrame; } else { const max = el.scrollWidth - el.clientWidth; el.scrollLeft = (Math.floor((now - start) / 16) * 60) % (2 * max) > max ? 2 * max - (Math.floor((now - start) / 16) * 60) % (2 * max) : (Math.floor((now - start) / 16) * 60) % (2 * max); }
        if (now - start < ms) { requestAnimationFrame(tick); } else { if (obs) { obs.disconnect(); } const s = out.slice().sort((a, b) => a - b); res({ frames: out.length, p50: s[s.length >> 1], p95: s[Math.floor(s.length * 0.95)], max: s[s.length - 1], over16: out.filter((x) => x > 16.7 * 1.1).length / out.length, longTasks: long, dom: host.getElementsByTagName('*').length }); }
      };
      requestAnimationFrame(tick);
    });
    return run('y').then((down) => { scroller().scrollTop = 0; return run('x').then((across) => ({ down: down, across: across })); });
  };

  const sortBy = (colId, dir) => (KIND === 'ag' ? () => ag.applyColumnState({ state: [{ colId: colId, sort: dir }], defaultState: { sort: null } }) : () => grid.model.setSortModel(dir ? [{ colId: colId, sort: dir }] : []));
  const filterBy = (m, quick) => (KIND === 'ag'
    ? () => { ag.setFilterModel(m ? Object.keys(m).reduce((o, k) => { const f = m[k]; o[k] = f.type === 'number' ? { filterType: 'number', type: 'inRange', filter: f.value, filterTo: f.valueTo } : { filterType: 'text', type: 'contains', filter: f.value }; return o; }, {}) : null); ag.setGridOption('quickFilterText', quick || ''); }
    : () => { grid.model.setFilterModel(m || {}); grid.model.setQuickFilter(quick || ''); });
  const set50 = () => { if (FORM === 'columnar') { return table.vector('cpty_id').dict.slice(0, 50); } const seen = new Set(); for (let i = 0; i < rows.length && seen.size < 50; i++) { seen.add(rows[i].cpty_id); } return Array.from(seen); };

  const STEPS = {
    sortNumber: () => timed(sortBy('mtm', 'asc')), sortText: () => timed(sortBy('book', 'asc')), sortThree: () => timed(KIND === 'ag'
      ? () => ag.applyColumnState({ state: [{ colId: 'desk', sort: 'asc', sortIndex: 0 }, { colId: 'ccy', sort: 'desc', sortIndex: 1 }, { colId: 'mtm', sort: 'asc', sortIndex: 2 }], defaultState: { sort: null } })
      : () => grid.model.setSortModel([{ colId: 'desk', sort: 'asc' }, { colId: 'ccy', sort: 'desc' }, { colId: 'mtm', sort: 'asc' }])),
    sortClear: () => timed(sortBy('mtm', null)),
    filterText: () => timed(filterBy({ book: { type: 'text', op: 'contains', value: 'B07' } })),
    filterNumber: () => timed(filterBy({ mtm: { type: 'number', op: 'between', value: -1e5, valueTo: 1e5 } })),
    filterSet50: () => (KIND === 'ag' ? Promise.resolve(null) : timed(filterBy({ cpty_id: { type: 'set', values: set50() } }))),
    filterQuick: () => timed(filterBy(null, 'USD pending')),
    filterClear: () => timed(filterBy(null, '')),
    groupOne: () => (KIND === 'ag' ? Promise.resolve(null) : timed(() => grid.model.setRowGroups(['desk']))),
    groupThree: () => (KIND === 'ag' ? Promise.resolve(null) : timed(() => grid.model.setRowGroups(['desk', 'book', 'ccy']))),
    expandAll: () => (KIND === 'ag' ? Promise.resolve(null) : timed(() => grid.model.rowModel.expandToLevel(Infinity))),
    groupClear: () => (KIND === 'ag' ? Promise.resolve(null) : timed(() => grid.model.setRowGroups([]))),
    pivot: async () => {
      if (KIND === 'ag') { return null; }
      const t = performance.now();
      host.textContent = '';
      const E = window.Drishti.elements.grid_view;
      grid = new E.Grid(host, Object.assign({ columns: columns(), layout: 'terminal', density: 'compact' }, source(), {
        pivot: { rows: ['desk', 'book'], columns: ['ccy'], values: [{ colId: 'mtm', aggFunc: 'sum' }, { colId: 'notional', aggFunc: 'sum' }], filters: [] } }));
      await grid.model.runPivot();
      await settle();
      return performance.now() - t;
    }
  };
  B.steps = Object.keys(STEPS);
  B.step = async function (name) { return STEPS[name](); };
  B.heap = () => (performance.memory ? performance.memory.usedJSHeapSize : null);
  B.domCount = () => document.getElementsByTagName('*').length;
  B.ready = true;
}());
