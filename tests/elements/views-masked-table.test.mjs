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
/* A masked table cell (contract 1.3) with producer text beside the mask: for sort, search, condition and chart it reads as '', and a person
   reading it (a funnel value, an aria-label) is told the mask's words; the producer's text is never read. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../elements/drishti-views-kinds/src/drishti_index.js';

const M = { $masked: true, reason: 'desk' };
const secret = { text: '9,999 SECRET', masked: M };

test('a masked cell reads as empty text whatever the producer sent, and as the mask words for a person', () => {
  assert.equal(V.cellText(secret), '');
  assert.equal(V.cellText({ text: 'ok' }), 'ok');
  assert.ok(!/SECRET/.test(V.cellLabel(secret)));
  assert.ok(/^Restricted/.test(V.cellLabel(secret)));
});

test('a condition and a value filter never see the producer text of a masked cell', () => {
  const numeric = { cond: V.parseCondition('> 100') };
  assert.equal(V.cellPasses(V.cellText(secret), true, numeric, V.cellLabel(secret)), false);      // 9,999 would pass a "> 100" if it were read
  assert.equal(V.cellPasses(V.cellText({ text: '9,999' }), true, numeric, '9,999'), true);
  const keep = { keep: new Set([V.cellLabel(secret)]) };
  assert.equal(V.cellPasses(V.cellText(secret), false, keep, V.cellLabel(secret)), true);          // a funnel value is the mask words
  assert.equal(V.cellPasses(V.cellText(secret), false, { keep: new Set(['9,999 SECRET']) }, V.cellLabel(secret)), false);
});
