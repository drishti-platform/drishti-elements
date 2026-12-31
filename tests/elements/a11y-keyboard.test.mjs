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
/* The keyboard and name checks (tools/elements/a11y) on small documents, one rule at a time, and on the drawn tabs, panes and sections. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDoc } from '../support/fake_dom.mjs';
import { itemsOf, keyboardProblems, walkProblems } from '../../tools/elements/a11y/drishti_a11y-keyboard.js';

const doc = makeDoc();
const h = (tag, attrs, ...children) => {
  const el = doc.createElement(tag);
  Object.entries(attrs || {}).forEach(([k, v]) => el.setAttribute(k, v));
  children.forEach((c) => (typeof c === 'string' ? (el.textContent = c) : el.appendChild(c)));
  return el;
};
const rules = (root) => keyboardProblems(root).map((p) => p.split(':')[0]);
const tabs = (a, b) => h('div', { role: 'tablist' }, h('button', { role: 'tab', 'aria-selected': 'true', tabindex: a }, 'One'),
  h('button', { role: 'tab', 'aria-selected': 'false', tabindex: b }, 'Two'));

test('a plain page of controls has no problem', () => {
  const root = h('div', {}, h('button', {}, 'Save'), h('label', { for: 'n' }, 'Name'), h('input', { id: 'n' }), h('label', {}, 'Note', h('textarea', {})), tabs('0', '-1'));
  assert.deepEqual(keyboardProblems(root), []);
});

test('tab order, reach and name', () => {
  assert.deepEqual(rules(h('div', {}, h('button', { tabindex: '2' }, 'Go'))), ['tab-order']);
  assert.deepEqual(rules(h('div', {}, h('span', { role: 'button' }, 'Go'))), ['reach']);
  assert.deepEqual(rules(h('div', {}, h('button', {}), h('input', {}))), ['name', 'name']);
  assert.deepEqual(keyboardProblems(h('div', {}, h('button', { 'aria-label': 'Close' }), h('input', { title: 'Filter' }))), []);
  assert.deepEqual(keyboardProblems(h('div', {}, h('b', { id: 'w' }, 'Words'), h('button', { 'aria-labelledby': 'w' }))), []);
});

test('a stop of the keyboard is not a picture', () => {
  assert.deepEqual(rules(h('div', {}, h('div', { role: 'img', tabindex: '0', 'aria-label': 'Share' }))), ['role']);
});

test('hidden from assistive technology, a control in a control, a reference to nothing', () => {
  assert.deepEqual(rules(h('div', { 'aria-hidden': 'true' }, h('button', {}, 'Go'))), ['hidden-focus']);
  assert.deepEqual(rules(h('div', {}, h('button', {}, 'Tab', h('span', { role: 'button', tabindex: '-1' }, 'x')))), ['nested']);
  assert.deepEqual(rules(h('div', {}, h('button', { 'aria-controls': 'gone' }, 'Go'))), ['idref']);
  assert.deepEqual(keyboardProblems(h('div', {}, h('button', { 'aria-controls': 'later', 'aria-expanded': 'false' }, 'More'))), []);
});

test('a mark hidden from assistive technology names nothing', () => {
  assert.deepEqual(rules(h('div', {}, h('button', {}, h('span', { 'aria-hidden': 'true' }, '×')))), ['name']);
  assert.deepEqual(keyboardProblems(h('div', {}, h('button', {}, h('span', {}, 'History'), h('span', { 'aria-hidden': 'true' }, '×')))), []);
});

test('what is not drawn is not read', () => {
  assert.deepEqual(keyboardProblems(h('div', {}, h('div', { hidden: '' }, h('button', {}, '')))), []);
});

test('a composite is one tab stop, the selected tab', () => {
  assert.deepEqual(rules(tabs('0', '0')), ['roving']);
  assert.deepEqual(rules(tabs('-1', '-1')), ['roving']);
  assert.match(keyboardProblems(tabs('-1', '0'))[0], /not the selected tab/);
  assert.deepEqual(rules(h('div', { role: 'listbox', tabindex: '0', 'aria-activedescendant': 'o1', 'aria-label': 'Books' }, h('div', { role: 'option', id: 'o1' }, 'A'))), []);
  assert.deepEqual(rules(h('div', {}, h('div', { role: 'tablist' }, h('button', { role: 'tab' }, 'One')))), ['selected']);
});

test('the arrow walk finds an item the key never reaches', async () => {
  const list = tabs('0', '-1'), items = () => itemsOf(list);
  let at = items()[0];
  const focused = () => at;
  const wraps = (el) => { at = items()[(items().indexOf(el) + 1) % items().length]; };
  assert.deepEqual(await walkProblems({ items, focused, press: wraps, key: 'ArrowRight' }), []);
  at = items()[0];
  const stuck = await walkProblems({ items, focused, press: () => {}, key: 'ArrowRight' });
  assert.equal(stuck.length, 1);
  assert.match(stuck[0], /never reaches it/);
});
