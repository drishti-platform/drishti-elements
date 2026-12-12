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
/* drishti-tree's table tree without a page: a server's tree table read (rows nested by data-depth, the open state of each toggle, the
/* The tree's toneField (Tree.toneBy, language 1.7): a node's mark takes the colour of its own tone word; a node without a known word keeps the default colour. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { nodeColour } from '../../elements/drishti-tree-core/src/drishti_index.js';

const theme = { tones: { bad: '#b00', ok: '#0a0' }, palette: ['#111', '#222'], nodata: '#999' };
const ctx = (toneField) => ({ toneField, theme, model: { measure: () => null, all: () => [{ kind: 'a' }] }, kinds: ['a'] });

test('a node takes the colour of its tone word', () => {
  assert.equal(nodeColour(ctx('t'), { kind: 'a', data: { t: 'bad' } }), '#b00');
  assert.equal(nodeColour(ctx('t'), { kind: 'a', values: { t: 'ok' }, data: {} }), '#0a0');
});

test('a node without a known word keeps its default colour, and with no toneField nothing changes', () => {
  assert.equal(nodeColour(ctx('t'), { kind: 'a', data: {} }), '#111');
  assert.equal(nodeColour(ctx('t'), { kind: 'a', data: { t: 'nonsense' } }), '#111');
  assert.equal(nodeColour(ctx(null), { kind: 'a', data: { t: 'bad' } }), '#111');
});
