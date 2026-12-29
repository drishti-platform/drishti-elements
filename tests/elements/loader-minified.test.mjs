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
// configure({ minified: true }) (5.0.0): the loader asks for the minified file of a library of the manifest, never of a host's own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { configure, load, register, manifest } from '../../elements/drishti-kernel/src/drishti_loader.js';

const added = [];
const node = () => ({ setAttribute() {}, dataset: {} });
globalThis.document = {
  baseURI: 'http://host/', scripts: [], head: { appendChild: (e) => { added.push(e); } },
  createElement: node, querySelector: () => null, querySelectorAll: () => [],
};
const scripts = () => added.filter((e) => e.src).map((e) => String(e.src).split('?')[0]);

test('the manifest libraries load minified, a host library as registered', () => {
  configure({ base: '/e/', minified: true });
  register('drishti-hostlib', { bundle: 'drishti-hostlib/drishti_hostlib.js' });
  load(['drishti-values', 'drishti-hostlib']).catch(() => {});
  assert.ok(manifest().libraries['drishti-values']);
  assert.ok(scripts().includes('/e/drishti-values/drishti_values.min.js'), scripts().join(' '));
  assert.ok(scripts().includes('/e/drishti-hostlib/drishti_hostlib.js'));
});
