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
/* drishti-icons under Node: the names, the table and the ids of the one icon set (the drawing of an icon is tested in a browser, test_views_icons_browser.py). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ICON_NAMES, ICON_IDS, ICON_TABLE, iconId, hasIcon } from '../../elements/drishti-icons/src/drishti_icons.js';
import { need } from '../../elements/drishti-kernel/src/drishti_index.js';

test('every semantic name has an id of the set; an unknown name has none', () => {
  assert.ok(ICON_NAMES.length >= 89);
  ICON_NAMES.forEach((n) => { assert.ok(hasIcon(n), n); assert.equal(iconId(n), ICON_TABLE[n]); });
  assert.equal(hasIcon('no-such-icon-name'), false);
  assert.equal(iconId('no-such-icon-name'), '');
});

test('a host may draw any id of the set: the ids are the set\'s own', () => {
  assert.ok(ICON_IDS.length >= ICON_NAMES.length);
  assert.ok(ICON_IDS.every((i) => /^[a-z0-9-]+$/.test(i)));
});

test('the library is the registry\'s views.part "icons"', async () => {
  assert.equal(await need('views.part', 'icons'), 'drishti-icons');
});
