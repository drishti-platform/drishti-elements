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
/* Trusted Types: trustedHtml returns the text where the browser has no policy, a TrustedHTML from the one policy where it has, and passes
   the text through a host's sanitizer first. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { trustedHtml, useHtmlSanitizer, TRUSTED_POLICY } from '../../elements/drishti-kernel/src/drishti_index.js';

test('without Trusted Types the text is returned; a sanitizer sees the text and the purpose', () => {
  assert.equal(trustedHtml('<b>x</b>', 'toast'), '<b>x</b>');
  const seen = [];
  useHtmlSanitizer((h, why) => { seen.push(why); return h.replace(/<script.*?<\/script>/g, ''); });
  assert.equal(trustedHtml('a<script>1</script>b', 'toast'), 'ab');
  assert.deepEqual(seen, ['toast']);
  useHtmlSanitizer(null);
  assert.equal(trustedHtml('<i>y</i>'), '<i>y</i>');
});

test('with Trusted Types one policy named drishti-elements is made, once, and its output is what the sink gets', () => {
  const made = [];
  globalThis.trustedTypes = { createPolicy: (name, rules) => { made.push(name); return { createHTML: (s) => ({ trusted: rules.createHTML(s) }) }; } };
  try {
    assert.deepEqual(trustedHtml('<b>1</b>', 'toast'), { trusted: '<b>1</b>' });
    assert.deepEqual(trustedHtml('<b>2</b>', 'toast'), { trusted: '<b>2</b>' });
    assert.deepEqual(made, [TRUSTED_POLICY]);
  } finally { delete globalThis.trustedTypes; }
});
