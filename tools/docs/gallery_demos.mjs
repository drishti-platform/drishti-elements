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
/* What the gallery's demos say about themselves, as JSON on standard output: the guides and the tutorials are generated from it
   (tools/docs/elements_guides.py), so the examples a reader runs in the gallery and the examples the guides show are one list.
   For each demo: id, library, title, summary, its examples (a title and the values that differ) and the code of each example (what the
   gallery's Documentation page shows: the JavaScript). No page is drawn: the demo files only register themselves. */
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import path from 'node:path';
const require_path = (p) => path.resolve(p);

const root = require_path(process.argv[2] || '.');
const dir = root + '/gallery';
const code = createRequire(import.meta.url)(root + '/gallery/drishti_gallery-code.js');
const win = { Drishti: {}, console };
win.window = win;
win.globalThis = win;
fs.readdirSync(dir).filter((f) => /^drishti_gallery-demos.*\.js$/.test(f)).sort().forEach((f) => vm.runInNewContext(fs.readFileSync(dir + '/' + f, 'utf8'), win, { filename: f }));
const ctx = { data: {}, E: {}, h() { return null; }, getRowId: (r) => r.ID, mapsBase: '', code, memo: (k, make) => make(), log() {}, download() {} };
const initial = (d) => Object.assign({}, d.values || {});
const out = win.Drishti.gallery.demos.map((d) => ({
  id: d.id, library: d.library, title: d.title, summary: d.summary || '', about: d.about || '',
  examples: (d.examples || [{ title: d.title, values: {} }]).map((ex) => {
    let js = '';
    try {
      const v = Object.assign(initial(d), ex.values || {});
      const c = d.code ? d.code(v, ctx) : code.elementCode(d.build(v, ctx));
      js = (c && c.js) || '';
    } catch (e) { js = ''; }
    return { title: ex.title, values: ex.values || {}, js };
  })
}));
process.stdout.write(JSON.stringify(out));
