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
import test from 'node:test';
import assert from 'node:assert/strict';
import { tx, tg, words, setLanguage } from '../../elements/drishti-kernel/src/drishti_index.js';
import { use, HI_UI, HI_GRID } from '../../elements/drishti-locale-hi/src/drishti_index.js';

test('with no language set a label reads as its English text, places filled', () => {
  setLanguage('en');
  assert.equal(tx('Cancel'), 'Cancel');
  assert.equal(tx('Move {name} up', { name: 'Leg 1' }), 'Move Leg 1 up');
});

test('Hindi says the libraries\' and the grid\'s labels, keeps their places, and English comes back', () => {
  assert.equal(use('hi'), 'hi');
  assert.equal(tx('Cancel'), HI_UI['ui:Cancel']);
  assert.equal(words('grid:Export', 'Export'), HI_GRID['grid:Export']);
  assert.ok(tx('Move {name} up', { name: 'X9' }).includes('X9'));
  Object.entries(Object.assign({}, HI_UI, HI_GRID)).forEach(([key, text]) => {
    if (!/^(ui|grid):/.test(key)) { return; }            // a named key (linked.quality.*): its English, with any places, is in the library that says it
    const places = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
    assert.equal(places(text), places(key), key);
  });
  assert.equal(use('en'), 'en');
  assert.equal(tx('Cancel'), 'Cancel');
});

test('a sentence the grid composes from values is one entry with places: Hindi orders the words, English is unchanged', () => {
  setLanguage('en');
  assert.equal(tg('Saved {n} changes', { n: 3 }), 'Saved 3 changes');
  assert.equal(tg('Sorted by {columns}', { columns: tg('{name} descending', { name: 'PV' }) }), 'Sorted by PV descending');
  use('hi');
  assert.equal(tg('Saved {n} changes', { n: 3 }), HI_GRID['grid:Saved {n} changes'].replace('{n}', '3'));
  const sorted = tg('Sorted by {columns}', { columns: tg('{name} descending', { name: 'PV' }) });
  assert.ok(sorted.includes('PV') && !/Sorted|descending/.test(sorted), sorted);
  assert.ok(!/Not saved/.test(tg('Not saved: {why}', { why: 'x' })));
  use('en');
});

