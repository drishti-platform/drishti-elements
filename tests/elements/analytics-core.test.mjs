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
/* drishti-analytics (preview), part 1: the plan checker (every key, every refusal), the kernel file (its SHA-256 equal in the code, the .sha256 file and
   drishti_kernel.md; ABI 1 refusals; kernel.bits.json replayed bit for bit through the library's own Kernel class; 10 000 resident calls leave the memory
   where it was), the message guard, the origin guard and the source rules (every loop of the library tagged by what it walks, none over a table
   column; the executor imports nothing from drishti-data-core's query code; the grid source never calls runQuery nor starts the pivot worker). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { ROOT, workerScope, kernelBytes, fixture } from './analytics/support.mjs';
import * as P from '../../elements/drishti-analytics/src/drishti_index.js';
import { Kernel, compileKernel, KERNEL_SHA256, EXPECTED } from '../../elements/drishti-analytics/src/drishti_analytics-engine.js';

workerScope();
await import('../../elements/drishti-analytics/drishti_analytics-worker.js');      // the worker's one store: its class makes a fresh store per test
const TableStore = self.drishtiTableStore.constructor;
const ops = await import('../../elements/drishti-analytics/src/drishti_analytics-engine.js');
const file = await compileKernel(kernelBytes());
const code = (fn, c) => { try { fn(); } catch (e) { assert.equal(e.code, c, e.message); return e; } assert.fail('not refused: expected ' + c); };

// ---- the plan ---------------------------------------------------------------------------------------------------------------------------

test('plan: the forms, the defaults and the fixed order', () => {
  assert.equal(P.checkPlan({ v: 1 }).form, 'rows');
  assert.equal(P.checkPlan({ v: 1, aggregates: [{ op: 'count' }] }).form, 'scalars');
  assert.equal(P.checkPlan({ v: 1, groupBy: ['a'], aggregates: [{ op: 'sum', col: 'x' }] }).form, 'groups');
  assert.equal(P.checkPlan({ v: 1, pivot: { rows: ['a'], columns: ['b'], values: [{ op: 'sum', col: 'x' }] } }).form, 'pivot');
  const p = P.checkPlan({ v: 1, aggregates: [{ op: 'sum', col: 'x' }, { op: 'count' }, { op: 'tail', matrix: 'm', level: 0.99 }], sort: [{ col: 'sum_x' }], limit: { rows: 3 } });
  assert.deepEqual(p.aggregates.map((a) => a.as), ['sum_x', 'count', 'tail_m']);
  assert.deepEqual(p.sort, [{ col: 'sum_x', dir: 'asc', nulls: 'last', collate: undefined }]);
  assert.deepEqual(p.limit, { offset: 0, rows: 3 });
  const w = P.checkPlan({ v: 1, window: [{ as: 'r', op: 'rolling', fn: 'mean', col: 'x', size: 3, partitionBy: ['a'], orderBy: [{ col: 'd' }] }] }).window[0];
  assert.deepEqual([w.lag, w.ties, w.partitionBy, w.orderBy[0].dir], [1, 'min', ['a'], 'asc']);
  const full = { v: 1, whatIf: { matrix: 'pnl', scale: [{ where: { col: 'desk', eq: 'FX' }, by: 0.5 }], drop: { col: 'book', in: ['B7'] } },
    filter: { and: [{ col: 'ccy', in: ['USD', 'CAD'] }, { col: 'mtm', lt: 0 }, { not: { col: 'tenor', between: [0, 1] } }, { col: 'rating', present: true }, { col: 'name', contains: 'bank' }] },
    groupBy: ['desk', 'ccy'], aggregates: [{ as: 'total', op: 'sum', col: 'mtm' }, { as: 'n', op: 'count' }, { as: 'w', op: 'wsum', col: 'mtm', weight: 'w' },
      { as: 'q', op: 'quantile', col: 'mtm', p: 0.99, rule: 'R7' }, { as: 'es', op: 'tail', matrix: 'pnl', level: 0.99 }], sort: [{ col: 'total', dir: 'desc', nulls: 'last' }, { col: 'desk' }], limit: { offset: 0, rows: 100 } };
  assert.equal(P.checkPlan(full).form, 'groups');                                       // the design's example (without its window and pivot, which are other forms)
});

test('plan: every refusal names its key, and the whole plan is refused', () => {
  const cases = [
    [{ v: 2 }, 'AN-400', /"v" must be 1/], [{}, 'AN-400', /"v"/], [null, 'AN-400', /object/], [{ v: 1, join: {} }, 'AN-400', /no key "join"/],
    [{ v: 1, filter: { col: 'a', eq: 1, ne: 2 } }, 'AN-400', /exactly one comparison/], [{ v: 1, filter: { col: 'a', like: 'x' } }, 'AN-400', /no key "like"/],
    [{ v: 1, filter: { col: 'a', between: [1] } }, 'AN-400', /two numbers/], [{ v: 1, filter: { col: 'a', lt: 'x' } }, 'AN-400', /takes a number/],
    [{ v: 1, filter: { col: 'a', present: 1 } }, 'AN-400', /true or false/], [{ v: 1, filter: { col: 'a', contains: 3 } }, 'AN-400', /takes words/],
    [{ v: 1, filter: { and: [] } }, 'AN-400', /list of conditions/], [{ v: 1, filter: { col: 'a', in: [{}] } }, 'AN-400', /in holds/],
    [{ v: 1, groupBy: ['a'] }, 'AN-400', /groupBy needs aggregates/], [{ v: 1, groupBy: ['a', 'b', 'c', 'd', 'e'], aggregates: [{ op: 'count' }] }, 'AN-400', /groupBy takes 1 to 4/],
    [{ v: 1, aggregates: [{ op: 'median', col: 'x' }] }, 'AN-400', /no operation "median"/], [{ v: 1, aggregates: [{ op: 'sum' }] }, 'AN-400', /names no column/],
    [{ v: 1, aggregates: [{ op: 'wsum', col: 'x' }] }, 'AN-400', /weight/], [{ v: 1, aggregates: [{ op: 'quantile', col: 'x', p: 2 }] }, 'AN-400', /\.p/],
    [{ v: 1, aggregates: [{ op: 'quantile', col: 'x', p: 0.5, rule: 'R10' }] }, 'AN-400', /R1 to R9/], [{ v: 1, aggregates: [{ op: 'tail', matrix: 'm' }] }, 'AN-400', /level/],
    [{ v: 1, aggregates: [{ op: 'tail', level: 0.9 }] }, 'AN-400', /matrix/], [{ v: 1, aggregates: [{ op: 'count', as: 'n' }, { op: 'sum', col: 'x', as: 'n' }] }, 'AN-400', /same name/],
    [{ v: 1, aggregates: [{ op: 'count' }], select: ['a'] }, 'AN-400', /select is for rows/], [{ v: 1, groupBy: ['a'], aggregates: [{ op: 'count' }], window: [{ as: 'c', op: 'cumsum', col: 'x' }] }, 'AN-400', /rows only/],
    [{ v: 1, window: [{ as: 'c', op: 'ema', col: 'x' }] }, 'AN-400', /no operation "ema"/], [{ v: 1, window: [{ as: 'c', op: 'rolling', col: 'x', fn: 'sum' }] }, 'AN-400', /size/],
    [{ v: 1, window: [{ as: 'c', op: 'rank', col: 'x', ties: 'first' }] }, 'AN-400', /ties/],
    [{ v: 1, pivot: { rows: ['a'], columns: ['b'], values: [{ op: 'quantile', col: 'x', p: 0.5 }] } }, 'AN-400', /pivot value/],
    [{ v: 1, pivot: { rows: ['a'], columns: ['b', 'c'], values: [{ op: 'count' }] } }, 'AN-400', /pivot.columns/], [{ v: 1, pivot: { rows: ['a'], columns: ['b'], values: [{ op: 'count' }] }, groupBy: ['a'], aggregates: [{ op: 'count' }] }, 'AN-400', /own output form/],
    [{ v: 1, sort: [{ col: 'a', dir: 'up' }] }, 'AN-400', /asc or desc/], [{ v: 1, sort: [{ col: 'a', nulls: 'middle' }] }, 'AN-400', /first or last/],
    [{ v: 1, limit: { rows: -1 } }, 'AN-400', /whole numbers/], [{ v: 1, limit: { top: 3 } }, 'AN-400', /no key "top"/],
    [{ v: 1, whatIf: { matrix: 'm', drop: { col: 'b', in: ['x'] } } }, 'AN-400', /applies to vsum/], [{ v: 1, whatIf: { matrix: 'm', add: [] }, aggregates: [{ op: 'vsum', matrix: 'm' }] }, 'AN-422', /not in this preview/],
    [{ v: 1, whatIf: { matrix: 'm', scale: [{ where: { col: 'd', eq: 'FX' } }] }, aggregates: [{ op: 'vsum', matrix: 'm' }] }, 'AN-400', /by must be a number/],
    [{ v: 1, sort: [1, 2, 3, 4, 5].map((i) => ({ col: 'c' + i })) }, 'AN-413', /at most 4 keys/], [{ v: 1, aggregates: [{ op: 'hist', col: 'x', bins: 5000 }] }, 'AN-413', /4096 bins/]
  ];
  for (const [plan, c, words] of cases) { const e = code(() => P.checkPlan(plan), c); assert.match(e.message, words, JSON.stringify(plan)); }
  let deep = { col: 'a', eq: 1 };
  for (let i = 0; i < 8; i++) { deep = { not: deep }; }
  code(() => P.checkPlan({ v: 1, filter: deep }), 'AN-413');
});

test('plan: the JSON Schema has the checker\'s keys and operations; the canonical text sorts keys', () => {
  assert.deepEqual(Object.keys(P.PLAN_SCHEMA.properties).sort(), ['aggregates', 'filter', 'groupBy', 'limit', 'pivot', 'select', 'sort', 'v', 'whatIf', 'window']);
  assert.deepEqual(P.PLAN_SCHEMA.$defs.leaf.properties && Object.keys(P.PLAN_SCHEMA.$defs.leaf.properties).filter((k) => k !== 'col').sort(), P.FILTER_OPS.slice().sort());
  assert.deepEqual(P.PLAN_SCHEMA.properties.aggregates.items.properties.op.enum, P.AGGREGATE_OPS.slice());
  assert.equal(P.canonicalPlan({ v: 1, b: [1, { y: 2, x: 1 }], a: 'z' }), '{"a":"z","b":[1,{"x":1,"y":2}],"v":1}');
  const given = { v: 1, sort: [{ col: 'a' }] };
  P.checkPlan(given);
  assert.deepEqual(given, { v: 1, sort: [{ col: 'a' }] });                               // the plan given is not changed
});

// ---- the kernel file ------------------------------------------------------------------------------------------------------------------

test('kernel: the vendored file\'s SHA-256 equals the code, its .sha256 file and drishti_kernel.md; ABI 1 is checked', async () => {
  assert.equal(file.sha256, KERNEL_SHA256);
  const dir = new URL('elements/drishti-analytics/kernel/', ROOT);
  assert.equal(readFileSync(new URL('drishti_kernel.wasm.sha256', dir), 'utf8').split(/\s+/)[0], KERNEL_SHA256);
  const md = readFileSync(new URL('drishti_kernel.md', dir), 'utf8');
  assert.match(md, new RegExp(KERNEL_SHA256));
  assert.match(md, /drishti-math/);
  assert.equal(JSON.parse(readFileSync(new URL('drishti_kernel.abi.json', dir), 'utf8')).functions.length, file.abi.functions.length);
  await assert.rejects(compileKernel(kernelBytes(), '0'.repeat(64)), (e) => e.code === 'AN-500' && /not the vendored one/.test(e.message));
  for (const [name, f] of Object.entries(EXPECTED)) {                                    // every function the library calls is exported, with the argument names it gives
    const has = file.abi.functions.find((x) => x.name === name);
    assert.ok(has, name);
    assert.deepEqual(has.in.map((i) => i.name), f.in, name + ' in'); assert.deepEqual(has.out.map((i) => i.name), f.out, name + ' out');
  }
});

const hex = (x) => { const b = new DataView(new ArrayBuffer(8)); b.setFloat64(0, x); return b.getBigUint64(0).toString(16).padStart(16, '0'); };
const unhex = (h) => { const b = new DataView(new ArrayBuffer(8)); b.setBigUint64(0, BigInt('0x' + h)); return b.getFloat64(0); };
const hexBytes = (s) => Uint8Array.from({ length: s.length / 2 }, (_, i) => parseInt(s.substr(2 * i, 2), 16));
function gen(seed, n) {                                                                  // the Java vector writer's input generator (SplitMix64)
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
const doubles = (v) => (Array.isArray(v) ? Float64Array.from(v, unhex) : gen(v.seed, v.n));

test('kernel: kernel.bits.json (written by Node from the committed file) is answered bit for bit by the library\'s Kernel', async () => {
  const doc = fixture('kernel.bits.json', true), K = await Kernel.create(file);
  assert.equal(doc.wasm, file.sha256);
  let n = 0;
  for (const c of doc.cases) {
    const f = file.abi.functions.find((x) => x.name === c.fn), args = {};
    f.in.forEach((spec, i) => {
      const a = c.args[i];
      const v = (x) => (x ? hexBytes(x) : undefined);
      args[spec.name] = spec.type === 'f64[]' ? { values: doubles(a.values), validity: v(a.validity) } : spec.type === 'u32[]' ? { values: Uint32Array.from(a.values), validity: v(a.validity) } : spec.type === 'i64[]' ? { values: BigInt64Array.from(a.values, (y) => BigInt(y)), validity: v(a.validity) }
        : spec.type === 'bool[]' ? { values: hexBytes(a.values), validity: v(a.validity) } : spec.type === 'f64[][]' ? { values: doubles(a.values), rows: a.rows, width: a.width }
          : spec.type === 'number' ? unhex(a) : spec.type === 'integer' ? BigInt(a) : a;
    });
    let got;
    try { const r = K.call(c.fn, args); got = { status: 0, items: f.out.map((o) => r[o.name]) }; } catch (e) { got = { status: e.code === 'AN-413' ? 2 : 4, detail: e.detail }; }
    if (c.status !== 0) { assert.equal(got.status, c.status, c.fn + ' ' + c.message); assert.equal(got.detail, c.message); n++; continue; }
    assert.equal(got.status, 0, c.fn);
    const enc = got.items.map((v, i) => {
      const t = f.out[i].type;
      return t === 'f64[]' ? Array.from(v, hex) : t === 'i64[]' ? Array.from(v, String) : t === 'u32[]' ? Array.from(v) : t === 'bool[]' ? Array.from(v, (b) => b.toString(16).padStart(2, '0')).join('')
        : t === 'f64[][]' ? { values: Array.from(v.values, hex), rows: v.rows, width: v.width } : t === 'number' ? hex(v) : t === 'integer' ? String(v) : v;
    });
    assert.deepEqual(enc, c.items, c.fn + ' ' + JSON.stringify(c.args).slice(0, 80));
    n++;
  }
  assert.equal(n, doc.cases.length);
  assert.ok(n > 400);
});

test('kernel: 10 000 calls on one resident table leave the instance\'s memory where it was after the first 100', async () => {
  const store = new TableStore();
  const x = Float64Array.from({ length: 20000 }, (_, i) => (i % 97) - 48), d = Array.from({ length: 20000 }, (_, i) => ['a', 'b', 'c'][i % 3]);
  await ops.putTable(store, { key: 'mem', columns: { x: x, d: d } });
  const v = store.get('mem').value, plans = [{ v: 1, filter: { col: 'x', gt: 0 }, aggregates: [{ op: 'sum', col: 'x' }, { op: 'count' }] }, { v: 1, groupBy: ['d'], aggregates: [{ op: 'sum', col: 'x' }] }];
  const { execute } = await import('../../elements/drishti-analytics/src/drishti_analytics-engine.js');
  const { checkPlan } = P;
  const cp = plans.map(checkPlan);
  let after100 = 0;
  for (let i = 0; i < 10000; i++) { execute(v.t, cp[i % 2], v.K); if (i === 99) { after100 = v.K.memoryBytes; } }
  assert.equal(v.K.memoryBytes, after100);
  assert.equal(v.K.resident, v.t.cols.get('x').values.bytes + v.t.cols.get('d').values.bytes + v.t.cache.zeros.bytes + v.t.cache.ones.bytes);    // every request and answer block freed
});

test('kernel: a function the file does not export is refused in words, and a missing argument too', async () => {
  const K = await Kernel.create(file);
  assert.match(code(() => K.call('argsort_by_magic', {}), 'AN-422').message, /this kernel file has no argsort_by_magic/);
  assert.match(code(() => K.call('quantiles', { x: new Float64Array(1) }), 'AN-422').message, /takes p/);
  assert.match(code(() => K.call('quantiles', { x: new Float64Array(3), p: Float64Array.of(0.5), rule: 11 }), 'AN-422').message, /quantile rule/);
});

// ---- the guards ---------------------------------------------------------------------------------------------------------------------------

test('message guard: a closed list of operations, each with its own fields; no address in a message', () => {
  const ok = [{ id: 1, op: 'decode', buffer: new ArrayBuffer(1) }, { op: 'column', key: 'k', name: 'x', parts: {}, first: true }, { id: 2, op: 'query', key: 'k', spec: {} },
    { op: 'cancel', target: 2 }, { op: 'drop', key: 'k' }, { id: 3, op: 'bin', values: new Float64Array(1), options: {} }, { id: 4, op: 'an.put', key: 't1', name: 'x', bytes: new ArrayBuffer(8) },
    { id: 5, op: 'an.put', key: 't1', columns: { x: new Float64Array(1) }, caps: {} }, { id: 6, op: 'an.query', key: 't1', plan: { v: 1 } }, { id: 7, op: 'an.drop', key: 't1' }, { id: 8, op: 'an.stats' }];
  ok.forEach((m) => assert.equal(ops.checkMessage(m), null, JSON.stringify(m)));
  const bad = [[{ id: 1, op: 'decode', buffer: new ArrayBuffer(1), arrow: '/static/vendor/a.js' }, /address/], [{ id: 1, op: 'an.query', key: 't', plan: {}, arrow: 'x' }, /address/],
    [{ id: 1, op: 'eval', code: '1' }, /no operation eval/], [{ id: 1, op: 'an.call', key: 't', name: 'f' }, /no operation an\.call/], [{ id: 1, op: 'an.grant', ask: {} }, /no operation an\.grant/],
    [{ id: 1, op: 'an.query', key: 't', plan: {}, url: 'x' }, /takes no field url/], [{ id: 1, op: 'an.put', key: 't', bytes: 'AAAA' }, /ArrayBuffer/],
    [{ id: 1, op: 'an.query', key: 't', plan: 'select *' }, /plan object/], [{ id: 1, op: 'an.query', plan: {} }, /names its table/], [[1], /object/], [null, /object/], [{ op: 'toString' }, /no operation/]];
  bad.forEach(([m, words]) => assert.match(String(ops.checkMessage(m)), words, JSON.stringify(m)));
});

test('origin guard: a granted table (a fixture: no code path makes one) gives no rows; two origins are refused; preview is sticky', async () => {
  const store = new TableStore();
  await ops.putTable(store, { key: 'p', columns: { d: ['a', 'b'], x: Float64Array.of(1, 2) } });
  const e = store.get('p');
  store.put('g', { kind: 'kernel', origin: 'granted', value: e.value, rows: 2 });         // the fixture: a granted table over the same instance
  assert.equal(store.get('g').preview, true);
  await assert.rejects(ops.queryTable(store, { key: 'g', plan: { v: 1 } }), (er) => er.code === 'AN-409' && /never rows/.test(er.message));
  const groups = await ops.queryTable(store, { key: 'g', plan: { v: 1, groupBy: ['d'], aggregates: [{ op: 'sum', col: 'x' }] } });
  assert.equal(groups.meta.preview, true);
  assert.equal(groups.meta.origin, 'granted');
  code(() => store.checkOrigins(['p', 'g']), 'AN-409');                                  // a two-table request (a join, S17) across origins
  store.checkOrigins(['p', 'p']);
  const back = await ops.putTable(store, { key: 'again', bytes: groups.bytes });          // a preview answer put back as a page-held table stays preview
  assert.equal(back.preview, true);
  const r = await ops.queryTable(store, { key: 'again', plan: { v: 1 } });
  assert.equal(r.meta.preview, true);
  await assert.rejects(ops.queryTable(store, { key: 'nope', plan: { v: 1 } }), (er) => er.code === 'AN-410');
  for (let i = 0; i < 13; i++) { store.put('f' + i, { kind: 'columns', value: {} }); }
  assert.throws(() => store.put('one-too-many', { kind: 'columns', value: {} }), (er) => er.code === 'AN-413' && /at most 16 tables/.test(er.message));
});

// ---- the source rules ---------------------------------------------------------------------------------------------------------------------

const SRC = new URL('elements/drishti-analytics/src/', ROOT);
const sources = () => readdirSync(SRC).filter((f) => f.endsWith('.js')).map((f) => [f, readFileSync(new URL(f, SRC), 'utf8')]);

test('lint: every loop of the library is tagged by what it walks (words, plan, groups, shape, bits, blocks, load); none walks a table column', () => {
  const LOOP = /\bfor\s*\(|\bwhile\s*\(|\.(?:forEach|map|reduce|filter|some|every|find|findIndex|sort)\(|\b(?:Float64Array|Uint32Array|Uint8Array|Int32Array|Array)\.from\([^)]*,/;
  const TAG = /\/\*\s*(words|plan|groups|shape|bits|blocks|load)\b/;
  const bad = [];
  for (const [f, text] of sources()) {
    text.split('\n').forEach((line, i) => {
      const code = line.replace(/\/\*.*?\*\//g, (m) => (TAG.test(m) ? m : '')).replace(/\/\/.*$/, '');
      if (/^\s*\*/.test(line) || !LOOP.test(code.replace(TAG, ''))) { return; }
      if (!TAG.test(line) && !/^\s*(?:\*|\/\/)/.test(line)) { bad.push(f + ':' + (i + 1) + ': ' + line.trim().slice(0, 140)); }
    });
  }
  assert.deepEqual(bad, []);
  const exec = readFileSync(new URL('drishti_analytics-exec.js', SRC), 'utf8');
  assert.doesNotMatch(exec, /\b(?:for|while)\s*\([^)]*\b(?:c|col|t)\.values\b/);         // no loop over a column's values
});

test('one way: the executor imports nothing from drishti_query.js; the grid source never calls runQuery nor starts the pivot worker', () => {
  for (const [f, text] of sources()) {
    assert.doesNotMatch(text, /from\s+'[^']*drishti_query\.js'/, f);
    const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(code, /\brunQuery\b|pivot-worker|PIVOT_WORKER|\bnew\s+Worker\b|\beval\(|new Function\b|import\(/, f);
  }
  const worker = readFileSync(new URL('elements/drishti-analytics/drishti_analytics-worker.js', ROOT), 'utf8');
  assert.match(worker, /import '\.\.\/drishti-data-core\/drishti_data-worker\.js'/);
  const dw = readFileSync(new URL('elements/drishti-data-core/drishti_data-worker.js', ROOT), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(dw, /import\(\s*m\./);                                              // the data worker no longer imports an address from a message
  assert.doesNotMatch(readFileSync(new URL('elements/drishti-data-core/drishti_data_core.js', ROOT), 'utf8'), /arrow:\s*new URL/);
});

test('docs: the plan\'s JSON Schema in docs/api is the one the code holds (node tools/docs/analytics_plan_schema.mjs writes it)', async () => {
  const { schemaText, SCHEMA_FILE } = await import('../../tools/docs/analytics_plan_schema.mjs');
  assert.equal(readFileSync(SCHEMA_FILE, 'utf8'), schemaText());
});
