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
/* Drishti Math: the shared test vectors. Every file under tests/elements/math-vectors/ holds cases written from the server's maths
   (drishti-math and its finance consumer, by tools/elements/math-vectors/DrishtiMathVectors.java) or, for a function the server's maths does
   not have, from a reference the file names in "source". Each case calls one function of drishti-math (the browser library) and compares the
   answer with the expected value to the file's tolerance: |got - want| <= abs + rel * |want|, element by element; NaN equals NaN.

   The format, for every file:
     {"source": "...", "tolerance": {"rel": 1e-12, "abs": 1e-15}, "cases": [case...]}
     case: {"name"?: "...", "fn": "quantile", "args": [...], "then"?: {"method": "cdf", "args": [...]}, "expect": value, "tol"?: {...}}
           or {"fn": ..., "args": [...], "throws": true}
   An argument or value: a number; "NaN", "Infinity", "-Infinity"; a list of numbers (a Float64Array); {"matrix": [[...]...]} (a Matrix);
   a string; an object (compared key by key, keys of the expected value only); a list of other things (compared item by item). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import * as MATH from '../../elements/drishti-math/src/drishti_index.js';

/** The entries under test: drishti-math, and drishti-math-finance when it is present; a case's fn is looked up in either. */
const FINANCE = new URL('../../elements/drishti-math-finance/src/drishti_index.js', import.meta.url);
const ENTRIES = { 'drishti-math': MATH };
if (existsSync(FINANCE)) { ENTRIES['drishti-math-finance'] = await import(FINANCE.href); }
const M = Object.assign({}, ...Object.values(ENTRIES));
M.MathError = MATH.MathError; M.Matrix = MATH.Matrix;
/** Exports that are not functions of values: the error, matrix, curve and runner classes and the preview marker's page helpers. */
const NOT_CALLED = new Set(['MathError', 'Matrix', 'Curve', 'MathRunner', 'markPreview', 'unmarkPreview']);   // classes, and the page helpers tested in math.test.mjs

const DIR = join(dirname(fileURLToPath(import.meta.url)), 'math-vectors');
const SPECIAL = { NaN: NaN, Infinity: Infinity, '-Infinity': -Infinity };

function decode(v) {
  if (typeof v === 'string') { return v in SPECIAL ? SPECIAL[v] : v; }
  if (Array.isArray(v)) { return v.every((e) => typeof e === 'number' || (typeof e === 'string' && e in SPECIAL)) && v.length ? Float64Array.from(v.map(decode)) : v.length ? v.map(decode) : new Float64Array(0); }
  if (v && typeof v === 'object') {
    if (v.matrix) { return M.Matrix.fromRows(v.matrix.map((r) => r.map(decode))); }
    const o = {}; for (const k of Object.keys(v)) { o[k] = decode(v[k]); } return o;
  }
  return v;
}

function close(got, want, tol, path) {
  if (typeof want === 'string' && !(want in SPECIAL)) { assert.equal(got, want, path); return; }
  if (typeof want === 'number' || typeof want === 'string') {
    const w = decode(want);
    assert.equal(typeof got, 'number', path + ': not a number: ' + got);
    if (Number.isNaN(w)) { assert.ok(Number.isNaN(got), path + ': want NaN, got ' + got); return; }
    if (!Number.isFinite(w)) { assert.equal(got, w, path); return; }
    const err = Math.abs(got - w), lim = tol.abs + tol.rel * Math.abs(w);
    assert.ok(err <= lim, path + ': got ' + got + ', want ' + w + ' (error ' + err.toExponential(2) + ' > ' + lim.toExponential(2) + ')');
    return;
  }
  if (typeof want === 'boolean') { assert.equal(got, want, path); return; }
  if (Array.isArray(want)) {
    assert.ok(got && typeof got.length === 'number', path + ': not a list');
    assert.equal(got.length, want.length, path + ': length');
    want.forEach((w, i) => close(got[i], w, tol, path + '[' + i + ']'));
    return;
  }
  if (want && typeof want === 'object') {
    if (want.matrix) { assert.ok(got instanceof M.Matrix, path + ': not a Matrix'); close(got.toRows(), want.matrix, tol, path); return; }
    for (const k of Object.keys(want)) { close(got[k], want[k], tol, path + '.' + k); }
  }
}

const files = readdirSync(DIR).filter((n) => n.endsWith('.json') && n !== 'MANIFEST.json').sort();
/* The functions that take a function (root, minimum, integration) have their vectors under callbacks/, run by math-vectors-callbacks.test.mjs
   (an argument {"objective": name} is a named function there); the manifest and the coverage guard count them here too. */
const callbackFiles = readdirSync(join(DIR, 'callbacks')).filter((n) => n.endsWith('.json')).sort().map((n) => 'callbacks/' + n);

test('the vector files are the ones the generator wrote (SHA-256 of each, MANIFEST.json)', () => {
  const manifest = JSON.parse(readFileSync(join(DIR, 'MANIFEST.json'), 'utf8'));
  const all = files.concat(callbackFiles).sort();
  assert.deepEqual(Object.keys(manifest.files).sort(), all, 'every vector file is listed, and only those');
  for (const f of all) { assert.equal(createHash('sha256').update(readFileSync(join(DIR, f))).digest('hex'), manifest.files[f], f + ' changed since the manifest was written'); }
});

test('every export of every entry has at least one vector case', () => {
  const used = new Set();
  for (const f of files.concat(callbackFiles)) { for (const c of JSON.parse(readFileSync(join(DIR, f), 'utf8')).cases) { used.add(c.fn); } }
  const missing = [];
  for (const [lib, mod] of Object.entries(ENTRIES)) {
    for (const [name, v] of Object.entries(mod)) {
      if (NOT_CALLED.has(name) || typeof v !== 'function') { continue; }
      if (!used.has(name)) { missing.push(lib + ': ' + name); }
    }
  }
  assert.deepEqual(missing, [], 'exports with no vector case');
});
test('there are vector files', () => { assert.ok(files.length > 0); });
for (const f of files) {
  const doc = JSON.parse(readFileSync(join(DIR, f), 'utf8'));
  test('vectors ' + f + ' (' + doc.cases.length + ' cases; ' + doc.source + ')', () => {
    assert.ok(doc.source && doc.tolerance, f + ': source and tolerance');
    const bad = [];
    doc.cases.forEach((c, i) => {
      const where = f + '#' + i + ' ' + (c.name || c.fn);
      try {
        assert.equal(typeof M[c.fn], 'function', where + ': no function ' + c.fn);
        const run = () => { let r = M[c.fn](...(c.args || []).map(decode)); if (c.then) { r = r[c.then.method](...(c.then.args || []).map(decode)); } return r; };
        if (c.throws) { assert.throws(run, M.MathError, where + ': should refuse'); return; }
        close(run(), c.expect, Object.assign({}, doc.tolerance, c.tol || {}), where);
      } catch (e) { bad.push(e.message.split('\n')[0]); }
    });
    assert.equal(bad.length, 0, bad.length + ' of ' + doc.cases.length + ' cases differ:\n' + bad.slice(0, 25).join('\n'));
  });
}
