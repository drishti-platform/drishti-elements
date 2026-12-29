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
/* Every gallery example is ONE source: its descriptor in a demo file. The five forms (plain JavaScript, React, Vue, Angular, Svelte) are written
   from it by gallery/drishti_gallery-code.js, never stored; this file proves, for every example: the descriptor is sound against the shape and
   the kit table (no hand-written code field, no unknown attribute, property or event, no printed function using a name the printed code lacks);
   each form is written, names the kit's component and every bound name in that framework's way; the text each form gives a value, read back,
   equals the value the live mounter gives bindElement; the plain and the Vue and Svelte scripts parse; and, where DRISHTI_KIT_PEERS holds
   typescript and the React types, the React form type-checks against the kits' declarations. The older demos (build and mount, a code field)
   are a shrinking list: one added is red, one converted must leave it. The examples are drawn in test_elements_examples_browser.py. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, existsSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname, delimiter } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const GALLERY = join(ROOT, 'gallery');
const code = require(join(GALLERY, 'drishti_gallery-code.js'));
const { KIT_ELEMENTS } = await import('../../elements/drishti-kits/src/drishti_index.js');

/* the demo files as the gallery runs them (a sandbox with a window; nothing is drawn) */
const win = { Drishti: {}, console };
win.window = win;
win.globalThis = win;
const FILES = ['drishti_gallery-datasets.js'].concat(readdirSync(GALLERY).filter((f) => /^drishti_gallery-demos.*\.js$/.test(f)).sort());
const TOP = {};                                   // file -> the names it declares at its top level (a printed function may not use them)
FILES.forEach((f) => {
  const text = readFileSync(join(GALLERY, f), 'utf8');
  vm.runInNewContext(text, win, { filename: f });
  TOP[f] = (text.match(/^ {2}(?:const|let|function)\s+([A-Za-z_$][\w$]*)/gm) || []).map((l) => l.trim().split(/\s+/)[1]);
});
const GAL = win.Drishti.gallery;
const G = { kits: KIT_ELEMENTS, datasets: GAL.datasets };
const described = (d) => Array.isArray(d.examples) && d.examples.length > 0 && d.examples.every((x) => x && (x.element || x.component));
const DEMOS = GAL.demos.filter(described);
const EXAMPLES = [].concat(...DEMOS.map((d) => d.examples.map((x) => ({ demo: d, x }))));

/* The demos still written the older way (build and mount; some with a hand-written code field). Shrinks to none: C and D convert theirs. */
const LEGACY = [
  'a11y', 'agui-turn', 'api-client', 'app-shell', 'approval', 'as-of', 'board', 'bulk', 'bullet', 'calendar', 'chart', 'chart-brush', 'chart-frames',
  'chart-live', 'chart-lollipop', 'chart-matrix', 'chart-segments', 'chart-trace3d', 'chart-tracks', 'colour-scale', 'columnar-data',
  'columnar-rows', 'command-palette', 'connection', 'data-source', 'decomposition', 'designer-graph', 'designer-kit', 'dock', 'events',
  'events-chat', 'events-faults', 'events-inspector', 'events-live-state', 'events-offline', 'events-tabs', 'events-ticker', 'events-why', 'explain',
  'export', 'field-parameters', 'figure', 'filter-bar', 'flow-canvas', 'formats', 'frames', 'geo-helper', 'graph', 'graph-lineage', 'graph-linked',
  'graph-marks', 'graph-review', 'grid-cells', 'grid-chrome', 'grid-clipboard', 'grid-export', 'grid-fill', 'grid-groups', 'grid-headings',
  'grid-rules', 'guarded-action', 'historical', 'icicle', 'inert', 'layouts', 'linked', 'linked-brush', 'linked-chips', 'linked-live', 'linked-page',
  'live', 'map-world-regions', 'module-switcher', 'overlays', 'query-builder', 'rdp-graph', 'rdp-source', 'restricted', 'run-compare',
  'selection-chip', 'sequence', 'server-blocks', 'shell', 'small-multiples', 'spans', 'states', 'sunburst', 'theme', 'threads', 'tour', 'tree',
  'tree-edit', 'vega-lite', 'view', 'view-datasets', 'view-maps', 'what-if',
  // merged at integration (drishti-inputs-more, drishti-math), written the older way before the descriptors: converted by the docs work
  'number-input', 'slider', 'masked-input', 'tags-input', 'accordion', 'wizard', 'math-what-if'
];

test('the older demos are a shrinking list: none added, each converted one taken off', () => {
  const now = Array.from(GAL.demos.filter((d) => !described(d)).map((d) => d.id)).sort();
  assert.deepEqual(Array.from(now.filter((id) => LEGACY.indexOf(id) < 0)), [], 'a new demo is written as example descriptors (the example descriptor of gallery/drishti_gallery-code.js)');
  assert.deepEqual(LEGACY.filter((id) => now.indexOf(id) < 0), [], 'converted: take it off LEGACY in this file');
  DEMOS.forEach((d) => {
    ['code', 'build', 'mount', 'values', 'extra'].forEach((k) => assert.equal(d[k], undefined, d.id + ': a described demo has no ' + k + ' (its examples are the one source)'));
  });
});

test('every example is a sound descriptor: unique id, the shape, the kit table, printable functions', () => {
  assert.ok(EXAMPLES.length >= 40, 'examples converted: ' + EXAMPLES.length);
  const ids = new Set();
  EXAMPLES.forEach(({ x }) => {
    assert.ok(!ids.has(x.id), 'example id used twice: ' + x.id);
    ids.add(x.id);
    assert.deepEqual(code.checkDescriptor(x, G), [], x.id);
  });
});

test('a printed function may not use a helper of its demo file', () => {
  const inFile = new Map();
  FILES.forEach((f) => GAL.demos.forEach((d) => { if (readFileSync(join(GALLERY, f), 'utf8').indexOf("id: '" + d.id + "'") >= 0 && !inFile.has(d.id)) { inFile.set(d.id, f); } }));
  EXAMPLES.forEach(({ demo, x }) => {
    const top = TOP[inFile.get(demo.id)] || [];
    const fns = [];
    const walk = (v) => { if (typeof v === 'function') { fns.push(v); } else if (v && typeof v === 'object' && !code.isRef(v)) { Object.keys(v).forEach((k) => walk(v[k])); } };
    walk(x.element || {}); walk(x.options); [x.after, x.create].forEach((f) => f && fns.push(f));
    fns.forEach((f) => code.freeNames(f).forEach((n) => assert.ok(top.indexOf(n) < 0, x.id + ': ' + n + ' is a helper of ' + inFile.get(demo.id))));
  });
});

test('the reader of free names finds what a printed function lacks, and nothing it has', () => {
  assert.deepEqual(code.freeNames((n) => later(TRADERS.map((t) => ({ id: n.id + '/' + t, label: t })), 120)), ['later', 'TRADERS']);
  assert.deepEqual(code.freeNames(function (detail, event) { const v = detail.value, w = 2e5; console.log('picked', v, w, { at: event.timeStamp }); }), []);
  assert.deepEqual(code.freeNames((el, data) => { el.grid.expand(data.trades[0].ID); return /a(b)c/.test('x') ? `${el.id}` : q; }), ['q']);
  assert.deepEqual(code.freeNames(function create(host, data, options) { return new Drishti.elements.chart_kinds.Sparkline(host, options); }), []);
});

/* a sample stands for itself when a form's text is read back: data.<as> gives a marker of the sample's name */
const marker = (name) => ({ sample: name });
const DATA = new Proxy({}, { get: (t, as) => { const s = Object.keys(G.datasets).find((n) => G.datasets[n].as === as); return s ? marker(s) : undefined; } });
const norm = (t) => String(t).replace(/\s+/g, ' ').trim();
function same(a, b, at) {
  if (typeof b === 'function') { assert.equal(typeof a, 'function', at); assert.equal(norm(code.fnText(a)), norm(code.fnText(b)), at + ': the function printed is its own text'); return; }
  if (b && typeof b === 'object') {
    assert.ok(a && typeof a === 'object', at);
    assert.deepEqual(Object.keys(a).sort(), Object.keys(b).filter((k) => b[k] !== undefined).sort(), at);
    Object.keys(a).forEach((k) => same(a[k], b[k], at + '.' + k));
    return;
  }
  assert.equal(a, b, at);
}

test('each form is written from the descriptor and gives every value the mounter gives bindElement', () => {
  EXAMPLES.forEach(({ x }) => {
    const w = code.write(x, G), m = code.prepare(x, G);
    code.FORMS.forEach((f) => assert.ok(typeof w[f] === 'string' && w[f].length > 40 && w[f].indexOf('[native code]') < 0, x.id + ' ' + f));
    if (m.kind === 'class') {
      const lib = m.library.replace(/^drishti-/, '');
      assert.ok(w.plain.indexOf("Drishti.elements.load('" + m.library + "')") >= 0, x.id);
      code.FORMS.forEach((f) => assert.ok(norm(w[f]).indexOf(norm(code.fnText(x.create)).replace(/^function create/, 'function')) >= 0 || norm(w[f]).indexOf(norm(code.fnParts(x.create).body)) >= 0, x.id + ' ' + f + ' prints create'));
      void lib;
      return;
    }
    const flat = code.flatValues(x, G, marker);
    w.bindings.filter((b) => b.kind !== 'after').forEach((b) => {
      const value = vm.runInNewContext('(' + b.text + ')', { data: DATA, Drishti: {}, console });
      same(value, flat[b.name], x.id + ' ' + b.name);
      if (b.kind !== 'attr') {
        ['react', 'vue', 'angular', 'svelte'].forEach((f) => assert.ok(norm(w[f]).indexOf(norm(b.text)) >= 0, x.id + ': ' + f + ' prints ' + b.name + ' as the plain form does'));
      }
    });
    const row = KIT_ELEMENTS.find((r) => r.tag === m.tag);
    assert.ok(w.react.indexOf('const { ' + row.name + ' } = reactKit(React);') >= 0 && w.react.indexOf('<' + row.name) >= 0, x.id + ' react');
    assert.ok(w.vue.indexOf('<' + row.name) >= 0 && w.svelte.indexOf('<' + row.name) >= 0 && w.angular.indexOf('<' + m.tag) >= 0, x.id + ' names the component');
    assert.ok(w.angular.indexOf('imports: [' + row.name + ']') >= 0, x.id + ' angular imports the directive');
    m.binds.forEach((b) => {
      if (b.kind === 'attr') {
        if (code.isRef(b.value) || b.value === false || b.value === null) { return; }
        assert.ok(w.plain.indexOf(' ' + b.attr) >= 0 && w.vue.indexOf(' ' + b.attr) >= 0 && w.angular.indexOf(' ' + b.attr) >= 0, x.id + ': attribute ' + b.attr);
        assert.ok(w.react.indexOf(' ' + b.name) >= 0 && w.svelte.indexOf(' ' + b.name) >= 0, x.id + ': attribute ' + b.name + ' (camelCase in React and Svelte)');
      } else if (b.kind === 'prop') {
        assert.ok(w.react.indexOf(b.name + '={' + b.name + '}') >= 0 && w.vue.indexOf(':' + b.name + '="' + b.name + '"') >= 0 && w.angular.indexOf('[' + b.name + ']="' + b.name + '"') >= 0 && w.svelte.indexOf('{' + b.name + '}') >= 0, x.id + ': property ' + b.name);
      } else {
        assert.ok(row.events.indexOf(b.event) >= 0 || row.events.some((e) => e.indexOf('<') >= 0) || /^drishti-(grid|chart)$/.test(m.tag), x.id + ': ' + b.event);
        assert.ok(w.react.indexOf(b.name + '={' + b.name + '}') >= 0 && w.vue.indexOf('@' + b.local + '="' + b.name + '"') >= 0 && w.svelte.indexOf('{' + b.name + '}') >= 0, x.id + ': handler ' + b.name);
        assert.ok(b.own ? w.angular.indexOf('(drishti' + b.name.slice(2) + ')="' + b.name + '($event)"') >= 0 : w.angular.indexOf(b.name + ': this.' + b.name) >= 0, x.id + ': angular ' + b.name);
      }
    });
    if (x.after) { code.FORMS.forEach((f) => assert.ok(norm(w[f]).indexOf(norm(code.fnParts(x.after) ? code.fnParts(x.after).body : '')) >= 0, x.id + ' ' + f + ' runs after')); }
  });
});

test('the plain form\'s script and the Vue and Svelte scripts parse', () => {
  const script = (text, open, close) => { const a = text.indexOf(open), b = text.lastIndexOf(close); return text.slice(a + open.length, b); };
  EXAMPLES.forEach(({ x }) => {
    const w = code.write(x, G);
    const plain = w.plain.split('<script>').slice(1).join('<script>').replace(/<\/script>\s*$/, '');
    assert.doesNotThrow(() => new vm.Script(plain), x.id + ' plain');
    assert.doesNotThrow(() => new vm.Script('(async () => {' + script(w.vue, '<script setup>', '</script>').replace(/^import .*$/gm, '') + '\n})'), x.id + ' vue');
    assert.doesNotThrow(() => new vm.Script('(async () => {' + script(w.svelte, '<script>', '</script>').replace(/^\s*import .*$/gm, '') + '\n})'), x.id + ' svelte');
  });
});

/* The React form type-checked against the kits' declarations, where the test tools are present (kits-peers.test.mjs reads the same folders). */
const PEERS = (process.env.DRISHTI_KIT_PEERS || '').split(delimiter).filter(Boolean);
const peer = (n) => PEERS.find((f) => existsSync(join(f, n, 'package.json'))) || null;
const noTs = ['typescript', '@types/react'].filter((n) => !peer(n));
test('the React form type-checks against the kits\' declarations', { skip: noTs.length ? 'DRISHTI_KIT_PEERS does not hold ' + noTs.join(', ') + ': the React forms are not type-checked here; nothing is fetched' : false }, () => {
  const ts = createRequire(join(peer('typescript'), 'typescript', 'package.json'))('typescript');
  const dir = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'drishti-examples-ts-'));
  try {
    const files = EXAMPLES.filter(({ x }) => x.element).map(({ x }) => { const f = join(dir, x.id + '.tsx'); writeFileSync(f, code.write(x, G).react.replace('export function Example({ data })', 'export function Example({ data }: { data: any })')); return f; });
    const kits = join(ROOT, 'elements', 'drishti-kits', 'src');
    const program = ts.createProgram(files, { strict: true, noImplicitAny: false, noEmit: true, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler, types: [], lib: ['lib.es2022.d.ts', 'lib.dom.d.ts'],
      paths: { 'react': [join(peer('@types/react'), '@types/react')], 'react/*': [join(peer('@types/react'), '@types/react', '*')], '@drishti/elements/kits/react': [join(kits, 'drishti_kits-react.d.ts')] } });
    const found = ts.getPreEmitDiagnostics(program).map((d) => (d.file ? d.file.fileName.split('/').pop() + ' ' : '') + ts.flattenDiagnosticMessageText(d.messageText, ' '));
    assert.deepEqual(found, []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('the Vue, Angular and Svelte forms are not compiled here: running them in the frameworks needs test-only copies of their compilers (an owner decision)', { skip: 'by name: Vue, Angular and Svelte compilers are not vendored' }, () => {});
