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
/* The kernel's table of libraries writes a library's own style sheets relative to its folder ('./<file>'); the table the code sees is the
   index's: every library's sheets and every part's sheets, with their full paths. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { manifest } from '../../elements/drishti-kernel/src/drishti_index.js';

const MANIFEST = manifest();

const INDEX = JSON.parse(readFileSync(new URL('../../elements/drishti_elements.json', import.meta.url), 'utf8')).libraries;

test('the expanded table names each library\'s style sheets exactly as the index does', () => {
  assert.deepEqual(Object.keys(MANIFEST.libraries).sort(), Object.keys(INDEX).sort());
  for (const [name, lib] of Object.entries(MANIFEST.libraries)) {
    assert.deepEqual(lib.css, INDEX[name].css || [], name);
    for (const [part, p] of Object.entries(lib.parts || {})) { assert.deepEqual(p.css, (INDEX[name].parts[part] || {}).css || [], name + ':' + part); }
  }
});

test('the generated text writes a library\'s own sheets relative to its folder', () => {
  const text = readFileSync(new URL('../../elements/drishti-kernel/drishti_kernel.js', import.meta.url), 'utf8');   // the bundle carries the table as written
  assert.ok(!/"elements\/drishti-inputs-runs\//.test(text) && /"\.\/drishti_inputs-runs\.css"/.test(text));
});
