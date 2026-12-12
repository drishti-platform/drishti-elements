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
/* The kernel's registry (provide / provided / need / providers), the words hook, a library that provides what a point needs, and a
   legacy pack in the loader (3.7.0, M02a). Under Node, with a stand-in page whose scripts "load" by running a function. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../../elements/drishti-kernel/src/drishti_index.js';

test('provide keeps the first registration, provided never loads, providers lists the manifest and the page', () => {
  assert.equal(C.provided('t.point', 'a'), undefined);
  assert.equal(C.provide('t.point', 'a', 1), true);
  assert.equal(C.provide('t.point', 'a', 2), false, 'a second registration of a name is refused: the first stays');
  assert.equal(C.provided('t.point', 'a'), 1);
  assert.equal(C.provide('t.point', 'a', 3, { replace: true }), true);
  assert.equal(C.provided('t.point', 'a'), 3);
  C.register('drishti-t-feature', { bundle: 'x/x.js', provides: { 't.point': ['b'] } });
  assert.deepEqual(C.providers('t.point'), ['b', 'a']);
  assert.deepEqual(C.providerLibraries('t.point'), { b: ['drishti-t-feature'] });
});

test('need answers at once when it is on the page, and says in words when nothing provides it', async () => {
  C.provide('t.now', 'x', 'here');
  assert.equal(await C.need('t.now', 'x'), 'here');
  await assert.rejects(C.need('t.none', 'y'), /no library provides it/);
});

test('need loads the library the table says provides it, then answers; a library that does not provide what it says is named', async () => {
  const added = [];
  const head = { appendChild(s) { added.push(s.src); queueMicrotask(() => { s.run && s.run(); s.onload(); }); } };
  const page = { head, scripts: [], querySelector: () => null, querySelectorAll: () => [], baseURI: 'http://x/',
    createElement: () => ({ setAttribute() {} }) };
  globalThis.document = page;
  try {
    C.configure({ base: '/elements/', staticBase: '/' });
    C.register('drishti-t-lazy', { bundle: 'drishti-t-lazy/drishti_t-lazy.js', provides: { 't.lazy': ['one', 'two'] } });
    const make = page.createElement;
    page.createElement = () => { const s = make(); Object.defineProperty(s, 'run', { get() { return () => {
      globalThis.Drishti.elements.libs['drishti-t-lazy'] = { name: 'lazy' };
      if (/lazy/.test(s.src)) { C.provide('t.lazy', 'one', 'ONE'); }
    }; } }); return s; };
    assert.equal(await C.need('t.lazy', 'one'), 'ONE');
    assert.equal(added.length, 1);
    assert.match(added[0], /^\/elements\/drishti-t-lazy\/drishti_t-lazy\.js\?v=/);
    await assert.rejects(C.need('t.lazy', 'two'), /loaded but did not provide it/);
  } finally { delete globalThis.document; }
});

test('words: the fallback, a locale that provides, English behind it, and {places}', () => {
  assert.equal(C.language(), 'en');
  assert.equal(C.words('t.hello', 'Hello {who}', { who: 'Ann' }), 'Hello Ann');
  assert.equal(C.words('t.none'), 't.none');
  C.defineWords('fr', { 't.hello': 'Bonjour {who}' });
  C.defineWords('en', { 't.only-en': 'Only English' });
  C.setLanguage('fr');
  assert.equal(C.words('t.hello', 'Hello {who}', { who: 'Ann' }), 'Bonjour Ann');
  assert.equal(C.words('t.only-en', 'x'), 'Only English', 'a key the locale lacks falls back to English');
  C.defineWords('fr', { 't.hello': 'Salut' });
  assert.equal(C.words('t.hello'), 'Bonjour {who}', 'defined words are kept');
  C.setLanguage('en');
});

test('a legacy pack: load() of the old name does not fetch the libraries its file holds', () => {
  C.register('drishti-t-fa', { bundle: 'a/a.js' });
  C.register('drishti-t-fb', { bundle: 'b/b.js', requires: ['drishti-t-fa'] });
  C.register('drishti-t-ext', { bundle: 'e/e.js' });
  C.register('drishti-t-old', { bundle: 'o/o.js', requires: ['drishti-t-ext', 'drishti-t-fa', 'drishti-t-fb'], legacy: ['drishti-t-fa', 'drishti-t-fb'] });
  assert.deepEqual(C.requirements('drishti-t-old'), ['drishti-t-ext', 'drishti-t-old']);
  assert.deepEqual(C.requirements('drishti-t-fb'), ['drishti-t-fa', 'drishti-t-fb'], 'a fine library alone still loads by itself');
});
