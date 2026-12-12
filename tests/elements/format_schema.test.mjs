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
// The Format pane generated from a format schema: sections in the family's order, each property by its type, the keys the visual's type does not use left out,
// and a form change read back as the key and value to write (an empty field removes its key).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../../elements/drishti-designer/src/drishti_index.js';

const FAMILY = {
  types: ['bar', 'line'], order: ['Title', 'Axes', 'Colours'],
  properties: {
    subtitle: { type: 'string', maxLength: 200, 'x-label': 'Subtitle', 'x-group': 'Title' },
    titleSize: { type: 'integer', minimum: 10, maximum: 32, 'x-label': 'Title size (px)', 'x-group': 'Title' },
    stacked: { type: 'boolean', 'x-label': 'Stacked', 'x-group': 'Axes', 'x-types': ['bar'], 'x-hook': 'format-stacked' },
    period: { type: 'string', enum: ['auto', 'day', 'month'], 'x-label': 'Period', 'x-hint': 'Of a date axis.', 'x-group': 'Axes' },
    valueAxis: { type: 'object', 'x-label': 'Value axis', 'x-group': 'Axes', properties: { min: { type: 'number', 'x-label': 'Minimum' }, log: { type: 'boolean', 'x-label': 'Logarithmic' } } },
    colour: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$', 'x-label': 'Colour', 'x-group': 'Colours' },
    seriesColours: { type: 'object', 'x-control': 'series-colours', 'x-label': 'Colour per series', 'x-group': 'Colours', additionalProperties: { type: 'string' } },
    legendish: { type: 'string', 'x-label': 'Elsewhere' },
    dataBars: { type: 'array', items: { type: 'string', enum: ['a', 'b'] }, 'x-label': 'Data bars', 'x-group': 'Colours' }
  }
};

test('sections follow the family order, then the rest; a property the type does not use is left out', () => {
  const bar = K.formatSections(FAMILY, 'bar'), line = K.formatSections(FAMILY, 'line');
  assert.deepEqual(bar.map((s) => s.id), ['Title', 'Axes', 'Colours', 'More']);
  assert.ok(bar[1].schema.properties.stacked && !line[1].schema.properties.stacked);
  assert.deepEqual(Object.keys(bar[0].schema.properties), ['subtitle', 'titleSize']);
});

test('each property by its type: checkbox, choice, range, group, code for a JSON object, a list of choices', () => {
  const [title, axes, colours] = K.formatSections(FAMILY, 'bar');
  assert.equal(title.schema.properties.titleSize.type, 'integer');
  assert.equal(title.schema.properties.titleSize.maximum, 32);
  assert.equal(title.schema.properties.subtitle.maxLength, 200);
  assert.equal(axes.schema.properties.stacked.type, 'boolean');
  assert.equal(axes.schema.properties.stacked.hook, 'format-stacked');
  assert.deepEqual(axes.schema.properties.period.enum, ['auto', 'day', 'month']);
  assert.equal(axes.schema.properties.period.description, 'Of a date axis.');
  assert.equal(axes.schema.properties.valueAxis.type, 'object');
  assert.deepEqual(Object.keys(axes.schema.properties.valueAxis.properties), ['min', 'log']);
  assert.equal(colours.schema.properties.colour.pattern, '^#[0-9a-fA-F]{6}$');
  assert.equal(colours.schema.properties.seriesColours.widget, 'code');
  assert.deepEqual(colours.json, ['seriesColours']);
  assert.equal(colours.schema.properties.dataBars.widget, 'checkboxes');
});

test('values go into the form (JSON keys as text) and a change comes back as the key and value to write', () => {
  const [, axes, colours] = K.formatSections(FAMILY, 'bar');
  assert.deepEqual(K.formatValues({ stacked: true, valueAxis: { min: 5 }, other: 1 }, axes), { stacked: true, valueAxis: { min: 5 } });
  assert.equal(K.formatValues({ seriesColours: { Revenue: '#112233' } }, colours).seriesColours, '{\n "Revenue": "#112233"\n}');
  assert.deepEqual(K.formatChange(axes, 'period', 'month', { period: 'month' }), { key: 'period', value: 'month' });
  assert.deepEqual(K.formatChange(axes, 'period', '', { period: '' }), { key: 'period', value: undefined }, 'an empty choice removes the key');
  assert.deepEqual(K.formatChange(axes, 'stacked', false, { stacked: false }), { key: 'stacked', value: false }, 'false is a value');
  assert.deepEqual(K.formatChange(axes, 'valueAxis.min', 7, { valueAxis: { min: 7, log: undefined } }), { key: 'valueAxis', value: { min: 7 } });
  assert.deepEqual(K.formatChange(axes, 'valueAxis.min', NaN, { valueAxis: { min: NaN } }), { key: 'valueAxis', value: undefined }, 'an object with every key removed goes');
  assert.deepEqual(K.formatChange(colours, 'seriesColours', '{"R":"#000000"}', {}), { key: 'seriesColours', value: { R: '#000000' } });
  assert.match(K.formatChange(colours, 'seriesColours', '{oops', {}).problem, /not valid JSON/);
  assert.match(K.formatChange(axes, 'nope', 1, {}).problem, /not a setting/);
});
