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
/* The card of a mark and the star menu (E5-3) under Node: the overlays part exports them, the words they say are registered (so a host's words can replace them), and a
   painter handle has the calls a host uses (markCard, starMenu, runHost). The drawing is the browser test's
   (tests/test_views_card_browser.py). */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as O from '../../elements/drishti-views-overlays/src/drishti_overlays.js';
import * as C from '../../elements/drishti-views-core/src/drishti_index.js';

test('the overlays part exports the card of a mark and the star menu', () => {
  assert.equal(typeof O.markCard, 'function');
  assert.equal(typeof O.starMenu, 'function');
});

test('the words of the card, the star and the page header are registered', () => {
  for (const k of ['cardDrill', 'cardFilter', 'cardClose', 'cardFailed', 'bookmarkNone', 'bookmarkSave', 'bookmarkNew']) { assert.equal(typeof C.LAZY_MESSAGES[k], 'string', k); }
  assert.equal(C.LAZY_MESSAGES.cardDrill, 'Drill through');
  assert.equal(C.LAZY_MESSAGES.cardClose, 'Close');
  assert.equal(C.MESSAGES.bookmarks, 'Bookmarks');
  assert.match(C.LAZY_MESSAGES.bookmarkNew, /\{n\}/);
});

test('a view handle has the calls and the events of a card and a star', () => {
  for (const m of ['markCard', 'starMenu', 'runHost']) { assert.equal(typeof C.ViewHandle.prototype[m], 'function', m); }
  assert.ok(Object.getOwnPropertyDescriptor(C.ViewHandle.prototype, 'openCard'));
});
