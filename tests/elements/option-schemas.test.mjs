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
/* The option schemas and kind manifests (tools/elements/option_schemas): the check a level 1.11 compiler applies refuses what a Sutra must
   never write (a code-only option, a function, rows written by hand, an unknown key, a value outside its type) and accepts what the
   gallery's own examples write, once their page-script parts (functions, hook objects) and their sample rows are taken out. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { checkProps, CODES } from '../../tools/elements/option_schemas/check_props.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const KINDS = JSON.parse(readFileSync(join(ROOT, 'elements', 'drishti_kinds.json'), 'utf8')).kinds;
const kind = (id) => KINDS.find((k) => k.kind === id);
const docOf = (k) => JSON.parse(readFileSync(join(ROOT, 'elements', k.schema.split('#')[0]), 'utf8'));
const check = (id, props) => { const k = kind(id); return checkProps(k, docOf(k), props); };
const codes = (problems) => problems.map((p) => p.code + ' ' + p.path);

/** The gallery's examples, each element's props by tag (the demo files run in a sandbox with no DOM: they only describe). */
function galleryProps() {
  const win = {};
  const ctx = vm.createContext({ console, window: win });
  const files = readdirSync(join(ROOT, 'gallery')).filter((f) => /^drishti_gallery-(data|datasets|demos-[\w-]+)\.js$/.test(f)).sort((a, b) => (a.includes('demos') ? 1 : 0) - (b.includes('demos') ? 1 : 0) || a.localeCompare(b));
  for (const f of files) { vm.runInContext(readFileSync(join(ROOT, 'gallery', f), 'utf8'), ctx, { filename: f }); }
  const by = {};
  const walk = (o, d) => {
    if (!o || typeof o !== 'object' || d > 6) { return; }
    if (o.element && o.element.tag) { (by[o.element.tag] = by[o.element.tag] || []).push(o.element.props || {}); }
    Object.values(o).forEach((v) => walk(v, d + 1));
  };
  walk(win.Drishti.gallery.demos, 0);
  return by;
}

/** A value without what a page's script brings: functions, objects that carry one (hook objects), and the gallery's sample rows ($data). */
function writable(v) {
  if (typeof v === 'function') { return undefined; }
  if (Array.isArray(v)) { return v.map(writable).filter((x) => x !== undefined); }
  if (v && typeof v === 'object') {
    if (v.$data !== undefined || Object.values(v).some((x) => typeof x === 'function')) { return undefined; }
    const o = {};
    for (const [k, x] of Object.entries(v)) { const y = writable(x); if (y !== undefined) { o[k] = y; } }
    return o;
  }
  return v;
}

test('every kind manifest points at a schema of its element, and every option has a class', () => {
  assert.ok(KINDS.length >= 4);
  for (const k of KINDS) {
    const doc = docOf(k);
    assert.ok(doc.$defs[k.tag], k.kind + ': no schema for ' + k.tag);
    assert.match(k.kind, /^el\.[a-z][a-z0-9-]*$/);
    for (const [name, o] of Object.entries(k.options)) {
      assert.ok(['value', 'expression', 'data', 'code-only'].includes(o.class), k.kind + '.' + name + ': class ' + o.class);
      assert.ok(doc.$defs[k.tag].properties[name], k.kind + '.' + name + ': not in the schema');
    }
    for (const e of k.events) { assert.match(e, /^[a-z][a-z0-9-]{0,31}$/); }
  }
});

test('the shipped cases: each kind\'s properties give exactly the problems expected (schema subset 1, the frozen codes)', () => {
  const doc = JSON.parse(readFileSync(join(ROOT, 'tests', 'elements', 'option_schema_cases.json'), 'utf8'));
  assert.equal(doc.schemaSubset, 1);
  assert.deepEqual(doc.codes, [...CODES]);
  assert.ok(doc.cases.length >= 20);
  for (const c of doc.cases) {
    const k = KINDS.find((x) => x.kind === c.kind);
    assert.ok(k, c.name + ': no kind ' + c.kind);
    const got = codes(checkProps(k, docOf(k), c.props));
    assert.deepEqual(got, c.expect, c.name);
    c.expect.forEach((e) => assert.ok(CODES.includes(e.split(' ')[0]), c.name + ': ' + e));
  }
});

test('a function is refused wherever it stands (JSON cannot hold this case)', () => {
  assert.deepEqual(codes(check('el.grid', { columns: [{ field: 'a', format: () => '' }] })), ['code columns[0].format']);
  assert.deepEqual(codes(check('el.chart', { spec: { kind: 'bar', title: () => 'x' } })), ['code spec.title']);
});

test('the manifest head pins the Elements version, the subset and each schema file\'s hash', () => {
  const head = JSON.parse(readFileSync(join(ROOT, 'elements', 'drishti_kinds.json'), 'utf8'));
  const train = JSON.parse(readFileSync(join(ROOT, 'elements', 'drishti_train.json'), 'utf8'));
  assert.equal(head.elementsVersion, train.elements);
  assert.equal(head.schemaSubset, 1);
  for (const k of head.kinds) {
    const file = k.schema.split('#')[0];
    assert.ok(!file.startsWith('elements/') && !file.startsWith('/'), k.kind + ': the pointer is relative to the manifest');
    const bytes = readFileSync(join(ROOT, 'elements', file));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), head.schemas[file], file);
  }
});

test('the grid offers every event its view dispatches', () => {
  const grid = kind('el.grid');
  const ui = readFileSync(join(ROOT, 'elements', 'drishti-grid-view', 'src', 'drishti_grid-ui.js'), 'utf8');
  const names = /VIEW_EVENTS = Object\.freeze\(\[([^\]]*)\]/.exec(ui)[1].match(/'([A-Za-z]+)'/g).map((x) => x.slice(1, -1).replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()));
  assert.ok(names.length >= 18);
  for (const n of names) { assert.ok(grid.events.includes(n), 'el.grid does not offer ' + n); }
});

test('the gallery\'s examples are accepted once their page-script parts and sample rows are out', () => {
  const by = galleryProps();
  // a gallery example's option the schema refuses on purpose: none at present
  // the gallery's options panel starts a value as '' (an empty text field), not the object or list the element takes
  const known = new Set(['drishti-form value', 'drishti-column-map value', 'drishti-tree-picker value']);
  const nestedCode = new Set(['drishti-grid columns[].editable']);
  const problems = [];
  let seen = 0;
  for (const k of KINDS) {
    const doc = docOf(k);
    for (const p of by[k.tag] || []) {
      const flat = Object.assign({}, p.options || {}, ...Object.entries(p).filter(([n]) => n !== 'options').map(([n, v]) => ({ [n]: v })));
      const props = {};
      for (const [n, v] of Object.entries(flat)) {
        const o = k.options[n];
        if (o && (o.class === 'code-only' || o.class === 'data' || o.host)) { continue; }   // the page's script and the host set these
        // a button of a group: its action, data and attrs are a page's script's, like the button's own
        const w = writable(k.tag === 'drishti-button-group' && n === 'buttons' ? v.map(({ action, data, attrs, ...b }) => b) : v);
        if (w !== undefined) { props[n] = w; }
      }
      seen += 1;
      for (const x of checkProps(k, doc, props)) {
        if (x.code === 'required' || x.code === 'data') { continue; }   // a required option given as sample rows ($data), or a spec's rows
        // a nested part a page's script sets, named one by one (a column's editable, as editing at the top): no other code-only problem passes
        if (x.code === 'code-only' && nestedCode.has(k.tag + ' ' + x.path.replace(/\[\d+\]/g, '[]'))) { continue; }
        if (!known.has(k.tag + ' ' + x.path)) { problems.push(k.tag + ' ' + x.code + ' ' + x.path + ': ' + x.message); }
      }
    }
  }
  assert.ok(seen >= 60, 'the gallery gave ' + seen + ' examples of the kinds');
  assert.deepEqual(problems, []);
});

test('ChartSpec offers exactly the chart libraries\' own kinds (BUILT_IN), and they are the kinds the three libraries register', async () => {
  const core = await import('../../elements/drishti-chart-core/src/drishti_index.js');
  await import('../../elements/drishti-chart-kinds/src/drishti_index.js');
  await import('../../elements/drishti-chart-maps/src/drishti_index.js');
  const doc = JSON.parse(readFileSync(join(ROOT, 'elements', 'drishti-chart-core', 'drishti_options.schema.json'), 'utf8'));
  const offered = doc.$defs.ChartSpec.properties.kind.enum.slice().sort();
  assert.deepEqual(offered, core.kindList().map((k) => k.name).sort());
});
