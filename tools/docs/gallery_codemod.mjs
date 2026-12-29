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
/* The one-time move of the gallery's element demos to example descriptors (the example descriptor of gallery/drishti_gallery-code.js). For every demo whose examples are
   drawn by build() into a custom element, each example's build is run here under Node with the gallery's own data, and the object it gave
   the element is written back as a descriptor: the tag, its attributes, its properties; a value that is one of the named samples
   (drishti_gallery-datasets.js) becomes { $data: name }; functions keep their own text. Demos it cannot move (no build, a build that needs a
   page, a hand-written code field) are listed for their owners. Usage: node tools/docs/gallery_codemod.mjs <repo> [--write] [--only id,id] */
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { createRequire } from 'node:module';

const root = path.resolve(process.argv[2] || '.');
const write = process.argv.includes('--write');
const onlyAt = process.argv.indexOf('--only');
const only = onlyAt > 0 ? process.argv[onlyAt + 1].split(',') : null;
const dir = root + '/gallery';
const require = createRequire(import.meta.url);
const code = require(dir + '/drishti_gallery-code.js');
const { KIT_ELEMENTS } = await import(root + '/elements/drishti-kits/src/drishti_kits-table.js');

const win = { Drishti: {}, console, setTimeout, clearTimeout, Promise };
win.window = win;
win.globalThis = win;
const demoFiles = fs.readdirSync(dir).filter((f) => /^drishti_gallery-demos.*\.js$/.test(f)).sort();
const fileOf = new Map();
['drishti_gallery-data.js', 'drishti_gallery-datasets.js'].concat(demoFiles).forEach((f) => {
  const before = (win.Drishti.gallery && win.Drishti.gallery.demos || []).length;
  vm.runInNewContext(fs.readFileSync(dir + '/' + f, 'utf8'), win, { filename: f });
  (win.Drishti.gallery.demos || []).slice(before).forEach((d) => fileOf.set(d.id, f));
});
const GAL = win.Drishti.gallery, D = GAL.data;
/* the libraries themselves, as the gallery has them (their bundles run here with no page; one that needs a page is left out) */
vm.runInNewContext(fs.readFileSync(dir + '/drishti_catalogue.js', 'utf8'), win, { filename: 'drishti_catalogue.js' });
const libs = GAL.catalogue.libraries, done = new Set();
function loadLib(n) {
  const l = libs.find((x) => x.name === n);
  if (!l || done.has(n)) { return; }
  done.add(n);
  (l.requires || []).forEach(loadLib);
  try { vm.runInNewContext(fs.readFileSync(root + '/elements/' + l.bundle.path, 'utf8'), win, { filename: l.bundle.path }); } catch (e) { /* needs a page: its demos stay for their owners */ }
}
libs.forEach((l) => loadLib(l.name));
const memo = new Map();
const E = win.Drishti.elements;
const ctx = { data: D, E: new Proxy(E, { get: (t, k) => { if (!(k in t)) { throw new Error('needs the library ' + String(k) + ' (a page)'); } return t[k]; } }), h() { throw new Error('draws in a page'); },
  core: Object.assign({}, E.kernel, E.values, E.visual, E.keys, E.resize, E.app), getRowId: (r) => r.ID, mapsBase: '/vendor/echarts/maps/', code, memo: (k, make) => { if (!memo.has(k)) { memo.set(k, make()); } return memo.get(k); }, log() {}, download() {}, downloads: [] };
const samples = Object.keys(GAL.datasets).filter((n) => !/source$|^trades-100000$/.test(n)).map((n) => { let v; try { v = GAL.datasets[n].make({ data: D, E: E, make: (x) => GAL.datasets[x].make({ data: D, E: E }) }); } catch (e) { v = undefined; } return { name: n, value: v, json: v && typeof v === 'object' ? JSON.stringify(v) : null }; });
const BY_NAME = { getRowId: 'row-id', download: 'download', columns: 'trade-columns' };
/* the grid's datasources by example (each a stand-in server of drishti_gallery-datasets.js) */
const DATASOURCE = { 'row-models-rows-asked-of-a-datasource': 'trades-source', 'server-rows': 'trades-100000-source', 'server-rows-a-slow-server-the-placeholders': 'trades-20000-slow-source',
  'server-tree': 'trades-tree-source', 'server-tree-a-slow-server-each-level': 'trades-tree-slow-source' };
const at = { id: '' };

/** The sample a value is, by identity, by its name in the build, or by equal content (arrays and objects of some size). */
function sampleOf(v, names, lib) {
  const s = samples.find((x) => x.value === v);
  if (s) { return s.name; }
  const n = names && names.get(v);
  if (n && BY_NAME[n]) { return BY_NAME[n]; }
  if (n === 'datasource' && v && v.getRows) { return DATASOURCE[at.id] || null; }
  if (n === 'placeData') { return 'world-place-data'; }
  if (n === 'serverPivot' && /^drishti-grid/.test(lib)) { return 'trades-pivot-server'; }
  if (n === 'explain') { return /^drishti-grid/.test(lib) ? 'trades-explain' : /^drishti-chart/.test(lib) ? 'chart-explain' : null; }
  if (v && typeof v === 'object') {
    const j = JSON.stringify(v);
    if (j.length > 200) { const e = samples.find((x) => x.json === j); if (e) { return e.name; } }
  }
  return null;
}

const slug = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').split('-').slice(0, 5).join('-');
const report = { moved: [], skipped: [], functions: [], large: [] };
const out = new Map();

GAL.demos.forEach((d) => {
  if (only && only.indexOf(d.id) < 0) { return; }
  if (code.checkDescriptor && Array.isArray(d.examples) && d.examples.length && d.examples.every((x) => x.element || x.component)) { return; }
  if (d.code || !d.build) { report.skipped.push(d.id + ' (' + fileOf.get(d.id) + '): ' + (d.code ? 'a hand-written code field' : 'no build') + ' — for its owner'); return; }
  try {
    const exs = (d.examples || [{ title: d.title, values: {} }]).map((ex, i) => {
      const v = Object.assign({}, d.values || {}, ex.values || {});
      (d.extra || []).forEach((x) => { if (!(x.name in v)) { const vals = typeof x.control.values === 'function' ? [] : x.control.values || []; v[x.name] = x.control.kind === 'switch' ? false : vals[0]; } });
      const b = d.build(v, ctx);
      const row = KIT_ELEMENTS.find((r) => r.tag === b.tag);
      if (!row) { throw new Error('builds ' + b.tag + ', not a kit element'); }
      const attrs = {};
      Object.keys(b.attrs || {}).forEach((a) => { const x = b.attrs[a]; if (x !== undefined && x !== null && x !== '') { attrs[a] = x; } });
      const props = {};
      if (b.spec) { if (row.properties.indexOf('spec') < 0) { throw new Error(b.tag + ' has no spec property'); } props.spec = b.spec; }
      props.options = b.options;
      const x = { id: (i === 0 ? d.id : d.id + '-' + slug(ex.title)), title: ex.title, words: i === 0 ? d.summary || '' : '', element: { tag: b.tag } };
      if (Object.keys(attrs).length) { x.element.attrs = attrs; }
      x.element.props = props;
      const s = d.sutra ? d.sutra(v, ctx) : null;
      if (s) { x.sutra = s; }
      return { x: x, names: b.names, demo: d };
    });
    const ids = new Set();
    exs.forEach((e) => { while (ids.has(e.x.id)) { e.x.id += '-2'; } ids.add(e.x.id); });
    out.set(d.id, { demo: d, exs: exs });
  } catch (e) { report.skipped.push(d.id + ' (' + fileOf.get(d.id) + '): ' + e.message + ' — for its owner'); }
});

/* a function the build named (a server's stand-in: loadChildren, explain ...) becomes a sample of the demo's own file: its words say what a page
   passes, and its make keeps the function (which may use the file's helpers); the printed code names it data.<as> */
const standIns = new Map(), usedAs = new Set(Object.keys(GAL.datasets).map((k) => GAL.datasets[k].as));
const camelOf = (t) => t.replace(/-([a-z0-9])/g, (m, c) => c.toUpperCase());
const bigNamed = (v, names) => !!(names && names.get(v) && JSON.stringify(v).length > 300);
function standIn(d, n, fn) {
  const text = typeof fn === 'function' ? String(fn) : JSON.stringify(fn), key = d.id + '|' + text;
  if (standIns.has(key)) { return standIns.get(key).name; }
  let name = d.id + '-' + n.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()).replace(/[^a-z0-9-]/g, '');
  while (Array.from(standIns.values()).some((x) => x.name === name) || GAL.datasets[name]) { name += '-2'; }
  let as = usedAs.has(n) ? camelOf(name) : n;
  while (usedAs.has(as)) { as += '2'; }
  usedAs.add(as);
  const body = (typeof fn === 'function' ? code.fnText(fn, '    ') : '(' + code.literal(fn, null, '    ') + ')').replace(/\bctx\.E\b/g, 'G.E').replace(/\bctx\.data\b/g, 'G.data').replace(/\bctx\.log\(/g, 'console.log(')
    .replace(/\bctx\.getRowId\b/g, '((r) => r.ID)').replace(/\bctx\.download\b/g, "G.make('download')");
  if (/\bctx\b/.test(body)) { report.functions.push(name + ' (fix by hand: names ctx in a stand-in)'); }
  standIns.set(key, { name: name, demo: d.id, text: "  GAL.dataset('" + name + "', { as: '" + as + "', words: '" + (typeof fn === 'function' ? 'a stand-in for your own ' + n : 'the example data, ' + n + ', synthetic (your own)') + "', make: (G) => " + body + ' });' });
  return name;
}

/** A descriptor's source: samples as { $data }, functions by their own text, the rest laid out by the gallery's literal writer. */
function source(e, lib, ind) {
  const names = {
    has: (v) => { at.id = e.x.id; return typeof v === 'function' || (v && typeof v === 'object' && (sampleOf(v, e.names, lib) !== null || bigNamed(v, e.names))); },
    get: (v, i) => {
      at.id = e.x.id;
      const s = sampleOf(v, e.names, lib);
      if (s) { return "{ $data: '" + s + "' }"; }
      const n = e.names && e.names.get(v);
      if (n) { return "{ $data: '" + standIn(e.demo, n, v) + "' }"; }
      if (/\bctx\b/.test(String(v))) { report.functions.push(e.x.id + ' (fix by hand: names ctx): ' + String(v).slice(0, 90).replace(/\s+/g, ' ')); }
      return code.fnText(v, i);
    }
  };
  const t = code.literal(e.x, names, ind);
  t.split('\n').forEach((l) => { if (l.length > 400) { report.large.push(e.x.id + ': a line of ' + l.length + ' characters (a candidate sample)'); } });
  return t;
}

const KEEP = ['id', 'library', 'title', 'summary', 'about', 'keys', 'types', 'events', 'domEvents', 'functionKeys', 'panel', 'tags'];
function demoSource(m) {
  const d = m.demo, head = {};
  KEEP.forEach((k) => { if (d[k] !== undefined && !(Array.isArray(d[k]) && !d[k].length && k !== 'keys')) { head[k] = d[k]; } });
  const lines = ['  demos.push({'];
  const one = (v) => (Array.isArray(v) && v.every((x) => typeof x === 'string') ? '[' + v.map((x) => code.literal(x)).join(', ') + ']' : code.literal(v, null, '    '));
  const hs = Object.keys(head).map((k) => '    ' + k + ': ' + one(head[k]));
  lines.push(hs.join(',\n') + ',');
  lines.push('    examples: [' + m.exs.map((e) => '\n      ' + source(e, d.library, '      ')).join(',') + '\n    ]');
  lines.push('  });');
  const regs = Array.from(standIns.values()).filter((x) => x.demo === d.id).map((x) => x.text);
  return (regs.length ? regs.join('\n') + '\n' : '') + lines.join('\n');
}

/** Where a demo's demos.push(...) starts and ends in its file (a bracket count that steps over strings, comments and template text). */
function span(text, id) {
  const at = text.search(new RegExp("\\n  demos\\.push\\(\\w*\\(?\\{\\s*\\n?\\s*id: '" + id.replace(/[-]/g, '\\-') + "'"));
  if (at < 0) { return null; }
  const start = at + 1;
  let i = text.indexOf('(', start), depth = 0, q = null;
  for (; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '\\') { i++; } else if (c === q) { q = null; } continue; }
    if (c === "'" || c === '"' || c === '`') { q = c; continue; }
    if (c === '/' && text[i + 1] === '/') { i = text.indexOf('\n', i); continue; }
    if (c === '/' && text[i + 1] === '*') { i = text.indexOf('*/', i) + 1; continue; }
    if (c === '(' || c === '{' || c === '[') { depth++; } else if (c === ')' || c === '}' || c === ']') { depth--; if (depth === 0) { break; } }
  }
  let end = i + 1;
  if (text[end] === ';') { end++; }
  return [start, end];
}

const MAX_LINES = 160;   // a demo longer than this written out carries data that belongs in a sample
const edits = new Map();
out.forEach((m, id) => {
  const f = fileOf.get(id), text = edits.get(f) || fs.readFileSync(dir + '/' + f, 'utf8'), sp = span(text, id);
  if (!sp) { report.skipped.push(id + ' (' + f + '): its demos.push was not found — for its owner'); return; }
  const src = demoSource(m), n = src.split('\n').length;
  if (n > MAX_LINES) { report.skipped.push(id + ' (' + f + '): its data written out is ' + n + ' lines: it needs samples (Drishti.gallery.dataset) — for its owner'); return; }
  edits.set(f, text.slice(0, sp[0]) + src + text.slice(sp[1]));
  report.moved.push(id + ' (' + f + ', ' + m.exs.length + ' examples)');
});
if (write) { edits.forEach((t, f) => fs.writeFileSync(dir + '/' + f, t)); }
process.stdout.write(JSON.stringify(report, null, 1) + '\n');
