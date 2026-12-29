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
import { checkProps } from '../../tools/elements/option_schemas/check_props.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const KINDS = JSON.parse(readFileSync(join(ROOT, 'elements', 'drishti_kinds.json'), 'utf8')).kinds;
const kind = (tag) => KINDS.find((k) => k.tag === tag);
const docOf = (k) => JSON.parse(readFileSync(join(ROOT, k.schema.split('#')[0]), 'utf8'));
const check = (tag, props) => { const k = kind(tag); return checkProps(k, docOf(k), props); };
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

test('a code-only option, a function and rows written by hand are refused', () => {
  assert.deepEqual(codes(check('drishti-grid', { columns: [{ field: 'a' }], getRowId: 'id' })), ['code-only getRowId']);
  assert.deepEqual(codes(check('drishti-grid', { columns: [{ field: 'a', valueGetter: 'x' }] })), ['unknown columns[0].valueGetter']);
  assert.deepEqual(codes(check('drishti-grid', { columns: [{ field: 'a', format: () => '' }] })), ['code columns[0].format']);
  assert.deepEqual(codes(check('drishti-grid', { columns: [{ field: 'a' }], rows: [{ a: 1 }] })), ['data rows']);
  assert.deepEqual(codes(check('drishti-chart', { spec: { kind: 'bar', data: { rows: [] } } })), ['data spec.data']);
  assert.deepEqual(codes(check('drishti-form', { schema: { type: 'object' }, onSubmit: 'save' })), ['code-only onSubmit']);
  assert.deepEqual(codes(check('drishti-graph', { data: { nodes: [] } })), ['data data']);
});

test('unknown keys, values outside their type and missing required options are refused', () => {
  assert.deepEqual(codes(check('drishti-grid', { columns: [], layout: 'tiles' })), ['value layout']);
  assert.deepEqual(codes(check('drishti-grid', { columns: [], colour: 'red' })), ['unknown colour']);
  assert.deepEqual(codes(check('drishti-grid', {})), ['required columns']);
  assert.deepEqual(codes(check('drishti-grid', { columns: [], headingLines: 9 })), ['range headingLines']);
  assert.deepEqual(codes(check('drishti-grid', { columns: [], rowRules: [{ when: { field: 'pnl', op: 'below', value: 0 }, class: 'neg' }] })), ['type rowRules[0].when']);
  assert.deepEqual(codes(check('drishti-chart', { spec: { kind: 'bar', look: 'neon' } })), ['unknown spec.look']);
  assert.deepEqual(codes(check('drishti-chart', { spec: { kind: 'spiral' } })), ['value spec.kind']);
  assert.deepEqual(codes(check('drishti-chart', {})), ['required spec']);
});

test('what a Sutra writes for the four elements is accepted', () => {
  const rule = { any: [{ field: 'pnl', op: 'lt', value: 0 }, [{ field: 'desk', op: 'in', value: ['FX', 'Rates'] }, { op: 'filled', field: 'note' }]] };
  assert.deepEqual(check('drishti-grid', {
    columns: [{ field: 'desk', header: 'Desk' }, { field: 'pnl', type: 'number', format: 'amount0', agg: 'sum', cellRules: [{ when: { op: 'lt', value: 0 }, class: 'neg' }] }],
    layout: 'panel', density: 'compact', title: 'P&L by desk', rowRules: [{ when: rule, class: 'flag' }], pagination: { pageSize: 50 },
    pivot: { rows: ['desk'], columns: [], values: [{ colId: 'pnl', agg: 'sum' }], filters: [{ colId: 'desk', filter: { type: 'set', values: ['FX'] } }] },
    pivotOptions: { subtotals: 'above', top: { desk: { n: 5, by: 'pnl' } } }, editing: { fourEyes: true }
  }), []);
  assert.deepEqual(check('drishti-chart', { spec: { kind: 'line', title: 'P&L', x: { field: 'date', type: 'time' }, series: [{ field: 'pnl', tone: 'bad', style: 'dashed' }],
    marks: [{ when: 'pnl < -var99', as: 'point' }], annotations: [{ type: 'line', axis: 'y', value: 0 }], legend: 'top', export: ['png', 'csv'] }, height: 320 }), []);
  assert.deepEqual(check('drishti-graph', { layout: 'layered', types: { book: { label: 'Book' } }, measures: [{ field: 'var', format: 'money' }], minimap: false }), []);
  assert.deepEqual(check('drishti-form', { schema: { type: 'object', properties: { limit: { type: 'number', minimum: 0, when: { field: 'kind', equals: 'hard' } } } }, value: { limit: 5 },
    submitLabel: 'Propose', fourEyes: { requireComment: true, approvers: ['risk-head', { value: 'cro', label: 'CRO' }] } }), []);
});

test('the gallery\'s examples are accepted once their page-script parts and sample rows are out', () => {
  const by = galleryProps();
  // a gallery example's option the schema refuses on purpose: none at present
  const known = new Set(['drishti-form value']);      // the gallery's options panel starts the form's value as '' (an empty text field), not an object
  const problems = [];
  let seen = 0;
  for (const k of KINDS) {
    const doc = docOf(k);
    for (const p of by[k.tag] || []) {
      const flat = Object.assign({}, p.options || {}, ...Object.entries(p).filter(([n]) => n !== 'options').map(([n, v]) => ({ [n]: v })));
      const props = {};
      for (const [n, v] of Object.entries(flat)) {
        const o = k.options[n];
        if (o && (o.class === 'code-only' || o.class === 'data')) { continue; }
        const w = writable(v);
        if (w !== undefined) { props[n] = w; }
      }
      seen += 1;
      for (const x of checkProps(k, doc, props)) {
        if (x.code === 'required' || x.code === 'data') { continue; }   // a required option given as sample rows ($data), or a spec's rows
        if (!known.has(k.tag + ' ' + x.path)) { problems.push(k.tag + ' ' + x.code + ' ' + x.path + ': ' + x.message); }
      }
    }
  }
  assert.ok(seen >= 60, 'the gallery gave ' + seen + ' examples of the kinds');
  assert.deepEqual(problems, []);
});
