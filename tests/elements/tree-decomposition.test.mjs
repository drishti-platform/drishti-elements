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
/* drishti-tree-decomposition under Node: the module's one export is a class that needs a host element (it draws; the drawn tree is tested in a browser,
   test_elements_tree_browser.py), and the bundle registers the library by name. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as D from '../../elements/drishti-tree-decomposition/src/drishti_index.js';

const require = createRequire(import.meta.url);

test('the library exports the Decomposition class and nothing else', () => {
  assert.deepEqual(Object.keys(D), ['Decomposition']);
  assert.equal(typeof D.Decomposition, 'function');
});

test('a decomposition needs a host element: with none it throws instead of drawing', () => {
  assert.throws(() => new D.Decomposition(null, { title: 'VaR', splits: [], load: () => Promise.resolve({}) }), TypeError);
});

test('the bundle registers the library by name', () => {
  const B = require('../../elements/drishti-tree-decomposition/drishti_tree_decomposition.js');
  assert.equal(B.library, 'drishti-tree-decomposition');
  assert.equal(typeof B.Decomposition, 'function');
});
