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
/* Drishti Math Finance: what the shared vectors (tests/elements/math-vectors/finance.json) do not state. Inputs are never changed; the order
   is the server's (exact and near ties by index, so a near tie never flips the VaR scenario); the components add up to the portfolio figure;
   the refusals are MathError; the library imports with no window and no document. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../../elements/drishti-math-finance/src/drishti_index.js';
import { MathError } from '../../elements/drishti-math/src/drishti_index.js';

test('a P&L vector is read, never changed', () => {
  const v = Float64Array.of(5, -3, 2, -8, 0, -1, 4), before = v.slice();
  F.historicalVar(v, 0.8, 'KTH_WORST'); F.historicalVar(v, 0.8, 'INTERPOLATED'); F.expectedShortfall(v, 0.8);
  assert.deepEqual(v, before);
  assert.equal(typeof globalThis.window, 'undefined');
});

test('gains positive in, losses positive out; the k-th worst; ES at least VaR on the same rank', () => {
  const v = [-10, -20, -30, 5, 6, 7, 8, 9, 10, 11];
  assert.equal(F.tailRank(10, 0.8), 2);
  assert.equal(F.historicalVar(v, 0.8, 'KTH_WORST'), 20);
  assert.equal(F.expectedShortfall(v, 0.8), 25);
  assert.equal(F.historicalVar([], 0.99, 'KTH_WORST'), 0);
  assert.throws(() => F.expectedShortfall([], 0.99), MathError);
  assert.equal(F.tailRank(509, 0.99), 6);
  assert.equal(F.tailRank(250, 0.99), 3);
  assert.equal(F.tailRank(100, 0.99), 1);
});

test('near ties take the older scenario (the lower index), whichever is a hair smaller', () => {
  const big = 1e6, v = [big, -500, -500 - 1e-7, 0, 1];
  assert.equal(F.historicalVar(v, 0.8, 'KTH_WORST'), 500);         // rank 1: index 1 before index 2 (within 1e-12 of 1e6)
});

test('the components add up to the normal portfolio figure', () => {
  const w = [1e6, -2e5, 5e5], cov = [[0.04, 0.006, 0.01], [0.006, 0.09, -0.012], [0.01, -0.012, 0.0225]];
  const total = F.normalPortfolioVar(w, cov, 0.99), parts = F.componentNormalVar(w, cov, 0.99);
  assert.ok(parts instanceof Float64Array);
  assert.ok(Math.abs(parts.reduce((s, x) => s + x, 0) - total) <= 1e-9 * total);
  assert.deepEqual(Array.from(F.componentNormalVar([0, 0], [[1, 0], [0, 1]], 0.99)), [0, 0]);
});

test('arguments are named and checked, never clamped or defaulted', () => {
  assert.deepEqual(F.RANK_RULES, ['KTH_WORST', 'INTERPOLATED']);
  assert.throws(() => F.historicalVar([1, 2], 0.99), MathError);
  assert.throws(() => F.historicalVar([1, 2], 0.99, 'SMOOTHED'), MathError);
  assert.throws(() => F.historicalVar([1, 2], 99, 'KTH_WORST'), MathError);
  assert.throws(() => F.historicalVar([1, null, 2], 0.99, 'KTH_WORST'), MathError);
  assert.throws(() => F.tailRank(-1, 0.99), MathError);
  assert.throws(() => F.yearFraction('30'), MathError);
  assert.equal(F.yearFraction(365), 1);
});
