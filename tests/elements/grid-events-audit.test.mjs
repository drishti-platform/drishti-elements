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
/* The grid's event audit (grid parity E40): every event the grid or its parts emit is in GRID_EVENTS or VIEW_EVENTS (or is a row model's own), every
   listed event is emitted somewhere, and each has a DOM name. A new event must be added to the list, or this fails. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { GRID_EVENTS } from '../../elements/drishti-grid-model/src/drishti_index.js';
import { VIEW_EVENTS } from '../../elements/drishti-grid-view/src/drishti_index.js';

const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..', 'elements');
const src = fs.readdirSync(root).filter((d) => d.startsWith('drishti-' + 'grid')).map((d) => path.join(root, d, 'src')).filter((p) => fs.existsSync(p))
  .map((p) => fs.readdirSync(p).map((f) => fs.readFileSync(path.join(p, f), 'utf8')).join('\n')).join('\n');
/** The row models' own events (not on the grid's typed bus; the grid maps the ones it passes on). */
const ROW_MODEL_OWN = ['loading', 'rowsChanged', 'changed', 'pivotError', 'loadFailed', 'pageChanged'];

test('every event emitted on the typed bus, or by the view, is listed', () => {
  const view = [...src.matchAll(/emitView\('(\w+)'/g)].map((m) => m[1]);
  const live = [...src.matchAll(/(?:live|\.events)\.emit\('(\w+)'/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(view)].filter((n) => VIEW_EVENTS.indexOf(n) < 0), [], 'a view event not in VIEW_EVENTS');
  assert.deepEqual([...new Set(live)].filter((n) => GRID_EVENTS.indexOf(n) < 0 && ROW_MODEL_OWN.indexOf(n) < 0), [], 'an event on the grid bus that is in no list');
});

test('every listed event is used somewhere and has no duplicate', () => {
  const all = GRID_EVENTS.concat(VIEW_EVENTS);
  assert.equal(new Set(all).size, all.length, 'a name in both lists');
  const body = src.replace(/export const (GRID|VIEW)_EVENTS[\s\S]*?\]\);/g, '');
  assert.deepEqual(all.filter((n) => body.indexOf("'" + n + "'") < 0), [], 'a listed event nothing emits');
});
