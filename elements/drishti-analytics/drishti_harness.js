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
/* The analytics harness (drishti_harness.html). window.__harness is what the browser test reads:
   {ready, error, state, wasm, bits: {cases, mismatches}, put: {rows, ms, bytes}, plans: [{name, ms, ok, rows, code, words}], caps: {code, words}, pivot: {ms, rows, columns, cells},
    restart: {back, gone}, mapping: [{name, same, code}], unavailable: {state, code}, ledger, longest}. Figures are timings and counts; nothing here
   is a server figure. */
(function () {
  'use strict';
  const E = window.Drishti.elements, AN = E.analytics, D = E.data_core, q = new URLSearchParams(location.search);
  const h = (window.__harness = { ready: false, error: null, state: null, wasm: null, bits: null, put: null, plans: [], caps: null, pivot: null, restart: null, mapping: [], unavailable: null, ledger: 0, longest: 0 });
  const status = (t) => { document.getElementById('status').textContent = t; };
  const N = Math.max(1000, Math.min(4000000, Number(q.get('rows')) || 1000000));
  const now = () => performance.now();

  // the page's longest block while the plans run (listed, not blocking); Chromium reports long tasks, the others leave 0
  try { new PerformanceObserver((l) => { l.getEntries().forEach((e) => { h.longest = Math.max(h.longest, Math.round(e.duration)); }); }).observe({ entryTypes: ['longtask'] }); } catch (e) { h.longest = -1; }   // silent: not every browser reports long tasks

  /** A seeded table: three word columns, a true/false column, four number columns. */
  function columns(n) {
    let s = 20261229;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const DESK = ['Rates', 'Credit', 'Fx', 'Equities', 'Commodities', 'Treasury'], CCY = ['USD', 'CAD', 'EUR', 'JPY'];
    const desk = new Array(n), ccy = new Array(n), book = new Array(n), flag = new Array(n);
    const qty = new Float64Array(n), px = new Float64Array(n), mtm = new Float64Array(n), w = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      desk[i] = DESK[Math.floor(rnd() * 6)]; ccy[i] = CCY[Math.floor(rnd() * 4)]; book[i] = 'B' + Math.floor(rnd() * 40); flag[i] = rnd() < 0.5;
      qty[i] = Math.floor(rnd() * 200) - 100; px[i] = Math.round(rnd() * 1e6) / 100; mtm[i] = Math.round((rnd() - 0.5) * 2e6) / 100; w[i] = rnd() * 2;
    }
    return { desk: desk, ccy: ccy, book: book, flag: flag, qty: qty, px: px, mtm: mtm, w: w };
  }

  const PLANS = [
    ['figures', { v: 1, aggregates: [{ as: 'sum', op: 'sum', col: 'mtm' }, { as: 'n', op: 'count' }, { as: 'mean', op: 'mean', col: 'px' }] }],
    ['filter by words', { v: 1, filter: { col: 'ccy', in: ['USD', 'CAD'] }, aggregates: [{ as: 'sum', op: 'sum', col: 'mtm' }, { as: 'n', op: 'count' }] }],
    ['filter by a number', { v: 1, filter: { col: 'mtm', lt: 0 }, aggregates: [{ as: 'n', op: 'count' }] }],
    ['groups', { v: 1, groupBy: ['desk'], aggregates: [{ as: 'total', op: 'sum', col: 'mtm' }, { as: 'n', op: 'count' }] }],
    ['groups, weighted', { v: 1, groupBy: ['book'], aggregates: [{ as: 'w', op: 'wsum', col: 'mtm', weight: 'w' }] }],
    ['quantile R7', { v: 1, aggregates: [{ as: 'q', op: 'quantile', col: 'px', p: 0.99, rule: 'R7' }] }],
    ['histogram', { v: 1, aggregates: [{ as: 'h', op: 'hist', col: 'mtm', bins: 50, lo: -10000, hi: 10000 }] }],
    ['a window of rows', { v: 1, select: ['desk', 'ccy', 'mtm'], limit: { offset: Math.floor(N / 2), rows: 100 } }],
    ['sort, top 100', { v: 1, sort: [{ col: 'mtm', dir: 'desc' }], limit: { rows: 100 } }],
    ['two filters', { v: 1, filter: { and: [{ col: 'desk', eq: 'Fx' }, { col: 'mtm', gt: 0 }] }, aggregates: [{ as: 'n', op: 'count' }] }],
    ['pivot', { v: 1, pivot: { rows: ['desk'], columns: ['ccy'], values: [{ as: 's', op: 'sum', col: 'mtm' }] } }]
  ];

  async function plans(an, t) {
    const body = document.querySelector('#plans tbody');
    for (const [name, plan] of PLANS) {
      const t0 = now(), row = { name: name, ms: 0, ok: false, rows: 0, code: null, words: null };
      try { const r = await an.query(t, plan); row.ok = true; row.rows = r.table.length; row.kernelMs = r.meta.ms; } catch (e) { row.code = e.code || null; row.words = String(e.message); }
      row.ms = Math.round(now() - t0);
      h.plans.push(row);
      const tr = body.appendChild(document.createElement('tr'));
      [name, String(row.ms), row.ok ? row.rows + ' rows' : row.code + ': ' + row.words].forEach((x) => { tr.appendChild(document.createElement('td')).textContent = x; });
    }
  }

  /** The grid source against memorySource on 2 000 rows: the same rows and counts (a refusal is listed with its code). */
  async function mapping(an) {
    const c = columns(2000), rows = Array.from({ length: 2000 }, (_, i) => ({ desk: c.desk[i], ccy: c.ccy[i], book: c.book[i], qty: c.qty[i], mtm: c.mtm[i] }));
    const t = await an.table({ columns: { desk: c.desk, ccy: c.ccy, book: c.book, qty: c.qty, mtm: c.mtm }, name: 'mapping' });
    const src = AN.analyticsSource(an, t), mem = D.memorySource(rows, { columns: ['desk', 'ccy', 'book'].map((k) => ({ id: k, field: k })) });
    const reqs = [['a window', { startRow: 100, endRow: 200 }], ['a set filter', { startRow: 0, endRow: 50, filterModel: { desk: { type: 'set', values: ['Fx'] } } }],
      ['a sort', { startRow: 0, endRow: 50, sortModel: [{ colId: 'mtm', sort: 'desc' }] }], ['top groups', { startRow: 0, endRow: 50, rowGroupCols: ['desk'], valueCols: [{ colId: 'mtm', agg: 'sum' }] }],
      ['quick filter', { startRow: 0, endRow: 50, quickFilter: 'rates' }]];
    for (const [name, req] of reqs) {
      try {
        const a = await src.getRows(req), b = await mem.getRows(req), keys = Object.keys(b.rows[0] || {});
        const pick = (r) => keys.map((k) => (typeof r[k] === 'number' ? Math.round(r[k] * 100) / 100 : r[k]));
        h.mapping.push({ name: name, same: a.rowCount === b.rowCount && JSON.stringify(a.rows.map(pick)) === JSON.stringify(b.rows.map(pick)), code: null });
      } catch (e) { h.mapping.push({ name: name, same: null, code: e.code || String(e.message) }); }
    }
    await an.drop(t);
  }

  // ---- the kernel's bits on the page (?bits=1), through the engine part
  const unhex = (x) => { const v = new DataView(new ArrayBuffer(8)); v.setBigUint64(0, BigInt('0x' + x)); return v.getFloat64(0); };
  const hex = (x) => { const v = new DataView(new ArrayBuffer(8)); v.setFloat64(0, x); return v.getBigUint64(0).toString(16).padStart(16, '0'); };
  const hexBytes = (s) => Uint8Array.from({ length: s.length / 2 }, (_, i) => parseInt(s.substr(2 * i, 2), 16));
  function gen(seed, n) {
    const out = new Float64Array(n), M = (1n << 64n) - 1n;
    let s = BigInt.asUintN(64, BigInt(seed));
    for (let i = 0; i < n; i++) {
      s = (s + 0x9E3779B97F4A7C15n) & M;
      let z = s;
      z = ((z ^ (z >> 30n)) * 0xBF58476D1CE4E5B9n) & M; z = ((z ^ (z >> 27n)) * 0x94D049BB133111EBn) & M; z ^= z >> 31n;
      out[i] = (Number(z >> 11n) / 2 ** 53 - 0.4) * 2 ** (Number(z & 63n) - 32);
    }
    return out;
  }
  async function bits() {
    const ENG = E.analytics_engine;
    const file = await ENG.compileKernel(await (await fetch('kernel/drishti_kernel.wasm')).arrayBuffer());
    const doc = await (await fetch('../../tests/elements/analytics/kernel.bits.json')).json(), K = await ENG.Kernel.create(file), out = { cases: 0, mismatches: [], t0: now() };
    const dbl = (v) => (Array.isArray(v) ? Float64Array.from(v, unhex) : gen(v.seed, v.n));
    for (const c of doc.cases) {
      const f = file.abi.functions.find((x) => x.name === c.fn), args = {};
      f.in.forEach((spec, i) => {
        const a = c.args[i], v = (x) => (x ? hexBytes(x) : undefined);
        args[spec.name] = spec.type === 'f64[]' ? { values: dbl(a.values), validity: v(a.validity) } : spec.type === 'u32[]' ? { values: Uint32Array.from(a.values), validity: v(a.validity) } : spec.type === 'i64[]' ? { values: BigInt64Array.from(a.values, (y) => BigInt(y)), validity: v(a.validity) }
          : spec.type === 'bool[]' ? { values: hexBytes(a.values), validity: v(a.validity) } : spec.type === 'f64[][]' ? { values: dbl(a.values), rows: a.rows, width: a.width }
            : spec.type === 'number' ? unhex(a) : spec.type === 'integer' ? BigInt(a) : a;
      });
      let got;
      try {
        const r = K.call(c.fn, args);
        got = JSON.stringify(f.out.map((o) => { const x = r[o.name], t = o.type; return t === 'f64[]' ? Array.from(x, hex) : t === 'i64[]' ? Array.from(x, String) : t === 'u32[]' ? Array.from(x) : t === 'bool[]' ? Array.from(x, (b) => b.toString(16).padStart(2, '0')).join('') : t === 'f64[][]' ? { values: Array.from(x.values, hex), rows: x.rows, width: x.width } : t === 'number' ? hex(x) : t === 'integer' ? String(x) : x; }));
      } catch (e) { got = 'refused ' + (e.code === 'AN-413' ? 2 : 4); }
      const want = c.status === 0 ? JSON.stringify(c.items) : 'refused ' + c.status;
      if (got !== want) { out.mismatches.push(c.fn); }
      out.cases++;
    }
    out.ms = Math.round(now() - out.t0);
    delete out.t0;
    out.wasm = file.sha256;
    return out;
  }

  async function main() {
    if (q.get('bits') === '1') { h.bits = await bits(); }
    const an = new AN.AnalyticsRunner({ enabled: true });
    h.state = an.state;
    if (an.state !== 'ready') { h.unavailable = { state: an.state, code: null }; status('Unavailable here: ' + an.state); return; }
    let t;
    const t0 = now();
    try { t = await an.table({ columns: columns(N), name: 'seeded', load: () => ({ columns: columns(N) }) }); } catch (e) {
      h.unavailable = { state: an.state, code: e.code || null, words: String(e.message) };                  // a worker or WebAssembly the page's policy refuses
      status('Unavailable here: ' + e.message);
      return;
    }
    h.put = { rows: t.rows, ms: Math.round(now() - t0), bytes: t.bytes };
    h.wasm = t.wasm;
    status('Running the plans over ' + t.rows.toLocaleString('en') + ' rows…');
    await plans(an, t);
    const tp = now();
    try {
      const a = await E.analytics_pivot.analyticsPivot(an, t)({ view: { rows: ['desk', 'ccy'], columns: ['book'], values: [{ measure: 'sum(mtm)' }, { measure: 'count()' }], expandTo: { rows: 2, columns: 1 } } });
      h.pivot = { ms: Math.round(now() - tp), rows: a.rows.length, columns: a.columns.length, cells: Object.keys(a.cells).length, code: null };
    } catch (e) { h.pivot = { ms: Math.round(now() - tp), code: e.code || null, words: String(e.message) }; }
    const capped = new AN.AnalyticsRunner({ enabled: true, caps: { rows: 1000 } });
    try { await capped.table({ columns: { x: new Float64Array(2000) } }); h.caps = { code: null }; } catch (e) { h.caps = { code: e.code, words: String(e.message) }; }
    capped.dispose();
    const small = await an.table({ columns: { x: Float64Array.of(1, 2, 3) }, load: () => ({ columns: { x: Float64Array.of(1, 2, 3) } }) });
    const lost = await an.table({ columns: { x: Float64Array.of(4) } });
    an.restart();
    const back = await an.query(small, { v: 1, aggregates: [{ as: 's', op: 'sum', col: 'x' }] });
    let gone = null;
    try { await an.query(lost, { v: 1 }); } catch (e) { gone = e.code; }
    h.restart = { back: back.table.value('s', 0), gone: gone };
    await mapping(an);
    h.ledger = (await an.stats()).bytes;
    document.getElementById('ledger').textContent = 'Ledger: ' + Math.round(h.ledger / 1048576) + ' MB in the worker';
    status('Done: ' + h.plans.filter((p) => p.ok).length + ' of ' + h.plans.length + ' plans answered' + (h.plans.every((p) => p.ok) ? '' : '; the others are refused in words'));
  }

  main().catch((e) => { h.error = String((e && e.message) || e); }).then(() => { h.ready = true; });
}());
