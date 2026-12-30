/*
 * Drishti Elements
 *
 * Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>.
 * All rights reserved.
 *
 * PROPRIETARY. See the LICENSE file in the root of this repository.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { histogram } from '../../elements/drishti-math/src/drishti_math-stats.js';

test('a histogram keeps a given bound when it equals the data', () => {
  assert.deepEqual([...histogram([5, 5], 2, 5, NaN).edges], [5, 5.5, 6]);
  assert.deepEqual([...histogram([5, 5], 2, NaN, 5).edges], [4, 4.5, 5]);
  assert.deepEqual([...histogram([5, 5], 2, NaN, NaN).edges], [4.5, 5, 5.5]);
});

test('a range wider than the largest number still has finite edges', () => {
  const h = histogram([-1e308, -1, 1e308], 4, NaN, NaN);
  assert.deepEqual([...h.edges], [-1e308, -5e307, 0, 5e307, 1e308]);
  assert.deepEqual([...h.counts], [1, 1, 0, 1]);
});
