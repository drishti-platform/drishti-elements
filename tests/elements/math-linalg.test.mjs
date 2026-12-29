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
/* Drishti Math, linear algebra and numerics: the invariants the shared vectors do not state. Each factorisation reconstructs its matrix
   within the server's stated accuracy (L L^T, P A = L U, Q R with orthonormal Q, A V = V diag(w) with orthonormal V); no input is changed;
   results are frozen and every vector a Float64Array; the refusals are MathError. The figures themselves are held to the server's by
   tests/elements/math-vectors/linalg.json and callbacks/numerics.json. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../elements/drishti-math/src/drishti_index.js';

let seed = 7;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 * 2 - 1; };
const random = (r, c) => new M.Matrix(r, c, Float64Array.from({ length: r * c }, rnd));
const spd = (n) => { const b = random(n, n), a = M.gemm(1, b, transpose(b), 0); for (let i = 0; i < n; i++) { a.data[i * n + i] += n; } return a; };
function transpose(a) { const t = new M.Matrix(a.cols, a.rows); for (let i = 0; i < a.rows; i++) { for (let j = 0; j < a.cols; j++) { t.data[j * a.rows + i] = a.data[i * a.cols + j]; } } return t; }
const frob = (a) => Math.sqrt(a.data.reduce((s, v) => s + v * v, 0));
const diff = (a, b) => frob(new M.Matrix(a.rows, a.cols, a.data.map((v, i) => v - b.data[i])));
const EPS = Number.EPSILON;

test('cholesky: L L^T reconstructs A to 8 n eps ||A||, the solve has a small residual, the input is unchanged', () => {
  for (const n of [1, 4, 17, 40]) {
    const a = spd(n), before = a.data.slice(), c = M.cholesky(a), l = c.l;
    assert.ok(diff(M.gemm(1, l, transpose(l), 0), a) <= 8 * n * EPS * frob(a), 'n=' + n);
    const b = Float64Array.from({ length: n }, rnd), x = c.solve(b), r = M.gemv(1, a, x, -1, b);
    assert.ok(Math.hypot(...r) <= 8 * n * EPS * frob(a) * Math.hypot(...x) + 1e-300, 'residual n=' + n);
    assert.ok(x instanceof Float64Array);
    assert.deepEqual(a.data, before);
    assert.ok(Object.isFrozen(c));
    assert.ok(Math.abs(c.logDeterminant - Math.log(Math.abs(M.lu(a).determinant))) <= 1e-10 * Math.max(1, Math.abs(c.logDeterminant)));
  }
});

test('lu: P A = L U to 8 n eps ||A||; solve(a, b) has a small relative residual; the determinant of a permutation', () => {
  for (const n of [1, 3, 12, 33]) {
    const a = random(n, n), f = M.lu(a), lw = new M.Matrix(n, n), up = new M.Matrix(n, n), pa = new M.Matrix(n, n);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const v = f.packed.get(i, j);
        if (j < i) { lw.set(i, j, v); } else { up.set(i, j, v); }
        pa.set(i, j, a.get(f.permutation[i], j));
      }
      lw.set(i, i, 1);
    }
    assert.ok(diff(M.gemm(1, lw, up, 0), pa) <= 8 * n * EPS * frob(a), 'n=' + n);
    const b = Float64Array.from({ length: n }, rnd), x = M.solve(a, b), r = M.gemv(1, a, x, -1, b);
    assert.ok(Math.hypot(...r) / (frob(a) * Math.hypot(...x)) <= 8 * n * EPS, 'residual n=' + n);
  }
  assert.equal(M.lu([[0, 1], [1, 0]]).determinant, -1);
  assert.equal(M.lu([[1, 2], [2, 4]]).singular, true);
  assert.equal(M.lu([[1, 2], [2, 4]]).determinant, 0);
});

test('qr: A = Q R, Q^T Q = I, R upper triangular; the least-squares residual is orthogonal to the columns of A', () => {
  for (const [m, n] of [[1, 1], [5, 3], [30, 4], [140, 2], [3, 5]]) {
    const a = random(m, n), f = M.qr(a), k = Math.min(m, n);
    assert.ok(diff(M.gemm(1, f.q, f.r, 0), a) <= 8 * m * n * EPS * frob(a), m + 'x' + n);
    assert.ok(diff(M.gemm(1, transpose(f.q), f.q, 0), M.Matrix.identity(k)) <= 8 * m * n * EPS, 'orthonormal ' + m + 'x' + n);
    for (let i = 0; i < k; i++) { for (let j = 0; j < i; j++) { assert.equal(f.r.get(i, j), 0); } }
    if (m >= n) {
      const b = Float64Array.from({ length: m }, rnd), s = M.leastSquares(a, b), r = M.gemv(1, a, s.x, -1, b);
      const atr = M.gemv(1, transpose(a), r, 0);
      assert.ok(Math.hypot(...atr) <= 8 * m * n * EPS * frob(a) * Math.max(Math.hypot(...r), 1e-300) + 1e-14, 'orthogonal ' + m + 'x' + n);
      assert.ok(Math.abs(s.residualNorm - Math.hypot(...r)) <= 1e-10 * Math.max(1, s.residualNorm));
    }
  }
});

test('symmetricEigen: A V = V diag(w) and V^T V = I to 30 n eps; values ascending; the input is unchanged', () => {
  for (const n of [1, 2, 7, 24]) {
    const b = random(n, n), a = new M.Matrix(n, n, b.data.map((v, i) => 0.5 * (v + b.data[(i % n) * n + Math.floor(i / n)])));
    const before = a.data.slice(), e = M.symmetricEigen(a), v = e.vectors;
    const vw = new M.Matrix(n, n, v.data.map((x, i) => x * e.values[i % n]));
    assert.ok(diff(M.gemm(1, a, v, 0), vw) <= 30 * n * EPS * frob(a), 'n=' + n);
    assert.ok(diff(M.gemm(1, transpose(v), v, 0), M.Matrix.identity(n)) <= 30 * n * EPS, 'orthonormal n=' + n);
    for (let i = 1; i < n; i++) { assert.ok(e.values[i - 1] <= e.values[i]); }
    assert.deepEqual(a.data, before);
    assert.ok(e.values instanceof Float64Array && Object.isFrozen(e));
  }
});

test('gemm and gemv: shapes are checked, C and y are read and never changed, beta 0 needs no C', () => {
  const a = [[1, 2], [3, 4]], c = new M.Matrix(2, 2, Float64Array.of(1, 1, 1, 1));
  assert.deepEqual(M.gemm(2, a, a, 1, c).toRows(), [[15, 21], [31, 45]]);
  assert.deepEqual(Array.from(c.data), [1, 1, 1, 1]);
  assert.deepEqual(Array.from(M.gemv(1, a, [1, 1], 0)), [3, 7]);
  assert.throws(() => M.gemm(1, a, [[1, 2, 3]], 0), M.MathError);
  assert.throws(() => M.gemm(1, a, a, 1), M.MathError);
  assert.throws(() => M.gemv(1, a, [1, 2, 3], 0), M.MathError);
  assert.throws(() => M.dot([1, 2], [1]), M.MathError);
  assert.ok(Number.isNaN(M.dot([1, NaN], [1, 1])));
  assert.equal(M.dot([], []), 0);
});

test('numerics: results are frozen, the objective sees a Float64Array, refusals are MathError', () => {
  const r = M.findRoot((x) => x * x - 2, 0, 2, 1e-12);
  assert.ok(Object.isFrozen(r) && Math.abs(r.root - Math.SQRT2) < 1e-12);
  let seen = null;
  const m = M.nelderMead((x) => { seen = x; return (x[0] - 1) * (x[0] - 1); }, [0], M.NELDER_MEAD_DEFAULTS);
  assert.ok(seen instanceof Float64Array && m.x instanceof Float64Array && Object.isFrozen(m));
  const start = Float64Array.of(3, 3);
  M.nelderMead((x) => x[0] * x[0] + x[1] * x[1], start, M.NELDER_MEAD_DEFAULTS);
  assert.deepEqual(Array.from(start), [3, 3]);
  assert.throws(() => M.nelderMead((x) => x[0], [NaN], M.NELDER_MEAD_DEFAULTS), M.MathError);
  assert.throws(() => M.nelderMead((x) => x[0], [1], { step: 0.1 }), M.MathError);
  assert.throws(() => M.findRoot('x', 0, 1, 1e-9), M.MathError);
  assert.throws(() => M.findRoot((x) => (x === 0 ? NaN : x), 0, 1, 1e-9), M.MathError);
  assert.throws(() => M.integrate((x) => x, 0, NaN, { tolerance: 1e-9, relTolerance: 0, maxIntervals: 10 }), M.MathError);
  const nan = M.integrate((x) => (x > 0.5 ? NaN : x), 0, 1, { tolerance: 1e-9, relTolerance: 0, maxIntervals: 10 });
  assert.ok(Number.isNaN(nan.value) && nan.converged === false);
  const capped = M.integrate((x) => Math.sin(1 / x), 0, 1, { tolerance: 1e-15, relTolerance: 0, maxIntervals: 5 });
  assert.equal(capped.converged, false);
  assert.equal(capped.intervals, 5);
});
