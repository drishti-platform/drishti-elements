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
/* The searchable API reference's pure parts (gallery/drishti_reference.js): the entries made from the catalogue and the search over them. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const R = require('../../gallery/drishti_reference.js');
const catalogue = require('../../gallery/drishti_catalogue.js');
const all = R.entries(catalogue);

test('every symbol, method, type, option and constant of the libraries is an entry, and a pack of libraries adds none', () => {
  const kinds = new Set(all.map((e) => e.kind));
  for (const k of ['function', 'class', 'method', 'type', 'option', 'constant']) { assert.ok(kinds.has(k), k); }
  const direct = catalogue.libraries.filter((l) => !(l.legacy && l.legacy.length)).reduce((n, l) => n + l.symbols.length + l.types.length, 0);
  assert.ok(all.length > direct);
  assert.equal(all.filter((e) => e.kind === 'type').length, catalogue.libraries.filter((l) => !(l.legacy && l.legacy.length)).reduce((n, l) => n + l.types.length, 0));
});

test('a search needs every word; a name equal to the query comes first, then one that starts with it', () => {
  const first = all.find((e) => e.kind === 'class').name;
  const hit = R.search(all, first, '', '');
  assert.equal(hit[0].low, first.toLowerCase());
  assert.deepEqual(R.search(all, 'zzqqxx nothing', '', ''), []);
  const two = R.search(all, 'grid row', '', '');
  assert.ok(two.length && two.every((e) => e.hay.includes('grid') && e.hay.includes('row')));
});

test('the kind and the library narrow the search', () => {
  const lib = catalogue.libraries.find((l) => l.name === 'drishti-grid-view');
  const only = R.search(all, '', 'option', lib.name);
  assert.ok(only.length > 0 && only.every((e) => e.kind === 'option' && e.lib === lib.name));
  assert.equal(R.search(all, '', '', '').length, all.length);
});
