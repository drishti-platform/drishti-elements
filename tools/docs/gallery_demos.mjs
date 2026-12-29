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
/* What the gallery's demos say about themselves, as JSON on standard output: the component and feature pages, the guides, the tutorials,
   the cookbook and the coverage guard read it (tools/docs/elements_pages.py, elements_guides.py, elements_coverage.py), so the examples a
   reader runs in the gallery and the examples the pages show are one list. A demo written as example descriptors gives, per example, its id,
   component, samples, what it uses (attributes, properties, option keys, events, methods) and its code in the five forms, each written from the
   descriptor by gallery/drishti_gallery-code.js (no stored text), with the addresses of its frame, its Playground page and its gallery place.
   An older demo (build and mount) still gives its examples' JavaScript, marked legacy, until it is converted. No page is drawn. */
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import path from 'node:path';

const root = path.resolve(process.argv[2] || '.');
const dir = root + '/gallery';
const require = createRequire(import.meta.url);
const code = require(root + '/gallery/drishti_gallery-code.js');
const { KIT_ELEMENTS } = await import(root + '/elements/drishti-kits/src/drishti_kits-table.js');
const win = { Drishti: {}, console };
win.window = win;
win.globalThis = win;
const files = ['drishti_gallery-datasets.js'].concat(fs.readdirSync(dir).filter((f) => /^drishti_gallery-demos.*\.js$/.test(f)).sort());
files.forEach((f) => vm.runInNewContext(fs.readFileSync(dir + '/' + f, 'utf8'), win, { filename: f }));
const G = { kits: KIT_ELEMENTS, datasets: win.Drishti.gallery.datasets || {} };
const ctx = { data: {}, E: {}, h() { return null; }, getRowId: (r) => r.ID, mapsBase: '', code, memo: (k, make) => make(), log() {}, download() {} };
const initial = (d) => Object.assign({}, d.values || {});
const described = (d) => Array.isArray(d.examples) && d.examples.length > 0 && d.examples.every((x) => x && (x.element || x.component));
const libraryOf = (x) => (x.component ? x.component.split('#')[0] : ((KIT_ELEMENTS.find((r) => r.tag === x.element.tag) || {}).library || ''));
const page = (d, i, tab) => 'gallery/drishti_gallery.html#mode=docs&c=' + d.id + '&tab=' + tab + '&ex=' + i;

function describedExample(d, x, i) {
  const out = { id: x.id, demo: d.id, title: x.title || '', words: x.words || '', height: x.height || 360, component: x.component || (x.element && x.element.tag) || '',
    library: '', data: [], coverage: null, code: null, js: '', frame: 'gallery/drishti_example-frame.html#' + x.id, playground: page(d, i, 'page'), gallery: page(d, i, 'examples') };
  try {
    out.library = libraryOf(x);
    const problems = code.checkDescriptor(x, G);
    if (problems.length) { throw new Error(problems.join('; ')); }
    out.data = code.samplesOf(x, G).map((s) => ({ name: s.name, as: s.as, words: s.words }));
    out.coverage = code.coverage(x, G);
    const w = code.write(x, G);
    out.code = { plain: w.plain, react: w.react, vue: w.vue, angular: w.angular, svelte: w.svelte, sutra: w.sutra };
    out.js = w.plain;
  } catch (e) { out.error = String(e && e.message || e); out.code = { plain: '', react: '', vue: '', angular: '', svelte: '', sutra: null }; }
  return out;
}

const out = win.Drishti.gallery.demos.map((d) => {
  const base = { id: d.id, library: d.library, title: d.title, summary: d.summary || '', about: d.about || '', tags: d.tags || [] };
  if (described(d)) { return Object.assign(base, { legacy: false, examples: d.examples.map((x, i) => describedExample(d, x, i)) }); }
  return Object.assign(base, { legacy: true, examples: (d.examples || [{ title: d.title, values: {} }]).map((ex, i) => {
    let js = '';
    try {
      const v = Object.assign(initial(d), ex.values || {});
      const c = d.code ? d.code(v, ctx) : code.elementCode(d.build(v, ctx));
      js = (c && c.js) || '';
    } catch (e) { js = ''; }
    return { id: d.id + '-' + i, demo: d.id, title: ex.title, values: ex.values || {}, js, component: '', library: d.library, gallery: page(d, i, 'examples') };
  }) });
});
process.stdout.write(JSON.stringify(out));
