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
/* The code editor's languages without a page: the JSON mode's tokens, a host's language added with registerMode (and a built-in name refused),
   completion by a JSON Schema at three cursor paths (property names with the schema's description, enum values after a colon, an array's
   items), and lint with line numbers (parse error, type, required, enum, additionalProperties: false, a local $ref, a remote $ref never read). */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as I from '../../elements/drishti-inputs-code/src/drishti_index.js';

const SCHEMA = { type: 'object', required: ['name'], additionalProperties: false, properties: {
  name: { type: 'string', description: 'What it is called' }, mode: { enum: ['fast', 'safe'], description: 'How it runs' }, count: { type: 'integer' },
  tags: { type: 'array', items: { enum: ['a', 'b'] } }, nested: { $ref: '#/$defs/nested' }, far: { $ref: 'https://example.invalid/x.json' } },
  $defs: { nested: { type: 'object', properties: { limit: { type: 'number', description: 'A limit' }, unit: { enum: ['ms', 's'] } } } } };
const styles = (text) => I.tokens('json', text)[0].filter((t) => t.style).map((t) => [t.text, t.style]);

test('json is a built-in language and its tokens are property, string, number, atom, bracket and error', () => {
  assert.ok(I.modes().json && I.MODES.json);
  assert.deepEqual(styles('{"a": [1, -2.5e3, true, null, "s"], x}'), [['{', 'bracket'], ['"a"', 'property'], ['[', 'bracket'], ['1', 'number'], ['-2.5e3', 'number'], ['true', 'atom'], ['null', 'atom'],
    ['"s"', 'string'], [']', 'bracket'], ['x', 'error'], ['}', 'bracket']]);
});

test('registerMode adds a host language beside the built-ins; tokens read it; a built-in name is refused; the language can be taken away', () => {
  const policy = () => ({ startState: () => ({}), token: (s) => { if (s.eatSpace()) { return null; } if (s.match(/^(permit|forbid|when|unless)\b/)) { return 'keyword'; } if (s.match('//')) { s.skipToEnd(); return 'comment'; } s.next(); return null; } });
  const off = I.registerMode('policy', { cm: 'host-policy', ours: policy, label: 'Policy' });
  assert.equal(I.modes().policy.label, 'Policy');
  assert.equal(I.MODES.policy, undefined, 'the built-in table is frozen and unchanged');
  assert.deepEqual(I.tokens('policy', 'permit x // note')[0].filter((t) => t.style).map((t) => [t.text, t.style]), [['permit', 'keyword'], ['// note', 'comment']]);
  assert.throws(() => I.registerMode('yaml', { cm: 'x', ours: policy }), /built-in/);
  assert.throws(() => I.registerMode('json', { cm: 'x', ours: policy }), /built-in/);
  assert.throws(() => I.registerMode('Bad Name', { cm: 'x', ours: policy }), /language name/);
  assert.throws(() => I.registerMode('nothing', { cm: 'x' }), /needs/);
  off();
  assert.equal(I.modes().policy, undefined);
  assert.throws(() => { Object.assign(I.MODES, { more: 1 }); I.MODES.more.x; }, TypeError);
});

const at = (text) => I.jsonComplete(SCHEMA, text, text.length);

test('completion offers the property names valid at the cursor path, with the description, and not those already there', () => {
  const root = at('{\n  "name": "x",\n  "');
  assert.deepEqual(root.map((e) => e.name), ['mode', 'count', 'tags', 'nested', 'far']);
  assert.equal(root.find((e) => e.name === 'mode').description, 'How it runs');
  const typed = at('{"na');
  assert.deepEqual(typed.map((e) => e.name), ['name']);
  assert.equal(typed[0].insert, 'name"'); assert.equal(typed[0].from, 2); assert.equal(typed[0].to, 4);   // replaces the typed part, closes the quote
  const nested = at('{"nested": {"');
  assert.deepEqual(nested.map((e) => e.name), ['limit', 'unit']);                            // through a local $ref
  assert.equal(nested[0].description, 'A limit');
  assert.deepEqual(at('{"far": {"'), []);                                                    // a remote $ref is not followed
});

test('completion offers the enum values after a colon, quoted when the cursor is not already in a string, and an array\'s items', () => {
  assert.deepEqual(at('{"mode": ').map((e) => [e.name, e.insert]), [['fast', '"fast"'], ['safe', '"safe"']]);
  assert.deepEqual(at('{"mode": "sa').map((e) => [e.name, e.insert]), [['safe', 'safe"']]);
  assert.deepEqual(at('{"nested": {"unit": "').map((e) => e.name), ['ms', 's']);
  assert.deepEqual(at('{"tags": ["a", ').map((e) => e.name), ['a', 'b']);
  assert.deepEqual(at('{"count": '), []);                                                    // no enum there
  assert.deepEqual(I.jsonComplete(null, '{"', 2), []);
});

test('lint: a parse error says where; then type, required, enum and additionalProperties: false, each with its line', () => {
  const bad = I.jsonLint(SCHEMA, '{\n  "name": "x",\n  "mode": "slow",\n  "count": 1.5,\n  "extra": 1,\n  "nested": { "limit": "big" }\n}');
  assert.deepEqual(bad.map((p) => [p.line, p.message]), [[3, 'mode must be one of "fast", "safe"'], [4, 'count must be integer, not number'], [5, '"extra" is not allowed in the root'], [6, 'nested.limit must be number, not string']]);
  assert.ok(bad.every((p) => p.severity === 'error' && p.to > p.from));
  assert.deepEqual(I.jsonLint(SCHEMA, '{\n  "mode": "fast"\n}').map((p) => [p.line, p.message]), [[1, 'the root needs "name"']]);
  const parse = I.jsonLint(SCHEMA, '{\n  "name": "x",\n  "count": \n}');
  assert.equal(parse.length, 1); assert.equal(parse[0].line, 4);
  assert.match(I.jsonLint(null, '{"a": 1,}')[0].message, /property name/);
  assert.deepEqual(I.jsonLint(SCHEMA, ''), []); assert.deepEqual(I.jsonLint(SCHEMA, '  \n '), []);
  assert.deepEqual(I.jsonLint(SCHEMA, '{"name": "ok", "tags": ["a"], "nested": {"unit": "ms"}, "far": 1}'), []);
  assert.equal(I.jsonLint(SCHEMA, '{"name": "x", "tags": ["a", "z"]}')[0].message, 'tags[1] must be one of "a", "b"');
});
