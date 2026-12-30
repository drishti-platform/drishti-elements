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
/* The @example lines of drishti-math run as written: each `@example call   // → result (words)` is evaluated against the library and must give
   the result (to 1e-12 relative; an object result names only the fields it checks). Every function of the server additions (returns,
   cumulative figures, drawdown, resampling, histogram, Simpson and adaptive integration) has at least one example. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as M from '../../elements/drishti-math/src/drishti_index.js';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'elements', 'drishti-math', 'src');
const ADDITIONS = ['relativeChanges', 'logChanges', 'cumulativeSum', 'cumulativeReturns', 'drawdown', 'resample', 'histogram', 'simpson', 'integrate'];

/** strips the words after the result: a closing parenthetical outside any bracket */
function resultText(s) {
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if ('[{'.includes(c)) { depth++; } else if (']}'.includes(c)) { depth--; } else if (c === '(' && depth === 0 && i > 0) { return s.slice(0, i).trim(); }
  }
  return s.trim();
}

function close(got, want, path) {
  if (typeof want === 'number') {
    if (Number.isNaN(want)) { assert.ok(Number.isNaN(got), path + ': NaN'); return; }
    assert.ok(Math.abs(got - want) <= 1e-12 * Math.max(1, Math.abs(want)), `${path}: ${got} is not ${want}`);
  } else if (Array.isArray(want)) {
    assert.equal(got.length, want.length, path + ': length');
    want.forEach((w, i) => close(got[i], w, path + '[' + i + ']'));
  } else if (want && typeof want === 'object') {
    Object.keys(want).forEach((k) => close(got[k], want[k], path + '.' + k));
  } else {
    assert.equal(got, want, path);
  }
}

const examples = [];
for (const f of readdirSync(SRC).filter((n) => n.endsWith('.js'))) {
  for (const m of readFileSync(join(SRC, f), 'utf8').matchAll(/^\s*\*\s*@example\s+(.*?)\s*\/\/\s*→\s*(.*)$/gm)) { examples.push({ file: f, call: m[1], result: m[2] }); }
}

test('every server addition has an example', () => {
  for (const name of ADDITIONS) { assert.ok(examples.some((e) => e.call.startsWith(name + '(')), name); }
});

test('the examples give what they say', () => {
  assert.ok(examples.length >= ADDITIONS.length);
  for (const e of examples) {
    const got = new Function('M', 'with (M) { return ' + e.call + '; }')(M);          // eslint-disable-line no-new-func
    const want = new Function('return (' + resultText(e.result) + ');')();              // eslint-disable-line no-new-func
    close(got, want, e.call);
  }
});
