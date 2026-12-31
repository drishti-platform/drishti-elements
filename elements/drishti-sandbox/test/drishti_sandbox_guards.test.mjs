/*
 * Drishti Elements
 *
 * Copyright (c) 2026 Ashutosh Sinha.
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
/* Guards of drishti-sandbox: the four contract files are byte-for-byte copies of contract 1.0 (a drift fails, contract section 11); the
   manifest the server checks is current; the frame sheet's token copies still equal the Elements theme tokens; the vocabulary's 30
   classes each have a rule in the frame sheet and the sheet styles no other class. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { manifest } from '../tools/drishti_sandbox_manifest.mjs';

const HERE = new URL('..', import.meta.url);
const read = (p) => readFileSync(new URL(p, HERE), 'utf8');
/** Contract 1.0 (plans of gate L3C, 2026-12-29): the SHA-256 of each machine file. A change here is a contract change (Fable). ONE pin in three
    repositories (S15 review 5.3): the vocabulary is the byte copy of drishti-rachana spec/1/l3-contract/render-vocabulary-1.json, the hash of
    RenderVocabulary.SHA256 and of the server's genui-l3-contract copy. */
const CONTRACT_1_0 = {
  'contract/drishti_render-vocabulary-1.json': '7bb7da52743f97de357865c88ae663f42fb370e771289e5294488db9f030810d',
  'contract/drishti_messages-1.schema.json': '134a79769372b748db1bbff27be803bde6811fb163e6821cd39bb297ff2c057f',
  'contract/drishti_declaration-1.schema.json': '27fdc9e43a1c8b3e085c8bbbfcfa7475991e09dbc2002842681c29065e8cb6d7',
  'contract/drishti_http-1.schema.json': '1e828a5651b3588ca5c2047c0be16cbdc6afda077056fa24f14360045902eb4b',
};

test('the contract files are the frozen copies of contract 1.0', () => {
  for (const [p, sha] of Object.entries(CONTRACT_1_0)) {
    assert.equal(createHash('sha256').update(readFileSync(new URL(p, HERE))).digest('hex'), sha, p + ' drifted from contract 1.0');
  }
});

test('the manifest of the frame files is current (tools/drishti_sandbox_manifest.mjs)', () => {
  assert.equal(read('drishti_sandbox_manifest.json'), manifest());
});

test('the frame sheet\'s token copies equal the Elements theme tokens (default theme, and Parchment for a light system)', () => {
  const tokens = readFileSync(new URL('../../css/drishti_tokens.css', HERE), 'utf8');
  const block = (text, start) => { const i = text.indexOf(start); assert.ok(i >= 0, start); return text.slice(i, text.indexOf('}', i)); };
  const values = (text) => Object.fromEntries([...text.matchAll(/(--d-[a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
  const sheet = read('frame/drishti_sandbox_frame.css');
  const dark = values(block(sheet, ':root {')), light = values(block(sheet, '@media (prefers-color-scheme: light) {\n  :root {'));
  const terminal = values(block(tokens, ':root[data-theme="terminal"] {')), parchment = values(block(tokens, ':root[data-theme="light"] {'));
  assert.ok(Object.keys(dark).length >= 18 && Object.keys(light).length >= 15);
  const shared = values(tokens);                     // the theme-free steps (--d-radius-<n>) are defined once, outside the theme blocks
  for (const [k, v] of Object.entries(dark)) { assert.equal(v, /^--d-radius-\d/.test(k) ? shared[k] : terminal[k], 'default theme ' + k); }
  for (const [k, v] of Object.entries(light)) { assert.equal(v, parchment[k], 'Parchment ' + k); }
});

test('every class of the vocabulary has a rule in the frame sheet, and the sheet styles no other class', () => {
  const V = JSON.parse(read('contract/drishti_render-vocabulary-1.json'));
  const styled = new Set([...read('frame/drishti_sandbox_frame.css').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\.([a-z][a-z0-9-]*)/g)].map((m) => m[1]));
  assert.deepEqual([...styled].filter((c) => !V.classes.includes(c)), []);
  assert.deepEqual(V.classes.filter((c) => !styled.has(c)), []);
  assert.equal(V.classes.length, 30);
});
