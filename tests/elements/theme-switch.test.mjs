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
/* The theme switch of drishti-kernel under Node (node --test): the one precedence rule (an explicit pick, the host's preference, this browser's
   pick, the host's default, the sheet's default), the one hook a host registers, the one event, the menu's marks. A tiny stand-in document. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseTheme, setTheme, onThemeSaved, startTheme, themes, DEFAULT_THEME } from '../../elements/drishti-kernel/src/drishti_theme.js';

function fakeDoc(attrs, stored) {
  const events = [], listeners = {}, store = Object.assign({}, stored);
  const buttons = themes().map((t) => { const cls = new Set(); return { name: t.name, cls, pressed: null,
    getAttribute: (k) => (k === 'data-theme-choice' ? t.name : null), setAttribute(k, v) { if (k === 'aria-pressed') { this.pressed = v; } },
    classList: { toggle: (c, on) => { on ? cls.add(c) : cls.delete(c); } }, closest: () => null }; });
  const a = Object.assign({}, attrs);
  const doc = { readyState: 'complete', events, store, buttons,
    documentElement: { getAttribute: (k) => (k in a ? a[k] : null), setAttribute: (k, v) => { a[k] = v; }, hasAttribute: (k) => k in a },
    defaultView: { localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } } },
    querySelectorAll: () => buttons, dispatchEvent: (e) => { events.push(e.detail); },
    addEventListener: (n, f) => { (listeners[n] = listeners[n] || []).push(f); }, listeners };
  return doc;
}

test('one rule: explicit pick, then the host preference, then this browser, then the host default, then the sheet default', () => {
  const doc = fakeDoc({ 'data-user-theme': 'blue', 'data-default-theme': 'green' }, { 'drishti.theme': 'wallstreet' });
  assert.equal(chooseTheme({ document: doc, explicit: 'simple' }), 'simple');
  assert.equal(chooseTheme({ document: doc }), 'blue');
  assert.equal(chooseTheme({ document: fakeDoc({ 'data-default-theme': 'green' }, { 'drishti.theme': 'wallstreet' }) }), 'wallstreet');
  assert.equal(chooseTheme({ document: fakeDoc({ 'data-default-theme': 'green' }, {}) }), 'green');
  assert.equal(chooseTheme({ document: fakeDoc({}, {}) }), DEFAULT_THEME);
  assert.equal(chooseTheme({ document: fakeDoc({ 'data-user-theme': 'nope' }, { 'drishti.theme': 'light' }) }), 'light');   // an unknown name is passed over
  assert.equal(chooseTheme({ document: doc, offered: ['green'] }), 'green');                                               // the first of the order that is offered
});

test('a pick sets data-theme and data-bs-theme, is kept in the browser, fires drishti:theme once and calls the host hook once', async () => {
  const doc = fakeDoc({ 'data-bs-theme': 'dark' }, {}), saved = [];
  onThemeSaved((n) => { saved.push(n); return Promise.reject(new Error('offline')); });   // a failing save never blocks the switch
  setTheme('simple', { document: doc });
  assert.equal(doc.documentElement.getAttribute('data-theme'), 'simple');
  assert.equal(doc.documentElement.getAttribute('data-bs-theme'), 'light');
  assert.equal(doc.store['drishti.theme'], 'simple');
  assert.deepEqual(doc.events, [{ theme: 'simple', scheme: 'light' }]);
  assert.deepEqual(saved, ['simple']);
  setTheme('simple-dark', { document: doc, persist: false });                                  // put in force for the page only: not kept, not saved
  assert.equal(doc.store['drishti.theme'], 'simple');
  assert.deepEqual(saved, ['simple']);
  onThemeSaved(null);
  await new Promise((r) => setTimeout(r, 0));
});

test('starting a page marks the theme in force in the menu and changes nothing else', () => {
  const doc = fakeDoc({ 'data-theme': 'crimson' }, { 'drishti.theme': 'blue' });
  startTheme(doc);
  assert.equal(doc.documentElement.getAttribute('data-theme'), 'crimson');
  assert.equal(doc.buttons.find((b) => b.name === 'crimson').pressed, 'true');
  assert.equal(doc.buttons.find((b) => b.name === 'blue').pressed, 'false');
  assert.deepEqual(doc.events, []);
});
