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
/* Drishti Math: the shared test vectors of the functions that take a function (root, minimum, Nelder-Mead, integration), under
   tests/elements/math-vectors/callbacks/. The format is that of math-vectors.test.mjs, with one more kind of argument: {"objective": "name"}
   is the function of that name below, defined operation for operation as in the generator tools/elements/math-vectors/DrishtiMathVectorsNum.java
   (polynomials, so the server and the browser do the same arithmetic). Results compare as there: |got - want| <= abs + rel |want|; counts
   and flags exactly. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as M from '../../elements/drishti-math/src/drishti_index.js';

const DIR = join(dirname(fileURLToPath(import.meta.url)), 'math-vectors', 'callbacks');
const SPECIAL = { NaN: NaN, Infinity: Infinity, '-Infinity': -Infinity };

/** The named objectives: the generator's, one for one. */
const OBJECTIVES = Object.freeze({
  poly3: (x) => x * x * x - 2 * x - 5,
  poly5: (x) => x * x * x * x * x - x - 1,
  square2: (x) => x * x - 2,
  triple1: (x) => (x - 1) * (x - 1) * (x - 1),
  linear: (x) => 3 * x - 1,
  identity: (x) => x,
  bowl: (x) => (x - 2) * (x - 2) + 1,
  quartic: (x) => x * x * x * x - 3 * x * x * x + 2,
  vee: (x) => Math.abs(x - 0.3),
  rosenbrock: (x) => 100 * (x[1] - x[0] * x[0]) * (x[1] - x[0] * x[0]) + (1 - x[0]) * (1 - x[0]),
  sphere3: (x) => (x[0] - 1) * (x[0] - 1) + (x[1] - 2) * (x[1] - 2) + (x[2] - 3) * (x[2] - 3),
  beale: (x) => {
    const a = 1.5 - x[0] + x[0] * x[1], b = 2.25 - x[0] + x[0] * x[1] * x[1], c = 2.625 - x[0] + x[0] * x[1] * x[1] * x[1];
    return a * a + b * b + c * c;
  },
  line1: (x) => (x[0] + 4) * (x[0] + 4),
  // the integrands (closed-form references in callbacks/integrate.json)
  gauss: (x) => Math.exp(-x * x),
  cubic: (x) => x * x * x,
  invsqrt: (x) => 1 / Math.sqrt(x),
  sine: (x) => Math.sin(x),
  exp: (x) => Math.exp(x),
  decay: (x) => Math.exp(-x),
  lorentz: (x) => 1 / (1 + x * x)
});

function decode(v) {
  if (typeof v === 'string') { return v in SPECIAL ? SPECIAL[v] : v; }
  if (Array.isArray(v)) { return v.every((e) => typeof e === 'number' || (typeof e === 'string' && e in SPECIAL)) && v.length ? Float64Array.from(v.map(decode)) : v.length ? v.map(decode) : new Float64Array(0); }
  if (v && typeof v === 'object') {
    if (v.objective) { assert.ok(OBJECTIVES[v.objective], 'no objective ' + v.objective); return OBJECTIVES[v.objective]; }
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
    if (!Number.isFinite(w) || /\.(iterations|evaluations|intervals)$/.test(path)) { assert.equal(got, w, path); return; }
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
  if (want && typeof want === 'object') { for (const k of Object.keys(want)) { close(got[k], want[k], tol, path + '.' + k); } }
}

const files = readdirSync(DIR).filter((n) => n.endsWith('.json')).sort();
test('there are callback vector files', () => { assert.deepEqual(files, ['integrate.json', 'numerics.json']); });
for (const f of files) {
  const doc = JSON.parse(readFileSync(join(DIR, f), 'utf8'));
  test('callback vectors ' + f + ' (' + doc.cases.length + ' cases; ' + doc.source + ')', () => {
    assert.ok(doc.source && doc.tolerance, f + ': source and tolerance');
    doc.cases.forEach((c, i) => {
      const where = f + '#' + i + ' ' + (c.name || c.fn);
      assert.equal(typeof M[c.fn], 'function', where + ': no function ' + c.fn);
      const run = () => M[c.fn](...(c.args || []).map(decode));
      if (c.throws) { assert.throws(run, M.MathError, where + ': should refuse'); return; }
      close(run(), c.expect, Object.assign({}, doc.tolerance, c.tol || {}), where);
    });
  });
}
