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
// The rules editor's data side (drishti-designer-rules): a new rule of each kind, a change of kind, what a rule keeps, what is wrong with one, the moves; and the
// Format pane's field for x-control rules and conditional (the editor's widget, a list in and out, no JSON text), over a family shaped like Rachana's.
import test from 'node:test';
import { changeKind, contrastInk, kindWord, rowProblem } from '../../elements/drishti-designer-rules/src/drishti_rules-model.js';
import assert from 'node:assert/strict';
import * as RPublic from '../../elements/drishti-designer-rules/src/drishti_index.js';
import * as K from '../../elements/drishti-designer/src/drishti_index.js';
const R = { ...RPublic, contrastInk, kindWord, changeKind, rowProblem };

const ENV = { measures: ['MTM', 'Notional'], fields: ['DESK', 'CCY'], bad: '#b3261e', good: '#1b873f' };

test('a new rule of each kind is the shape the format schema holds', () => {
  assert.deepEqual(R.defaultRule('rule', ENV), { type: 'rule', apply: 'MTM', op: 'lt', value: 0, colour: '#b3261e' });
  assert.deepEqual(R.defaultRule('gradient', ENV), { type: 'gradient', apply: 'MTM', min: '#b3261e', mid: '#ffffff', max: '#1b873f' });
  assert.deepEqual(R.defaultRule('icons', ENV), { type: 'icons', apply: 'MTM', icons: 'arrows', thresholds: [0, 1000000] });
  assert.deepEqual(R.defaultRule('values', ENV), { type: 'values', apply: 'DESK', colours: {} });
  assert.equal(R.defaultRule('rule').apply, '', 'no measures offered: a name is typed');
  assert.deepEqual(R.defaultRow(ENV), { measure: 'MTM', op: 'lt', value: 0, colour: '#b3261e' });
});

test('a change of kind keeps what is coloured when the new kind can colour it', () => {
  assert.equal(R.changeKind({ type: 'rule', apply: 'Notional' }, 'gradient', ENV).apply, 'Notional');
  assert.equal(R.changeKind({ type: 'rule', apply: 'Notional' }, 'values', ENV).apply, 'DESK', 'a colour per value colours a field, not a measure');
  assert.equal(R.changeKind({ type: 'values', apply: 'CCY' }, 'icons', ENV).apply, 'MTM');
  assert.equal(R.changeKind({ type: 'rule', apply: 'X' }, 'icons', {}).apply, 'X', 'nothing offered: kept');
});

test('a rule keeps only the keys it says; a list that is not a list is left alone', () => {
  assert.deepEqual(R.tidy({ type: 'rule', apply: 'MTM', on: '', background: undefined, value: 0 }), { type: 'rule', apply: 'MTM', value: 0 });
  assert.deepEqual(R.tidyAll([{ a: 1, b: '' }, 'x']), [{ a: 1 }, 'x']);
  assert.equal(R.tidyAll('text'), 'text');
});

test('what is wrong with a rule is said in words', () => {
  assert.equal(R.ruleProblem(R.defaultRule('gradient', ENV)), '');
  assert.match(R.ruleProblem({ type: 'rule', apply: 'MTM', op: 'between', value: 5, colour: '#000000' }), /upper value of between/);
  assert.match(R.ruleProblem({ type: 'rule', apply: 'MTM', op: 'between', value: 5, to: 1, colour: '#000000' }), /below the lower/);
  assert.match(R.ruleProblem({ type: 'rule', apply: 'MTM', op: 'lt', value: 5 }), /text colour or a background/);
  assert.match(R.ruleProblem({ type: 'rule', apply: '', op: 'lt', value: 5, colour: '#000000' }), /what it colours/);
  assert.match(R.ruleProblem({ type: 'gradient', apply: 'MTM', min: '#000000' }), /lowest and a highest/);
  assert.match(R.ruleProblem({ type: 'gradient', apply: 'MTM', min: '#000000', max: '#ffffff', minValue: 5, maxValue: 1 }), /highest value must be above/);
  assert.match(R.ruleProblem({ type: 'icons', apply: 'MTM', thresholds: [5, 1] }), /second number is below/);
  assert.match(R.ruleProblem({ type: 'icons', apply: 'MTM', thresholds: [] }), /number the icons turn at/);
  assert.match(R.ruleProblem({ type: 'sparkle', apply: 'MTM' }), /not one the editor knows/);
  assert.equal(R.ruleProblem({ type: 'values', apply: 'DESK', colours: {} }), '', 'a colour per value with none yet is allowed');
  assert.match(R.listProblem([R.defaultRule('rule', ENV), { type: 'icons', apply: 'MTM' }]), /^Rule 2: /);
  assert.equal(R.rowProblem({ measure: 'MTM', op: 'lt', value: 0 }), '');
  assert.match(R.rowProblem({ measure: 'MTM', op: 'between', value: 0 }), /comparison/);
});

test('words and moves', () => {
  assert.equal(R.describe({ type: 'rule', apply: 'MTM', op: 'le', value: 5 }), 'MTM: ≤ 5');
  assert.equal(R.describe({ type: 'rule', apply: 'MTM', on: 'PnL', op: 'between', value: 1, to: 9 }), 'MTM: when PnL between 1 and 9');
  assert.equal(R.describe({ type: 'icons', apply: 'MTM', icons: 'traffic', thresholds: [0, 5] }), 'MTM: icons, traffic at 0 and 5');
  assert.equal(R.describe({ measure: 'MTM', op: 'gt', value: 3 }), 'MTM > 3');
  assert.equal(R.kindWord('gradient'), 'Colour scale');
  assert.deepEqual(R.move([1, 2, 3], 0, 2), [2, 3, 1]);
  const same = [1, 2]; assert.equal(R.move(same, 0, 5), same);
});

const FAMILY = {
  types: ['table', 'matrix'], order: ['Conditional formatting'],
  properties: {
    legacyConditional: { type: 'array', items: { type: 'object' }, 'x-control': 'conditional', 'x-label': 'Conditional colours (short form)', 'x-group': 'Conditional formatting' },
    dataBars: { type: 'array', items: { type: 'string' }, 'x-control': 'measures', 'x-label': 'Data bars', 'x-group': 'Conditional formatting' },
    rules: { type: 'array', items: { type: 'object' }, 'x-control': 'rules', 'x-label': 'Conditional formatting', 'x-hint': 'Colour a measure.', 'x-group': 'Conditional formatting' }
  }
};

test('the Format pane draws x-control rules and conditional with the rules editor, a list in and a list out', () => {
  const [sec] = K.formatSections(FAMILY, 'matrix', { measures: ['MTM'], fields: ['DESK'] });
  const rules = sec.schema.properties.rules, short = sec.schema.properties.legacyConditional;
  assert.equal(rules.widget, 'drishti-rules');
  assert.equal(rules.options.control, 'rules');
  assert.deepEqual(rules.options.measures, ['MTM']);
  assert.deepEqual(rules.options.fields, ['DESK']);
  assert.equal(short.options.control, 'conditional');
  assert.equal(rules.description, 'Colour a measure.');
  assert.deepEqual(sec.json, ['dataBars'], 'the rules are not held as JSON text');
  assert.equal(sec.schema.properties.dataBars.widget, 'code', 'a control the editor does not draw is as before');
  const list = [{ type: 'gradient', apply: 'MTM', min: '#b3261e', max: '#1b873f' }];
  assert.deepEqual(K.formatValues({ rules: list }, sec), { rules: list });
  assert.deepEqual(K.formatChange(sec, 'rules', list, { rules: list }), { key: 'rules', value: list });
  assert.deepEqual(K.formatChange(sec, 'rules', [], { rules: [] }), { key: 'rules', value: undefined }, 'the last rule gone: the key goes');
  assert.deepEqual(K.formatSections(FAMILY, 'matrix')[0].schema.properties.rules.options.measures, [], 'no offer: a name is typed');
});

test('the short form is offered only for a Sutra that already has it, with a caption without release words', () => {
  const none = K.formatSections(FAMILY, 'matrix', { measures: ['MTM'], format: {} })[0].schema.properties;
  assert.equal(none.legacyConditional, undefined, 'none in the format: no section');
  assert.equal(none.rules.widget, 'drishti-rules');
  const has = K.formatSections(FAMILY, 'matrix', { format: { legacyConditional: [{ measure: 'MTM', op: 'lt', value: 0, colour: '#b3261e' }] } })[0].schema.properties.legacyConditional;
  assert.equal(has.options.control, 'conditional');
  assert.doesNotMatch(has.description, /2\.1|release/i);
  assert.ok(K.formatSections(FAMILY, 'matrix')[0].schema.properties.legacyConditional, 'no format given (the keys of a type): the key is listed');
});

test('contrastInk picks dark or white by contrast against the fill', () => {
  const ratio = (a, b) => { const l = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0); const x = l(a), y = l(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  ['#ffffff', '#ffd54f', '#1565c0', '#b3261e', '#000000', '#1b873f', '#e0e0e0', '#808080'].forEach((f) => assert.ok(ratio(f, R.contrastInk(f)) >= 4.5, f));
  assert.equal(R.contrastInk('#ffffff'), '#0d0d0d');
  assert.equal(R.contrastInk('#000000'), '#ffffff');
  assert.equal(R.contrastInk('red'), '');
});

test('the editor is named by the panel and the key, so a pane drawn again keeps the open card', () => {
  const o = K.formatSections(FAMILY, 'matrix', { stateKey: 'panels[0]' })[0].schema.properties.rules.options;
  assert.equal(o.stateKey, 'panels[0]/rules');
  assert.equal(K.formatSections(FAMILY, 'matrix')[0].schema.properties.rules.options.stateKey, '');
});
