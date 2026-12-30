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
/* The shared Pyodide start (drishti_python-start.js) against a stand-in module: what Pyodide is told for drishti-python's worker and for
   Calc's, the same-origin refusal, the file: case under Node and the hiding of js. It also holds the start to the worker's own start-up
   until the worker imports it. The real runtime: python-vectors.test.mjs. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startPyodide, sameOrigin, hideJsModules } from '../../elements/drishti-python/drishti_python-start.js';

const HERE = 'https://host.test/static/elements/drishti-python/drishti_python-worker.js';
const stand = () => {
  const seen = { urls: [], options: null };
  seen.importModule = async (u) => { seen.urls.push(u); return { loadPyodide: async (o) => { seen.options = o; return { version: '314.0.7' }; } }; };
  return seen;
};

test('everything is named in the runtime folder; output goes nowhere and no environment is set unless asked', async () => {
  const s = stand();
  const py = await startPyodide('/pyodide/314.0.7/', { here: HERE, importModule: s.importModule });
  const base = 'https://host.test/pyodide/314.0.7/';
  assert.equal(py.version, '314.0.7');
  assert.deepEqual(s.urls, [base + 'pyodide.mjs']);
  assert.deepEqual(Object.keys(s.options).sort(), ['cdnUrl', 'indexURL', 'lockFileURL', 'packageBaseUrl', 'stdLibURL', 'stderr', 'stdout']);
  assert.equal(s.options.indexURL, base); assert.equal(s.options.packageBaseUrl, base); assert.equal(s.options.cdnUrl, base);
  assert.equal(s.options.lockFileURL, base + 'pyodide-lock.json'); assert.equal(s.options.stdLibURL, base + 'python_stdlib.zip');
});

test("Calc's environment and output callbacks are passed through", async () => {
  const s = stand(), out = () => {}, err = () => {}, env = { MPLBACKEND: 'agg', HOME: '/home/pyodide' };
  await startPyodide('/pyodide/314.0.7/', { here: HERE, importModule: s.importModule, env, stdout: out, stderr: err });
  assert.equal(s.options.env, env); assert.equal(s.options.stdout, out); assert.equal(s.options.stderr, err);
});

test('only this origin; under file: (Node) the paths are plain paths', async () => {
  for (const bad of ['https://elsewhere.test/p/', '//elsewhere.test/p/', 'data:text/javascript,1', 'http://host.test/p/']) {
    assert.throws(() => sameOrigin(bad, HERE), /not on this origin/, bad);
    await assert.rejects(startPyodide(bad, { here: HERE, importModule: stand().importModule }), /not on this origin/);
  }
  const s = stand();
  await startPyodide('/opt/rt%20x/', { here: 'file:///', importModule: s.importModule });
  assert.equal(s.urls[0], 'file:///opt/rt%20x/pyodide.mjs'); assert.equal(s.options.indexURL, '/opt/rt x/');
});

test('js and pyodide_js are unregistered; a runtime that has neither is no error', () => {
  const gone = [];
  hideJsModules({ unregisterJsModule: (n) => gone.push(n) });
  assert.deepEqual(gone, ['js', 'pyodide_js']);
  assert.doesNotThrow(() => hideJsModules({ unregisterJsModule: () => { throw new Error('none'); } }));
});

test('until the worker imports the start module, its own start-up names the same files', () => {
  const src = readFileSync(new URL('../../elements/drishti-python/drishti_python-worker.js', import.meta.url), 'utf8');
  assert.match(src, /indexURL: at, packageBaseUrl: at, lockFileURL: at \+ 'pyodide-lock\.json', stdLibURL: at \+ 'python_stdlib\.zip', cdnUrl: at,/);
});
