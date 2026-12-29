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
/* drishti-kits with Angular and Svelte from the application's side (local node_modules folders named by DRISHTI_KIT_PEERS; nothing is fetched and
   nothing of them is shipped): the typed Angular directives run in a real Angular (its JIT compiler reads their partial declarations, as a test
   runner does) on a real Elements custom element (<drishti-inert> of drishti-views-core) in a jsdom page; every generated Svelte component compiles
   with the real Svelte compiler, draws on a server and in a page; the declarations of both compile under strict TypeScript and refuse a wrong
   value. Each framework's tests are skipped when its packages are not in the folders (and must run in CI, which pins them as test tools). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire, register } from 'node:module';
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, delimiter } from 'node:path';
import { tmpdir } from 'node:os';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const KITS = join(ROOT, 'elements', 'drishti-kits', 'src');
const FOLDERS = (process.env.DRISHTI_KIT_PEERS || '').split(delimiter).filter(Boolean);
const home = (name) => FOLDERS.find((f) => existsSync(join(f, name, 'package.json'))) || null;
const where = (name) => join(home(name), name);
const lacking = (names) => names.filter((n) => !home(n));
const skipping = (names) => {
  const m = lacking(names);
  return m.length && !process.env.CI ? 'DRISHTI_KIT_PEERS does not hold ' + m.join(', ') + '; nothing is fetched' : false;
};
const NG = ['@angular/core', '@angular/compiler', '@angular/common', '@angular/platform-browser', 'rxjs', 'tslib', 'jsdom', 'typescript'];
const SV = ['svelte', 'jsdom', 'typescript'];
const skipNg = skipping(NG), skipSv = skipping(SV);

test('Angular and Svelte are there when CI runs (it pins them as test tools)', { skip: process.env.CI ? false : 'not CI' }, () => {
  assert.deepEqual(lacking([...NG, ...SV]), []);
});

/* A module of the kits (or a compiled component) imports its framework by name, as an application's build resolves it: the name resolves in the
   folder that holds it. */
const ROOTS = ['@angular/core', '@angular/compiler', '@angular/common', '@angular/platform-browser', 'rxjs', 'tslib', 'svelte'];
const map = Object.fromEntries(ROOTS.filter(home).map((n) => [n, pathToFileURL(join(home(n), n, 'drishti-kits-peers.mjs')).href]));
register('data:text/javascript,' + encodeURIComponent(
  'let map = {};\nexport function initialize(d) { map = d.map; }\n'
  + 'export async function resolve(s, c, next) { const r = s.split("/").slice(0, s.startsWith("@") ? 2 : 1).join("/");'
  + ' return map[r] ? next(s, { ...c, parentURL: map[r] }) : next(s, c); }\n'), { data: { map } });
const req = (name) => createRequire(join(where(name.startsWith('@') ? name.split('/').slice(0, 2).join('/') : name.split('/')[0]), 'x.cjs'))(name);
const imp = (name) => import(name);

let page = null;
function openPage() {
  if (page) { return page; }
  const { JSDOM } = req('jsdom');
  const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { pretendToBeVisual: true });
  for (const k of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'Text', 'Comment', 'CustomEvent', 'Event', 'MutationObserver', 'SVGElement',
    'DocumentFragment', 'navigator', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame']) {
    Object.defineProperty(globalThis, k, { value: k === 'window' ? dom.window : (typeof dom.window[k] === 'function' && /^[a-z]/.test(k) ? dom.window[k].bind(dom.window) : dom.window[k]),
      configurable: true, writable: true });
  }
  page = dom.window;
  return page;
}
async function inert(w) {
  const V = await import('../../elements/drishti-views-core/src/drishti_index.js');
  if (!w.customElements.get('drishti-inert')) { V.install(w); }
}
const settle = () => new Promise((r) => setTimeout(r, 0));

let declared = null;
function declarations() {
  if (declared) { return declared; }
  declared = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'drishti-kits-dts-'));
  const r = spawnSync(process.env.DRISHTI_PYTHON || 'python3', [join(ROOT, 'tests', 'support', 'drishti_kits_declarations.py'), declared], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return declared;
}
function compile(files, paths) {
  const ts = req('typescript');
  const options = { strict: true, noImplicitAny: true, noEmit: true, skipLibCheck: true, types: [], experimentalDecorators: true,
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'], paths: Object.assign({ '@drishti/elements/*': [join(declarations(), 'pkg', '*')] }, paths) };
  const program = ts.createProgram(files, options);
  return ts.getPreEmitDiagnostics(program).map((d) => (d.file ? d.file.fileName.split('/').slice(-2).join('/') + ':' + (d.file.getLineAndCharacterOfPosition(d.start).line + 1) + ' ' : '')
    + 'TS' + d.code + ' ' + ts.flattenDiagnosticMessageText(d.messageText, ' '));
}
function done() { if (declared) { rmSync(declared, { recursive: true, force: true }); declared = null; } }

test('Angular: a typed directive binds static attributes, inputs and outputs through the one binding; destroy lets go', { skip: skipNg }, async () => {
  const w = openPage();
  await imp('@angular/compiler');
  const ng = await imp('@angular/core');
  const { createApplication } = await imp('@angular/platform-browser');
  const K = await import('../../elements/drishti-kits/src/drishti_kits-angular.js');
  class Host { constructor() { this.text = 'hello world'; this.cut = []; this.handlers = {}; } }
  ng.Component({ selector: 'app-host', standalone: true, imports: [K.DRISHTI_ELEMENTS],
    template: '<drishti-inert label="Note" max="5" markup="plain" class="note" [text]="text" [handlers]="handlers" (drishtiInertTruncated)="cut.push($event)"></drishti-inert>' })(Host);
  const zoneless = ng.provideZonelessChangeDetection || ng.provideExperimentalZonelessChangeDetection;
  const app = await createApplication({ providers: [zoneless()] });
  const hostEl = w.document.createElement('app-host');
  w.document.body.appendChild(hostEl);
  const ref = ng.createComponent(Host, { environmentInjector: app.injector, hostElement: hostEl });
  app.attachView(ref.hostView);
  ref.changeDetectorRef.detectChanges();
  const el = hostEl.querySelector('drishti-inert');
  assert.deepEqual([el.getAttribute('label'), el.getAttribute('max'), el.className], ['Note', '5', 'note'], 'static attributes are on the tag');
  assert.equal(Object.prototype.hasOwnProperty.call(el, 'text'), false, 'no own property set before the definition (it would hide the setter)');
  await inert(w);
  await settle();
  assert.equal(el.text, 'hello world');
  assert.deepEqual(ref.instance.cut.at(-1), { length: 11, shown: 5 }, 'the output emits the event\'s detail');
  assert.ok(el.classList.contains('dv-inert') && el.classList.contains('note'));
  ref.instance.text = 'hi there, a longer text';
  ref.changeDetectorRef.detectChanges();
  assert.equal(el.text, 'hi there, a longer text');
  const before = ref.instance.cut.length;
  ref.destroy();
  el.dispatchEvent(new w.CustomEvent('drishti:inert-truncated', { detail: {} }));
  assert.equal(ref.instance.cut.length, before, 'destroy takes the listener off');
  app.destroy();
});

test('Angular declarations under strict TypeScript: the starter compiles, a wrong value is refused', { skip: skipNg }, () => {
  const dir = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'drishti-kits-ng-'));
  const paths = { '@angular/core': [where('@angular/core')], 'rxjs': [where('rxjs')], '@drishti/elements/kits/angular': [join(KITS, 'drishti_kits-angular.d.ts')] };
  try {
    assert.deepEqual(compile([join(ROOT, 'docs', 'kits', 'angular', 'src', 'app.component.ts')], paths), []);
    const bad = join(dir, 'bad.ts');
    writeFileSync(bad, "import { DrishtiGrid, DrishtiInert } from '@drishti/elements/kits/angular';\n"
      + "declare const g: DrishtiGrid; declare const i: DrishtiInert;\n"
      + "g.options = { columns: 'not columns' };\ni.label = { no: 1 };\nconst e: HTMLInputElement = g.element;\n");
    const found = compile([bad], paths);
    assert.equal(found.length, 3, found.join('\n'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
    done();
  }
});

/* The generated components compiled by the real compiler into a scratch folder, importing the kit's entry where it is. */
function compiled(dir, generate) {
  const { compile: svelte } = req('svelte/compiler');
  const entry = pathToFileURL(join(KITS, 'drishti_index.js')).href;
  const out = {};
  readdirSync(KITS).filter((f) => f.endsWith('.svelte')).forEach((f) => {
    const r = svelte(readFileSync(join(KITS, f), 'utf8'), { filename: f, generate: generate });
    assert.deepEqual(r.warnings.map((x) => x.code), [], f);
    const file = join(dir, f.replace(/\.svelte$/, '.' + generate + '.mjs'));
    writeFileSync(file, r.js.code.split("'./drishti_index.js'").join(JSON.stringify(entry)));
    out[f] = pathToFileURL(file).href;
  });
  return out;
}
function hostComponent(dir, generate, inner) {
  const { compile: svelte } = req('svelte/compiler');
  const src = '<script>\n  import DrishtiInert from ' + JSON.stringify(inner) + ';\n  let { cut = [] } = $props();\n  let text = $state(\'hello world\');\n'
    + '  let element = $state(null);\n  export function setText(t) { text = t; }\n  export function el() { return element; }\n</script>\n'
    + '<DrishtiInert label="Note" max={5} markup="plain" class="note" data-k="v" {text} bind:element onInertTruncated={(d) => cut.push(d)} />\n';
  const file = join(dir, 'host.' + generate + '.mjs');
  writeFileSync(file, svelte(src, { filename: 'host.svelte', generate: generate }).js.code);
  return pathToFileURL(file).href;
}

test('Svelte: every generated component compiles; on a server the tag has its attributes and no property', { skip: skipSv }, async () => {
  openPage();
  const dir = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'drishti-kits-sv-'));
  try {
    const made = compiled(dir, 'server');
    const { render } = await imp('svelte/server');
    const host = (await import(hostComponent(dir, 'server', made['drishti_kits-svelte-drishti-inert.svelte']))).default;
    const { body } = render(host, { props: {} });
    assert.match(body, /<drishti-inert label="Note" max="5" markup="plain" data-k="v"[^>]*>/);
    assert.doesNotMatch(body, /hello world|object Object|class=/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Svelte 5: props, handlers, bind:element, updates and unmount on a real element', { skip: skipSv }, async () => {
  const w = openPage();
  const dir = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'drishti-kits-sv-'));
  try {
    const made = compiled(dir, 'client');
    const { mount, unmount, flushSync } = await imp('svelte');
    const Host = (await import(hostComponent(dir, 'client', made['drishti_kits-svelte-drishti-inert.svelte']))).default;
    const target = w.document.createElement('div');
    w.document.body.appendChild(target);
    const cut = [];
    const app = mount(Host, { target: target, props: { cut: cut } });
    flushSync();
    const el = target.querySelector('drishti-inert');
    assert.equal(app.el(), el, 'bind:element gives the element');
    assert.deepEqual([el.getAttribute('label'), el.getAttribute('max'), el.getAttribute('data-k')], ['Note', '5', 'v']);
    await inert(w);
    await settle();
    assert.equal(el.text, 'hello world');
    assert.deepEqual(cut.at(-1), { length: 11, shown: 5 });
    assert.ok(el.classList.contains('dv-inert') && el.classList.contains('note'), 'class is added; the element\'s own class stays');
    app.setText('hi');
    flushSync();
    assert.equal(el.text, 'hi');
    const before = cut.length;
    unmount(app);
    el.dispatchEvent(new w.CustomEvent('drishti:inert-truncated', { detail: {} }));
    assert.equal(cut.length, before, 'unmount takes the listener off');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Svelte declarations under strict TypeScript: a right value compiles, a wrong one is refused', { skip: skipSv }, () => {
  const dir = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'drishti-kits-svts-'));
  const paths = { 'svelte': [where('svelte')], '@drishti/elements/kits/svelte': [join(KITS, 'drishti_kits-svelte.d.ts')] };
  try {
    const good = join(dir, 'good.ts'), bad = join(dir, 'bad.ts');
    const head = "import type { ComponentProps } from 'svelte';\nimport { DrishtiGrid, DrishtiInert } from '@drishti/elements/kits/svelte';\n";
    writeFileSync(good, head + "export const p: ComponentProps<typeof DrishtiGrid> = { layout: 'panel', options: { columns: [] }, onReady: (d) => d, class: 'x' };\n");
    writeFileSync(bad, head + "export const p: ComponentProps<typeof DrishtiGrid> = { options: { columns: 'not columns' } };\n"
      + "export const q: ComponentProps<typeof DrishtiInert> = { label: { no: 1 } };\n");
    assert.deepEqual(compile([good], paths), []);
    const found = compile([bad], paths);
    assert.equal(found.length, 2, found.join('\n'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
    done();
  }
});
