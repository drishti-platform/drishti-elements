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
/* drishti-python: the browser Python functions against their vectors, in the real worker (elements/drishti-python/drishti_python-worker.js)
   on the real runtime (Pyodide runs under Node). A function that mirrors a drishti-math function passes the SAME shared vector file as its
   JavaScript twin (tests/elements/math-vectors/, to the file's tolerance); one without a twin passes the vectors the server's CPython wrote
   from the same file (tools/elements/python_vectors.py). Also: the worker refuses a message carrying code, and a file whose SHA-256 differs
   from the table. The runtime is installed by `python3 tools/elements/python_runtime.py` (or DRISHTI_PYODIDE_DIR names one): a missing
   runtime FAILS this file, it never skips. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const RUNTIME = process.env.DRISHTI_PYODIDE_DIR || join(ROOT, 'target', 'pyodide', '314.0.7');
const FUNCS = join(ROOT, 'tests', 'elements', 'python-functions');
const MATH = join(ROOT, 'tests', 'elements', 'math-vectors');
const SPECIAL = { NaN: NaN, Infinity: Infinity, '-Infinity': -Infinity };

/** The worker, in this process: `self` is this global, its origin the file system (paths are "on this origin"). */
async function startWorker(tag) {
  const replies = new Map();
  globalThis.self = globalThis;
  globalThis.location = new URL('file:///');
  globalThis.postMessage = (m) => { if (m.progress === undefined && !m.started) { const r = replies.get(m.id); if (r) { replies.delete(m.id); r(m); } } };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u, o) => {
    const s = String(u);
    if (!s.startsWith('file:')) { return realFetch(u, o); }
    const f = fileURLToPath(s);
    return existsSync(f) ? new Response(readFileSync(f)) : new Response('', { status: 404 });
  };
  await import(pathToFileURL(join(ROOT, 'elements', 'drishti-python', 'drishti_python-worker.js')).href + '?w=' + tag);   // a fresh module: a fresh worker
  let next = 1;
  const send = (m) => new Promise((res) => { const id = m.id !== undefined ? m.id : next++; replies.set(id, res); globalThis.onmessage({ data: Object.assign({ id }, m) }); });
  return { send };
}

function table() {
  return JSON.parse(readFileSync(join(FUNCS, 'functions.json'), 'utf8')).map((d) => Object.assign({}, d, { url: join(FUNCS, d.file), file: d.file }));
}

function decode(v, kind) {
  if (typeof v === 'string') { return v in SPECIAL ? SPECIAL[v] : v; }
  if (Array.isArray(v) && (kind === 'float64[]' || kind === undefined)) { return Float64Array.from(v.map((e) => decode(e))); }
  return v;
}

function close(got, want, tol, path) {
  if (Array.isArray(want)) {
    assert.ok(got && got.length === want.length, path + ': length ' + (got && got.length) + ' != ' + want.length);
    want.forEach((w, i) => close(got[i], w, tol, path + '[' + i + ']'));
    return;
  }
  if (want && typeof want === 'object') { Object.keys(want).forEach((k) => close(got[k], want[k], tol, path + '.' + k)); return; }
  const w = decode(want);
  if (Number.isNaN(w)) { assert.ok(Number.isNaN(got), path + ': want NaN, got ' + got); return; }
  if (!Number.isFinite(w)) { assert.equal(got, w, path); return; }
  const err = Math.abs(got - w), lim = tol.abs + tol.rel * Math.abs(w);
  assert.ok(err <= lim, path + ': got ' + got + ', want ' + w + ' (error ' + err.toExponential(2) + ' > ' + lim.toExponential(2) + ')');
}

/** The cases of the shared math vector files that call a function (by its drishti-math name). */
function mathCases(fn) {
  const out = [];
  for (const f of readdirSync(MATH).filter((n) => n.endsWith('.json') && n !== 'MANIFEST.json')) {
    const doc = JSON.parse(readFileSync(join(MATH, f), 'utf8'));
    doc.cases.filter((c) => c.fn === fn).forEach((c) => out.push({ c, tol: Object.assign({ rel: 0, abs: 0 }, doc.tolerance, c.tol || {}), file: f }));
  }
  return out;
}

test('the runtime is installed (a missing runtime fails: python3 tools/elements/python_runtime.py)', () => {
  assert.ok(existsSync(join(RUNTIME, 'pyodide.asm.wasm')) && existsSync(join(RUNTIME, 'drishti-pyodide.txt')), 'no Pyodide runtime in ' + RUNTIME);
  const stamp = readFileSync(join(RUNTIME, 'drishti-pyodide.txt'), 'utf8');
  assert.match(stamp, /packages=.*numpy/); assert.match(stamp, /packages=.*scipy/);
  assert.ok(!existsSync(join(RUNTIME, 'micropip-0.11.1-py3-none-any.whl')), 'micropip is never unpacked');
});

test('every declared function passes its vectors in the worker, the mirrored ones the shared drishti-math files', { timeout: 240000 }, async () => {
  const w = await startWorker('vectors');
  const decls = table();
  const boot = await w.send({ name: 'drishti.init', args: { runtime: RUNTIME + '/', functions: decls } });
  assert.equal(boot.ok, true, JSON.stringify(boot.error));
  assert.equal(boot.value.runtime, '314.0.7');
  let checked = 0;
  for (const d of decls) {
    const names = Object.keys(d.in);
    const cases = d.mirrors ? mathCases(d.mirrors.split(':')[1]) : JSON.parse(readFileSync(join(FUNCS, d.vectors), 'utf8')).cases.map((c) => ({
      c, tol: JSON.parse(readFileSync(join(FUNCS, d.vectors), 'utf8')).tolerance, file: d.vectors }));
    assert.ok(cases.length > 0, d.name + ': no vectors');
    if (d.mirrors) { assert.ok(cases.every(({ tol }) => tol.rel <= 1e-12 && tol.abs <= 1e-15), d.name + ': a mirrored function keeps the shared tolerance'); }
    for (const { c, tol, file } of cases) {
      const args = {};
      if (Array.isArray(c.args)) { names.forEach((k, i) => { args[k] = decode(c.args[i], d.in[k]); }); } else { names.forEach((k) => { args[k] = decode(c.args[k], d.in[k]); }); }
      const r = await w.send({ name: d.name, args });
      const label = d.name + ' / ' + file + ' / ' + (c.name || JSON.stringify(c.args).slice(0, 60));
      if (c.throws) { assert.equal(r.ok, false, label + ': should refuse its input'); assert.equal(r.error.pythonType, 'ValueError', label); } else {
        assert.equal(r.ok, true, label + ': ' + JSON.stringify(r.error));
        close(r.value, c.expect, tol, label);
      }
      checked++;
    }
  }
  assert.ok(checked > 60, 'cases checked: ' + checked);

  // a message carrying code is refused, whatever its name
  const code = await w.send({ id: 9001, name: 'sample.quantile', args: {}, code: 'import os' });
  assert.equal(code.ok, false); assert.match(code.error.message, /only \{id, name, args\}/);
  // an undeclared name, and a Python error with its type and line (the traceback only in detail)
  const unknown = await w.send({ name: 'sample.nothing', args: {} });
  assert.equal(unknown.ok, false); assert.match(unknown.error.message, /no Python function/);
  const bad = await w.send({ name: 'sample.quantile', args: { x: new Float64Array([1, 2]), p: 0.5, rule: 'R10' } });
  assert.equal(bad.error.pythonType, 'ValueError'); assert.equal(bad.error.name, 'PythonError'); assert.ok(Number.isInteger(bad.error.line), JSON.stringify(bad.error));
  assert.match(bad.error.message, /unknown quantile rule R10/); assert.match(bad.error.detail, /Traceback/);
});

test('a file whose SHA-256 differs from the host table is refused; js and pyodide_js are hidden from Python', { timeout: 120000 }, async () => {
  const w = await startWorker('sha');
  const probe = join(FUNCS, 'probe.py');
  const { createHash } = await import('node:crypto');
  const sha = createHash('sha256').update(readFileSync(probe)).digest('hex');
  const decls = [
    { name: 'probe.hidden', url: probe, file: 'probe.py', sha256: sha, packages: [], in: {}, out: 'boolean', timeoutMs: 5000 },
    { name: 'probe.tampered', url: probe, file: 'probe.py', sha256: '0'.repeat(64), packages: [], in: {}, out: 'boolean', timeoutMs: 5000 }
  ];
  const r = await w.send({ name: 'drishti.init', args: { runtime: RUNTIME + '/', functions: decls } });
  assert.equal(r.ok, true, JSON.stringify(r.error));
  const hidden = await w.send({ name: 'probe.hidden', args: {} });
  assert.equal(hidden.ok, true, JSON.stringify(hidden.error)); assert.equal(hidden.value, true, 'import js and import pyodide_js must fail');
  const tampered = await w.send({ name: 'probe.tampered', args: {} });
  assert.equal(tampered.ok, false); assert.equal(tampered.error.pythonType, 'PermissionError'); assert.match(tampered.error.message, /SHA-256/);
});
