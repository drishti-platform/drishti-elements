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
/* The loader (3.7.0, M14): a closure is put on the page at once and runs in dependency order (classic mode); module mode imports each
   library's entry module and adds a sheet only when styles is 'link'. Under Node, with a stand-in page whose scripts "load" later. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { fileURLToPath } from 'node:url';
import * as C from '../../elements/drishti-kernel/src/drishti_index.js';

const ELEMENTS = fileURLToPath(new URL('../../elements/', import.meta.url));

function page() {
  const added = [], links = [], ran = [];
  const head = { appendChild(el) { if (el.rel === 'stylesheet') { links.push(el.href); return; } added.push(el); } };
  const doc = { head, scripts: [], querySelector: () => null, querySelectorAll: () => [], baseURI: 'http://x/',
    createElement: () => { const el = { dataset: {}, setAttribute() {}, hasAttribute() { return false; } }; return el; } };
  return { doc, added, links, ran };
}

test('the closure is added at once with async = false, in dependency order; each runs only after the ones before it', async () => {
  const p = page();
  globalThis.document = p.doc;
  try {
    C.configure({ base: '/elements/', staticBase: '/' });
    ['a', 'b', 'c', 'd'].forEach((x) => C.register('drishti-t-' + x, { bundle: x + '/' + x + '.js', requires: x === 'a' ? [] : ['drishti-t-' + String.fromCharCode(x.charCodeAt(0) - 1)] }));
    const done = C.load('drishti-t-d');
    assert.equal(p.added.length, 4, 'all four scripts are on the page before any has loaded');
    assert.ok(p.added.every((s) => s.async === false));
    assert.deepEqual(p.added.map((s) => s.src.replace(/^\/elements\/|\?.*$/g, '')), ['a/a.js', 'b/b.js', 'c/c.js', 'd/d.js']);
    // the network answers in the reverse order; the browser still RUNS them in the order added (async = false): the stand-in does the same
    const libs = globalThis.Drishti.elements.libs;
    p.added.forEach((s, i) => { s.run = () => { libs['drishti-t-' + 'abcd'[i]] = { n: i }; p.ran.push(i); }; });
    for (const s of p.added) { s.run(); s.onload(); }
    const api = await done;
    assert.deepEqual(p.ran, [0, 1, 2, 3]);
    assert.deepEqual(api, { n: 3 });
    assert.equal(await C.load('drishti-t-d'), api, 'loaded once: a second load adds nothing');
    assert.equal(p.added.length, 4);
  } finally { delete globalThis.document; }
});

test('a script that fails rejects its library and every library that requires it, in words', async () => {
  const p = page();
  globalThis.document = p.doc;
  try {
    C.configure({ base: '/elements/', staticBase: '/' });
    C.register('drishti-t-x', { bundle: 'x/x.js' });
    C.register('drishti-t-y', { bundle: 'y/y.js', requires: ['drishti-t-x'] });
    const done = C.load('drishti-t-y');
    p.added[0].onerror();
    await assert.rejects(done, /Could not load drishti-t-x/);
    const again = C.load('drishti-t-x');
    assert.equal(p.added.length, 3, 'a failed library may be asked for again');
    globalThis.Drishti.elements.libs['drishti-t-x'] = { ok: 1 };
    p.added[p.added.length - 1].onload();
    assert.deepEqual(await again, { ok: 1 });
  } finally { delete globalThis.document; }
});

test('module mode imports the entry modules (the module graph orders the run) and the namespace is the API', async () => {
  C.configure({ base: pathToFileURL(ELEMENTS).href, mode: 'module', styles: 'none' });
  const ns = await C.load('drishti-values');
  assert.equal(typeof ns.formatNumber, 'function');
  assert.equal(C.loaded('drishti-values'), ns);
  assert.equal(await C.load('drishti-values'), ns, 'once');
  const both = await C.load(['drishti-kernel', 'drishti-values']);
  assert.equal(both[1], ns);
  await assert.rejects(C.load('drishti-t-nothing'), /there is no library/);
  C.register('drishti-t-plain', { bundle: 'p/p.js' });
  await assert.rejects(C.load('drishti-t-plain'), /has no module entry file/);
  C.register('drishti-t-esm', { bundle: 'e/e.js', esm: 'drishti-values/src/drishti_index.js', base: pathToFileURL(ELEMENTS).href });
  assert.equal(typeof (await C.load('drishti-t-esm')).formatNumber, 'function');
  C.configure({ mode: 'classic', styles: 'link' });
});

test('configure refuses a mode or a styles it does not know', () => {
  assert.throws(() => C.configure({ mode: 'amd' }), /mode is 'classic' or 'module'/);
  assert.throws(() => C.configure({ styles: 'inline' }), /styles is 'link' or 'none'/);
});

test('styles: link adds the library sheets once, none adds no sheet, in either mode', async () => {
  const p = page();
  globalThis.document = p.doc;
  try {
    C.configure({ base: pathToFileURL(ELEMENTS).href, staticBase: '/', mode: 'module', styles: 'none' });
    await C.load('drishti-visual');
    assert.deepEqual(p.links, []);
    C.configure({ styles: 'link' });
    p.doc.head.appendChild = (el) => { if (el.rel === 'stylesheet') { p.links.push(el.href); } };
    await C.load(['drishti-visual']);
    assert.ok(p.links.length > 0 && p.links.every((h) => /\.css\?v=/.test(h)), p.links.join());
  } finally { delete globalThis.document; C.configure({ mode: 'classic', styles: 'link' }); }
});

test('a library a pack on the way holds is not fetched again while the pack is still loading', async () => {
  const p = page();
  globalThis.document = p.doc;
  try {
    C.configure({ base: '/elements/', staticBase: '/' });
    C.register('drishti-t-m1', { bundle: 'm/m1.js' });
    C.register('drishti-t-pk', { bundle: 'pk/pk.js', requires: ['drishti-t-m1'], legacy: ['drishti-t-m1'] });
    C.register('drishti-t-fine', { bundle: 'f/f.js', requires: ['drishti-t-m1'] });
    const first = C.load('drishti-t-pk');
    const second = C.load('drishti-t-fine');
    assert.deepEqual(p.added.map((s) => s.src.replace(/^\/elements\/|\?.*$/g, '')), ['pk/pk.js', 'f/f.js'], 'the pack\'s file once, never the member beside it');
    const libs = globalThis.Drishti.elements.libs;
    p.added[0].run = true; libs['drishti-t-pk'] = { pk: 1 }; libs['drishti-t-m1'] = { m: 1 }; p.added[0].onload();
    libs['drishti-t-fine'] = { f: 1 }; p.added[1].onload();
    await first; assert.deepEqual(await second, { f: 1 });
  } finally { delete globalThis.document; }
});
