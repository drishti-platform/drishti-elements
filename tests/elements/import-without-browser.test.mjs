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
/* Every library imports without a browser (a server-side render, a build tool, a test runner): each entry module of the manifest, and each
   part's own entry, loads under Node with no window and no document, answers at least one export, and leaves no window or document behind.
   The libraries are reached through the manifest, so this file does not count as one library's own test in the catalogue. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MANIFEST = JSON.parse(readFileSync(join(ROOT, 'elements', 'drishti_elements.json'), 'utf8'));

test('every library and part imports under Node with no window and no document', async () => {
  assert.equal(typeof globalThis.window, 'undefined');
  assert.equal(typeof globalThis.document, 'undefined');
  const names = Object.keys(MANIFEST.libraries);
  assert.ok(names.length >= 75, String(names.length));
  const failed = [];
  for (const name of names) {
    const spec = MANIFEST.libraries[name];
    const entries = [spec.entry].concat(Object.values(spec.parts || {}).filter((p) => p.entry).map((p) => p.entry));
    for (const e of entries) {
      try {
        const mod = await import(pathToFileURL(join(ROOT, 'elements', name, e)).href);
        if (Object.keys(mod).length === 0) { failed.push(name + '/' + e + ': no exports'); }
      } catch (err) {
        failed.push(name + '/' + e + ': ' + (err && err.message));
      }
    }
  }
  assert.deepEqual(failed, []);
  assert.equal(typeof globalThis.window, 'undefined', 'an import left a window behind');
  assert.equal(typeof globalThis.document, 'undefined', 'an import left a document behind');
});
