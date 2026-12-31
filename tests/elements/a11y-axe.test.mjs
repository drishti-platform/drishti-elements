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
/* The axe runner (tools/elements/a11y) without a page: the rule set is the one the browser suite runs, the exclusions are passed, and a
   violation is said in words. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AXE_EXCLUDE, AXE_TAGS, formatViolations, runAxe } from '../../tools/elements/a11y/drishti_a11y-axe.js';

test('the tags and exclusions are the browser suite\'s', () => {
  const py = readFileSync(new URL('../test_elements_a11y_browser.py', import.meta.url), 'utf8');
  assert.deepEqual(py.match(/values: \[([^\]]*)\]/)[1].split(',').map((s) => s.trim().replace(/'/g, '')), [...AXE_TAGS]);
  assert.equal(py.match(/^EXCLUDE = "([^"]*)"/m)[1], AXE_EXCLUDE.join(', '));
});

test('a run hands axe the context, the exclusions and the tags, and says each violation', async () => {
  let asked;
  const axe = { run: async (context, options) => { asked = { context, options }; return { violations: [{ id: 'label', impact: 'critical', nodes: [{ target: ['#n'], html: '<input id="n">', any: [{ message: 'no label' }] }] }] }; } };
  const out = await runAxe(axe, 'ctx', { exclude: ['.mine'] });
  assert.deepEqual(out, ['label (critical): #n <input id="n"> :: no label']);
  assert.equal(asked.context.include, 'ctx');
  assert.deepEqual(asked.context.exclude, [[AXE_EXCLUDE[0]], ['.mine']]);
  assert.deepEqual(asked.options.runOnly.values, [...AXE_TAGS]);
  assert.deepEqual(formatViolations([]), []);
});

test('axe not loaded is said', async () => {
  await assert.rejects(runAxe(undefined, 'ctx'), /axe is not loaded/);
});
