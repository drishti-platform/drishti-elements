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
/* Grid parity E37: the grid's words (said through the words hook keyed by the English text; English unchanged; a locale; the pseudo-language; the word table equal to
   the labels in the sources), and direction (the option, the page's dir, the language; RTL mirrors the pins and the scroll). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setLanguage, defineWords } from '../../elements/drishti-kernel/src/drishti_index.js';
import { tr, trItem, directionOf } from '../../elements/drishti-grid-view/src/drishti_grid-words.js';
import * as W from '../../elements/drishti-grid-words/src/drishti_index.js';

const SRC = ['drishti_grid-ui.js', 'drishti_grid-actions.js', 'drishti_grid-wells-menus.js'].map((f) => readFileSync(new URL('../../elements/drishti-grid-view/src/' + f, import.meta.url), 'utf8')).join('\n');

test('English is untouched; a locale says its labels; a label it lacks stays English', () => {
  setLanguage('en');
  assert.equal(tr('Sort ascending'), 'Sort ascending');
  W.use('fr');
  assert.equal(tr('Sort ascending'), 'Tri croissant');
  assert.equal(tr('Pin the totals on the right'), 'Pin the totals on the right');
  const it = trItem({ id: 'x', label: 'Hide this column', why: 'This cell cannot be edited', run: () => 1, input: { placeholder: 'Find' } });
  assert.equal(it.label, 'Masquer cette colonne'); assert.equal(it.id, 'x'); assert.equal(typeof it.run, 'function');
  assert.deepEqual(trItem({ sep: true }), { sep: true });
  setLanguage('en');
});

test('the pseudo-language marks every label, keeps {places}, and is a third longer', () => {
  assert.equal(W.pseudo('Sort {n} rows').includes('{n}'), true);
  const p = W.pseudo('Sort ascending');
  assert.ok(p.startsWith('[!! ') && p.endsWith(' !!]') && p.length > 'Sort ascending'.length * 1.3);
  W.use('pseudo');
  assert.notEqual(tr('Print'), 'Print'); assert.ok(tr('Print').includes('Þ'));
  setLanguage('en');
});

test('the word table holds every fixed label in the grid sources, and the sample locales use only its keys', () => {
  const have = new Set(W.WORD_TABLE);
  const re = /(?:label|heading|note|why|placeholder): '((?:[^'\\\n]|\\.)*)'|(?:say|v\.say)\(\s*'((?:[^'\\\n]|\\.)*)'/g;
  const missing = [];
  let m;
  while ((m = re.exec(SRC))) { const t = (m[1] !== undefined ? m[1] : m[2]).replace(/\\'/g, "'"); if (t.length > 2 && /[A-Za-z]{3}/.test(t) && !have.has(t)) { missing.push(t); } }
  assert.deepEqual(missing, [], 'add these to drishti_word-table.js');
  const keys = new Set(W.WORD_KEYS);
  Object.keys(W.FR).concat(Object.keys(W.AR)).forEach((k) => assert.ok(keys.has(k), k));
});

test('direction: the option wins; auto follows the nearest dir, the page, then the language', () => {
  const el = (attrs, parent) => ({ closest: (s) => (attrs.dir ? { getAttribute: () => attrs.dir } : parent), ownerDocument: { documentElement: { getAttribute: () => attrs.page || null } } });
  setLanguage('en');
  assert.equal(directionOf(el({}), 'rtl'), 'rtl');
  assert.equal(directionOf(el({ dir: 'rtl' }), 'ltr'), 'ltr');
  assert.equal(directionOf(el({ dir: 'rtl' })), 'rtl');
  assert.equal(directionOf(el({ page: 'rtl' })), 'rtl');
  assert.equal(directionOf(el({})), 'ltr');
  setLanguage('ar'); assert.equal(directionOf(el({})), 'rtl'); assert.equal(directionOf(el({ page: 'ltr' })), 'ltr');
  setLanguage('en');
});
