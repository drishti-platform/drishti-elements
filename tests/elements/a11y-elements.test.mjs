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
/* The drawn tabs, split panes and sections through the keyboard and name checks (tools/elements/a11y), and their arrow keys walked. Words and
   structure only: what needs layout or styles is the browser tests'. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { El, makeDoc, keyEvent } from '../support/fake_dom.mjs';
import { itemsOf, keyboardProblems, walkProblems } from '../../tools/elements/a11y/drishti_a11y-keyboard.js';
import { SplitPane, Tabs } from '../../elements/drishti-inputs-core/src/drishti_index.js';
import { Accordion } from '../../elements/drishti-inputs-more/src/drishti_index.js';

El.prototype.getBoundingClientRect = () => ({ width: 400, height: 200, top: 0, left: 0 });   // this document has no layout; the panes only need a size

function page() {
  const doc = makeDoc();
  doc.defaultView = { CustomEvent: class { constructor(t, i) { this.type = t; this.detail = i && i.detail; } }, addEventListener() {}, removeEventListener() {}, getComputedStyle: () => ({ direction: 'ltr' }) };
  const host = doc.body.appendChild(doc.createElement('div'));
  host.dispatchEvent = () => true;
  host.append = (...c) => c.forEach((x) => host.appendChild(x));
  return { doc, host };
}
const press = (doc) => (el, key) => { el.dispatch('keydown', keyEvent(key, { target: el })); };
const sections = [{ id: 'a', label: 'Alpha', content: 'first' }, { id: 'b', label: 'Beta', content: 'second' }, { id: 'c', label: 'Gamma', content: 'third' }];

test('tabs: one tab stop, names and references, the arrows visit every tab', async () => {
  const { doc, host } = page();
  new Tabs(host, { tabs: sections, label: 'Views' });
  assert.deepEqual(keyboardProblems(host), []);
  const items = () => itemsOf(host.querySelector('[role="tablist"]'));
  items()[0].focus();
  assert.deepEqual(await walkProblems({ items, focused: () => doc.activeElement, press: press(doc), key: 'ArrowRight' }), []);
  assert.deepEqual(keyboardProblems(host), [], 'and after moving');
});

test('closable tabs: the x is no control of its own, Delete is said and closes, and the focus stays on the tabs', () => {
  const { doc, host } = page();
  const closed = [];
  const tabs = new Tabs(host, { tabs: sections.map((s) => ({ ...s, closable: true })), label: 'Views' });
  tabs.on('close', (d) => closed.push(d.value));
  assert.deepEqual(keyboardProblems(host), []);
  const items = () => itemsOf(host.querySelector('[role="tablist"]'));
  assert.equal(host.querySelectorAll('[role="button"]').length, 0);
  assert.equal(items()[0].getAttribute('aria-keyshortcuts'), 'Delete');
  assert.equal(doc.getElementById(items()[0].getAttribute('aria-describedby')).textContent, 'Press Delete to close');
  items()[0].focus();
  press(doc)(doc.activeElement, 'ArrowRight');
  press(doc)(doc.activeElement, 'Delete');
  assert.deepEqual(closed, ['b']);
  assert.equal(doc.activeElement, items()[1]);
  assert.equal(tabs.getValue(), 'c');
  assert.deepEqual(keyboardProblems(host), []);
});

test('sections: every heading is a button with its panel, the arrows visit each', async () => {
  const { doc, host } = page();
  new Accordion(host, { sections, label: 'Parts', value: ['b'] });
  assert.deepEqual(keyboardProblems(host), []);
  const items = () => host.querySelectorAll('button');
  items()[0].focus();
  assert.deepEqual(await walkProblems({ items, focused: () => doc.activeElement, press: press(doc), key: 'ArrowDown' }), []);
});

test('split panes: each separator can be reached and is named', () => {
  const { host } = page();
  new SplitPane(host, { panes: [{ id: 'list', label: 'List', content: 'x' }, { id: 'detail', label: 'Detail', content: 'y' }], label: 'Workspace' });
  assert.deepEqual(keyboardProblems(host), []);
  assert.equal(host.querySelectorAll('[role="separator"]').length, 1);
});
