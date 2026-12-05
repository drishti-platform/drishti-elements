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

// The benchmark's data: a seeded generator (fixed seed, so every run and every grid sees the same rows).
//   node tools/bench/gen_rows.mjs <outDir> [100000 1000000]
// writes <outDir>/rows-<n>.arrow (an Arrow IPC file, 20 columns) and, for 100,000 rows only, <outDir>/rows-100000.json (the same rows as records).
// Columns: 4 low-cardinality text (desk, book, ccy, status), 2 high-cardinality ids (trade_id unique, cpty_id about n/20), 3 dates,
// 10 numbers (two with nulls: spread, price), 1 boolean. The generated files are never committed.
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const A = createRequire(import.meta.url)(join(here, '../../vendor/apache-arrow/21.1.0/Arrow.es2015.min.js'));

/** mulberry32: a small seeded generator. */
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const DESKS = ['Rates', 'Credit', 'FX', 'Equities', 'Commodities', 'Macro', 'Munis', 'Structured'];
const CCY = ['USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD', 'CHF', 'SEK', 'NOK', 'MXN'];
const STATUS = ['live', 'pending', 'amended', 'matured', 'cancelled'];
const BOOKS = Array.from({ length: 40 }, (_, i) => DESKS[i % DESKS.length] + '-B' + String(i).padStart(2, '0'));
const NUM = ['notional', 'mtm', 'delta', 'gamma', 'vega', 'theta', 'rate', 'spread', 'qty', 'price'];
const DAY0 = 19358;   // 2023-01-01 as days since 1970

/** The columns of n rows as plain arrays (the one source of both files). */
export function generate(n, seed) {
  const r = rng(seed || 20261205);
  const c = { desk: new Array(n), book: new Array(n), ccy: new Array(n), status: new Array(n), trade_id: new Array(n), cpty_id: new Array(n),
    trade_date: new Int32Array(n), maturity: new Int32Array(n), settle: new Int32Array(n), live: new Array(n) };
  NUM.forEach((k) => { c[k] = new Float64Array(n); });
  const cptys = Math.max(10, Math.floor(n / 20)), nulls = { spread: new Uint8Array(n), price: new Uint8Array(n) };
  for (let i = 0; i < n; i++) {
    const b = Math.floor(r() * BOOKS.length);
    c.desk[i] = DESKS[b % DESKS.length]; c.book[i] = BOOKS[b]; c.ccy[i] = CCY[Math.floor(r() * CCY.length)]; c.status[i] = STATUS[Math.floor(r() * r() * STATUS.length)];
    c.trade_id[i] = 'T' + String(i + 1).padStart(8, '0'); c.cpty_id[i] = 'C' + String(Math.floor(r() * cptys)).padStart(6, '0');
    c.trade_date[i] = DAY0 + Math.floor(r() * 900); c.settle[i] = c.trade_date[i] + 2; c.maturity[i] = c.trade_date[i] + 30 + Math.floor(r() * 3600);
    c.live[i] = r() < 0.8;
    c.notional[i] = Math.round(r() * 5e7) / 100; c.mtm[i] = Math.round((r() - 0.45) * 1e8) / 100; c.delta[i] = Math.round((r() - 0.5) * 2e6) / 100;
    c.gamma[i] = Math.round(r() * 1e5) / 100; c.vega[i] = Math.round((r() - 0.3) * 5e5) / 100; c.theta[i] = Math.round((r() - 0.6) * 1e5) / 100;
    c.rate[i] = Math.round(r() * 6e3) / 1e3; c.spread[i] = Math.round(r() * 5e4) / 100; c.qty[i] = 1 + Math.floor(r() * 1000); c.price[i] = Math.round(r() * 2e4) / 100;
    if (r() < 0.05) { nulls.spread[i] = 1; }
    if (r() < 0.03) { nulls.price[i] = 1; }
  }
  return { c, nulls };
}

const isoDay = (d) => new Date(d * 86400000).toISOString().slice(0, 10);

/** The Arrow table of the generated columns. */
export function toTable(n, seed) {
  const { c, nulls } = generate(n, seed), cols = {};
  const dict = (arr) => A.vectorFromArray(arr, new A.Dictionary(new A.Utf8(), new A.Int16()));
  ['desk', 'book', 'ccy', 'status'].forEach((k) => { cols[k] = dict(c[k]); });
  cols.trade_id = A.vectorFromArray(c.trade_id, new A.Utf8()); cols.cpty_id = A.vectorFromArray(c.cpty_id, new A.Utf8());
  ['trade_date', 'maturity', 'settle'].forEach((k) => { cols[k] = A.vectorFromArray(Array.from(c[k], (d) => d * 86400000), new A.DateMillisecond()); });
  NUM.forEach((k) => { cols[k] = nulls[k] ? A.vectorFromArray(Array.from(c[k], (v, i) => (nulls[k][i] ? null : v)), new A.Float64()) : A.vectorFromArray(c[k], new A.Float64()); });
  cols.live = A.vectorFromArray(c.live, new A.Bool());
  return { table: new A.Table(cols), plain: c, nulls };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2];
  if (!out) { console.error('usage: node gen_rows.mjs <outDir> [rows...]'); process.exit(2); }
  mkdirSync(out, { recursive: true });
  const sizes = process.argv.slice(3).map(Number).filter(Boolean);
  (sizes.length ? sizes : [100000, 1000000]).forEach((n) => {
    const { table, plain, nulls } = toTable(n);
    writeFileSync(join(out, 'rows-' + n + '.arrow'), A.tableToIPC(table, 'file'));
    if (n === 100000) {
      const recs = Array.from({ length: n }, (_, i) => { const o = {}; Object.keys(plain).forEach((k) => { const v = plain[k][i]; o[k] = /date|maturity|settle/.test(k) ? isoDay(v) : nulls[k] && nulls[k][i] ? null : v; }); return o; });
      writeFileSync(join(out, 'rows-100000.json'), JSON.stringify(recs));
    }
    console.log('wrote rows-' + n);
  });
}
