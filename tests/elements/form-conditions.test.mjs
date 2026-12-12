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
/* L15: a field's `when` is checked for its shape when the schema is read. An unknown test, a field that is not in the form, a missing field
   name or a list that is not a list is said by field and reason, and the field stays shown (never silently hidden). */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as I from '../../elements/drishti-inputs-forms/src/drishti_index.js';

const schema = (extra) => ({ type: 'object', properties: Object.assign({
  kind: { type: 'string', title: 'Kind', enum: ['a', 'b'] },
  rate: { type: 'number', title: 'Rate', when: { field: 'kind', equals: 'a' } },
  legs: { type: 'array', title: 'Legs', items: { type: 'object', properties: { pay: { type: 'string' }, fixed: { type: 'number', title: 'Fixed', when: { field: 'pay', equals: 'FIXED' } } } } },
  detail: { type: 'object', title: 'Detail', properties: { on: { type: 'boolean' }, note: { type: 'string', when: { field: '/kind', equals: 'b' } } } } }, extra) });

test('a well-formed schema has no problems, in objects, array items and with absolute fields', () => {
  assert.deepEqual(I.conditionProblems(schema({})), []);
  assert.deepEqual(I.conditionProblems(schema({ x: { type: 'string', when: { all: [{ field: 'kind', in: ['a'] }, { not: { field: 'rate', empty: true } }, { any: [{ field: 'detail.on', truthy: true }] }] } } })), []);
  assert.deepEqual(I.conditionProblems({ type: 'object', properties: { a: { type: 'string' } } }), []);
});

test('an unknown test, a field not in the form, a missing field name and a bad list each say which field and why', () => {
  const p = I.conditionProblems(schema({
    one: { type: 'string', title: 'One', when: { field: 'kind', equal: 'a' } },
    two: { type: 'string', title: 'Two', when: { field: 'nothing', equals: 1 } },
    three: { type: 'string', title: 'Three', when: { equals: 1 } },
    four: { type: 'string', title: 'Four', when: { all: { field: 'kind', equals: 'a' } } },
    five: { type: 'string', title: 'Five', when: 'kind' },
    six: { type: 'string', title: 'Six', when: { not: { field: 'kind', gte: 1, bogus: 1 } } }
  }));
  const by = (path) => p.filter((x) => x.path === path).map((x) => x.message);
  assert.match(by('one')[0], /^One: its "when" has no known test \("equal" is not one\)/);
  assert.deepEqual(by('two'), ['Two: its "when" looks at "nothing", which is not a field of this form']);
  assert.ok(by('three').some((m) => /names no field/.test(m)));
  assert.deepEqual(by('four'), ['Four: "all" in its "when" must be a list of conditions']);
  assert.deepEqual(by('five'), ['Five: its "when" must be an object such as {field, equal}'.replace('{field, equal}', '{field, equals}')]);
  assert.deepEqual(by('six'), [], 'a known test beside an unknown key reads fine');
  assert.equal(I.conditionProblems(schema({ one: { type: 'string', when: { field: 'kind', equal: 'a' } } }))[0].field, 'One');
});

test('a field inside an array item or an object is checked against its own siblings', () => {
  const p = I.conditionProblems({ type: 'object', properties: { legs: { type: 'array', items: { type: 'object', properties: { pay: { type: 'string' }, rate: { type: 'number', title: 'Rate', when: { field: 'paay', equals: 1 } } } } },
    d: { type: 'object', properties: { x: { type: 'string', title: 'X', when: { field: 'y', equals: 1 } } } } } });
  assert.deepEqual(p.map((x) => x.path), ['legs[].rate', 'd.x']);
});

test('a condition that cannot be read never hides its field', () => {
  assert.equal(I.conditionHolds({ field: 'kind', equal: 'a' }, { kind: 'z' }, 'rate'), true);
  assert.equal(I.conditionHolds({ equals: 1 }, {}, 'rate'), true);
  assert.equal(I.conditionHolds({ field: 'kind', equals: 'a' }, { kind: 'z' }, 'rate'), false, 'a readable one still hides');
});

test('ELM-003: a restricted value is left out of the submitted value and of the changes, and is not validated', () => {
  const sc = { type: 'object', properties: { name: { type: 'string', title: 'Name', required: true }, salary: { type: 'number', title: 'Salary' }, city: { type: 'string', title: 'City' } }, required: ['name', 'salary'] };
  const masked = { $masked: true, reason: 'hr' };
  const values = { name: 'A', salary: masked, city: 'X' };
  assert.deepEqual(I.visibleValue(sc, values), { name: 'A', city: 'X' });
  assert.equal(I.validate(sc, values).ok, true, 'a required restricted value is not the person\'s to fix');
  assert.deepEqual(I.changes({ name: 'A', salary: masked, city: 'X' }, { name: 'B', salary: masked, city: 'X' }), [{ path: 'name', old: 'A', value: 'B' }]);
  assert.deepEqual(I.changes({ salary: 5 }, { salary: masked }), [], 'a restricted value on either side is no change');
  assert.equal(I.validate(sc, { name: '', salary: 1 }).ok, false, 'an ordinary required value still is');
});
