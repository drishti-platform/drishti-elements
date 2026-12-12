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
/* drishti-core 3.4: the key registry (ELM-002), the API client's error hook (ELM-012), the route state, the command line, the application
   shell, the as-of value and control (ELM-007) and the figure tile, under Node on a minimal document. Layout, focus and contrast are in
   test_elements_shell_browser.py. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C_0 from '../../elements/drishti-app/src/drishti_index.js';
import * as C_1 from '../../elements/drishti-kernel/src/drishti_index.js';
import * as C_2 from '../../elements/drishti-keys/src/drishti_index.js';
import * as C_3 from '../../elements/drishti-resize/src/drishti_index.js';
import * as C_4 from '../../elements/drishti-values/src/drishti_index.js';
import * as C_5 from '../../elements/drishti-visual/src/drishti_index.js';
const C = { ...C_0, ...C_1, ...C_2, ...C_3, ...C_4, ...C_5 };
import { makeDoc, keyEvent } from '../support/fake_dom.mjs';

const tick = (ms) => new Promise((r) => setTimeout(r, ms || 0));

/* ---------------- Keys ---------------- */
test('keys: a chord runs its binding, unregister takes it off, Mod is Ctrl or Meta', () => {
  const k = C.createKeys(), seen = [];
  const off = k.register({ id: 'a', keys: ['Mod+K'], run: () => seen.push('a') });
  assert.equal(k.handle(keyEvent('k', { ctrlKey: true })), true);
  assert.equal(k.handle(keyEvent('k')), false);
  off();
  assert.equal(k.handle(keyEvent('k', { ctrlKey: true })), false);
  assert.deepEqual(seen, ['a']);
  const mac = C.createKeys({ mac: true });
  mac.register({ id: 'm', keys: 'Mod+K', run: () => seen.push('m') });
  assert.equal(mac.handle(keyEvent('k', { metaKey: true })), true);
});

test('keys: a second claim of a chord in one scope and area throws and names both ids', () => {
  const k = C.createKeys();
  k.register({ id: 'first', keys: ['Ctrl+S'], run() {} });
  assert.throws(() => k.register({ id: 'second', keys: ['ctrl+s'], run() {} }), (e) => /first/.test(e.message) && /second/.test(e.message) && /Ctrl\+S/.test(e.message));
  assert.throws(() => k.register({ id: 'first', keys: ['F2'], run() {} }), /registered already/);
  k.register({ id: 'other.scope', keys: ['Ctrl+S'], scope: 'dialog', run() {} });          // another scope: allowed
  k.register({ id: 'other.area', keys: ['Ctrl+S'], area: 'grid', run() {} });              // another area: allowed
  assert.throws(() => k.register({ id: 'x', keys: ['F3'], scope: 'nowhere', run() {} }), /scope nowhere/);
  k.register({ id: 'seq', keys: ['G P'], run() {} });
  assert.throws(() => k.register({ id: 'g', keys: ['G'], run() {} }), (e) => /seq/.test(e.message) && /start of/.test(e.message));
});

test('keys: the most specific active scope wins; a failing when lets the next one have the key', () => {
  const k = C.createKeys(), seen = [];
  k.register({ id: 'g', keys: ['Escape'], scope: 'global', run: () => seen.push('global') });
  k.register({ id: 's', keys: ['Escape'], scope: 'screen', run: () => seen.push('screen') });
  k.register({ id: 'd', keys: ['Escape'], scope: 'dialog', when: () => seen.length < 5, run: () => seen.push('dialog') });
  k.handle(keyEvent('Escape'));                              // the dialog and screen scopes are not active
  assert.deepEqual(seen, ['global']);
  const leaveScreen = k.enter('screen');
  k.handle(keyEvent('Escape'));
  const leaveDialog = k.enter('dialog');
  k.handle(keyEvent('Escape'));
  assert.deepEqual(seen, ['global', 'screen', 'dialog']);
  leaveDialog(); leaveScreen();
  const doc = makeDoc(), panel = doc.createElement('div');
  panel.setAttribute('data-keys-scope', 'screen');
  k.handle(keyEvent('Escape', { target: panel }));
  assert.equal(seen[3], 'screen');
});

test('keys: an area restricts a binding, a text field keeps its keys unless typing is allowed', () => {
  const doc = makeDoc(), k = C.createKeys(), seen = [];
  const grid = doc.createElement('div'), input = doc.createElement('input'), plain = doc.createElement('div');
  grid.setAttribute('data-keys-area', 'grid');
  k.register({ id: 'grid.copy', keys: ['Mod+C'], area: 'grid', run: () => seen.push('copy') });
  k.register({ id: 'help', keys: ['?'], run: () => seen.push('help') });
  k.register({ id: 'palette', keys: ['Mod+K'], typing: true, run: () => seen.push('palette') });
  assert.equal(k.handle(keyEvent('c', { ctrlKey: true, target: plain })), false);
  assert.equal(k.handle(keyEvent('c', { ctrlKey: true, target: grid })), true);
  assert.equal(k.handle(keyEvent('?', { target: input })), false);
  assert.equal(k.handle(keyEvent('k', { ctrlKey: true, target: input })), true);
  assert.deepEqual(seen, ['copy', 'palette']);
});

test('keys: a sequence runs on its last press, a stray key or the time-out forgets it', async () => {
  const k = C.createKeys({ timeout: 30 }), seen = [];
  k.register({ id: 'go.p', keys: ['G P'], run: () => seen.push('p') });
  k.register({ id: 'go.t', keys: ['G T'], run: () => seen.push('t') });
  assert.equal(k.handle(keyEvent('g')), true);
  assert.equal(k.handle(keyEvent('p')), true);
  assert.deepEqual(seen, ['p']);
  k.handle(keyEvent('g')); k.handle(keyEvent('x'));
  assert.deepEqual(seen, ['p']);
  k.handle(keyEvent('g'));
  await tick(60);
  assert.equal(k.handle(keyEvent('t')), false);
  k.handle(keyEvent('g')); k.handle(keyEvent('t'));
  assert.deepEqual(seen, ['p', 't']);
});

test('keys: list gives rows for a sheet and the palette; keymapCommands skips sequences', () => {
  const k = C.createKeys();
  k.register({ id: 'palette.open', keys: ['Mod+K', 'Meta+K'], group: 'Help', description: 'The command palette', run() {} });
  k.register({ id: 'go.p', keys: ['G P'], group: 'Go', description: 'Go to the page', scope: 'screen', run() {} });
  const rows = k.list();
  assert.deepEqual(rows.map((r) => r.keys), [['Ctrl+K', 'Meta+K'], ['G then P']]);
  assert.equal(rows[1].scope, 'screen');
  const cmds = C.keymapCommands(k, makeDoc());
  assert.deepEqual(cmds.map((c) => c.id), []);          // palette.open is the palette's own; the sequence cannot be fired as one chord
});

test('keys: install listens on a target and dispose lets go', () => {
  const doc = makeDoc(), k = C.createKeys(), seen = [];
  k.register({ id: 'cap', keys: ['F1'], capture: true, run: () => seen.push('cap') });
  k.register({ id: 'bub', keys: ['F2'], run: () => seen.push('bub') });
  k.install(doc);
  doc.listeners.keydown.forEach((f) => f(keyEvent('F1')));
  doc.listeners.keydown.forEach((f) => f(keyEvent('F2')));
  assert.deepEqual(seen, ['cap', 'bub']);
  k.dispose();
  assert.equal(doc.listeners.keydown.length, 0);
});

/* ---------------- ApiClient errorFrom ---------------- */
test('api: errorFrom reads an error in the server\'s own shape; null leaves it to the two known shapes', async () => {
  const answer = (status, body) => () => Promise.resolve({ ok: false, status: status, text: () => Promise.resolve(JSON.stringify(body)) });
  const own = new C.ApiClient({ fetch: answer(422, { fault: { id: 'F-9', why: 'No such desk', rows: [1] } }), retries: 0,
    errorFrom: (b) => (b.fault ? { code: b.fault.id, detail: b.fault.why, issues: b.fault.rows } : null) });
  await assert.rejects(own.get('/x'), (e) => e.message === 'F-9 No such desk' && e.code === 'F-9' && e.detail === 'No such desk' && e.issues[0] === 1 && e.status === 422);
  const known = new C.ApiClient({ fetch: answer(400, { code: 'E-1', detail: 'Bad' }), retries: 0, errorFrom: () => null });
  await assert.rejects(known.get('/x'), (e) => e.message === 'E-1 Bad');
  const plain = new C.ApiClient({ fetch: answer(400, { x: 1 }), retries: 0, errorFrom: (b, s) => 'Refused with ' + s });
  await assert.rejects(plain.get('/x'), (e) => e.message === 'Refused with 400');
});

test('api: an as-of value object sends the headers the host names; live sends none', async () => {
  const sent = [];
  const f = (u, init) => { sent.push(init.headers); return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('{}') }); };
  let v = { date: '2026-11-27', instant: '2026-11-27T16:00:00Z' };
  const c = new C.ApiClient({ fetch: f, asOf: () => v, asOfHeaders: (x) => C.asOfHeaders(x, { date: 'X-D', instant: 'X-K' }) });
  await c.get('/a'); v = 'live'; await c.get('/b');
  assert.equal(sent[0]['X-D'], '2026-11-27'); assert.equal(sent[0]['X-K'], '2026-11-27T16:00:00Z');
  assert.equal(sent[1]['X-D'], undefined); assert.equal(sent[1]['X-Drishti-As-Of'], undefined);
});

/* ---------------- route state ---------------- */
test('routeState: a state round-trips, damage restores to null, the address keeps other parameters', () => {
  const s = { tab: 'risk', filter: { desk: 'Rates' }, note: 'é中' };
  assert.deepEqual(C.restoreRoute(C.serializeRoute(s)), s);
  assert.match(C.serializeRoute(s), /^[A-Za-z0-9_-]+$/);
  assert.equal(C.serializeRoute({}), '');
  ['', null, '%%%', 'e30x', C.serializeRoute({ a: 1 }).slice(0, -3) + '!!'].forEach((bad) => assert.equal(C.restoreRoute(bad), null));
  assert.equal(C.restoreRoute(Buffer.from('[1,2]').toString('base64url')), null);
  assert.throws(() => C.serializeRoute({ big: 'x'.repeat(5000) }), /at most/);
  assert.throws(() => C.serializeRoute('x'), /object/);
  const win = { location: { href: 'https://h.example/app?q=1#top' }, history: { calls: [], replaceState(a, b, u) { this.calls.push(['replace', u]); win.location.href = 'https://h.example' + u; }, pushState(a, b, u) { this.calls.push(['push', u]); win.location.href = 'https://h.example' + u; } },
    addEventListener(t, f) { this.l = f; }, removeEventListener() { this.l = null; } };
  const r = C.routeState(win, { param: 'v' });
  assert.equal(r.read(), null);
  r.write({ tab: 'x' });
  assert.match(win.location.href, /^https:\/\/h\.example\/app\?q=1&v=[\w-]+#top$/);
  assert.deepEqual(r.read(), { tab: 'x' });
  r.write({}, { push: true });
  assert.equal(win.location.href, 'https://h.example/app?q=1#top');
  assert.deepEqual(win.history.calls.map((c) => c[0]), ['replace', 'push']);
  let heard; r.onChange((st) => { heard = st; }); r.write({ a: 1 }); win.l(); assert.deepEqual(heard, { a: 1 });
});

/* ---------------- command line ---------------- */
test('commandLine: mnemonics run with their argument, history keeps the words, words are unique', async () => {
  const doc = makeDoc(), ran = [];
  const cl = C.commandLine(doc, { mnemonics: [{ word: 'VAR', arg: { name: 'desk', required: true }, title: 'Open the VaR of a desk', go: (a) => ran.push(['VAR', a]) },
    { word: 'HOME', title: 'Home', go: () => ran.push(['HOME']) }] });
  doc.body.appendChild(cl.el);
  assert.throws(() => cl.register({ word: 'var', title: 'again', go() {} }), /registered already/);
  assert.throws(() => cl.register({ word: 'two words', go() {} }), /needs a word/);
  assert.deepEqual(await cl.run('var rates-7'), { ok: true, kind: 'mnemonic', message: null });
  assert.deepEqual(ran, [['VAR', 'rates-7']]);
  const miss = await cl.run('VAR');
  assert.equal(miss.kind, 'missing'); assert.match(miss.message, /VAR needs desk/);
  assert.equal(cl.input.getAttribute('aria-invalid'), 'true');
  assert.match((await cl.run('NOPE')).message, /No command NOPE/);
  await cl.run('home');
  assert.deepEqual(cl.history(), ['home', 'var rates-7']);
  assert.deepEqual(cl.mnemonics().map((m) => m.word), ['HOME', 'VAR']);
});

test('commandLine: unknown words go to the fallback; suggestions come from the host; the list is an ARIA combobox', async () => {
  const doc = makeDoc(), ran = [];
  const cl = C.commandLine(doc, { mnemonics: [{ word: 'VAR', arg: 'desk', title: 'VaR', go: (a) => ran.push('VAR ' + a) }, { word: 'VOL', title: 'Volatility', go: () => ran.push('VOL') }],
    fallback: (t) => ran.push('search ' + t), suggest: (t) => Promise.resolve([{ title: 'Trade ' + t, detail: 'Trade', go: () => ran.push('trade ' + t) }]) });
  doc.body.appendChild(cl.el); cl.input.focus();
  assert.equal(cl.input.getAttribute('role'), 'combobox');
  cl.input.value = 'v'; cl.input.dispatch('input');
  assert.deepEqual(cl.list.querySelectorAll('[role="option"]').map((o) => o.find('.drishti-cmdline-title').textContent), ['VAR <desk>', 'VOL']);
  assert.equal(cl.input.getAttribute('aria-expanded'), 'true');
  cl.input.dispatch('keydown', { key: 'ArrowDown' });
  assert.equal(cl.input.getAttribute('aria-activedescendant'), cl.list.querySelectorAll('[role="option"]')[0].id);
  cl.input.dispatch('keydown', { key: 'ArrowDown' }); cl.input.dispatch('keydown', { key: 'Enter' });
  await tick(5);
  assert.deepEqual(ran, ['VOL']);
  cl.input.value = 'ABC-12'; cl.input.dispatch('input');
  await tick(5);
  assert.deepEqual(cl.list.querySelectorAll('[role="option"]').map((o) => o.find('.drishti-cmdline-title').textContent), ['Trade ABC-12']);
  cl.input.dispatch('keydown', { key: 'ArrowDown' }); cl.input.dispatch('keydown', { key: 'Enter' }); await tick(5);
  assert.deepEqual(ran, ['VOL', 'trade ABC-12']);
  cl.input.value = 'plain words'; cl.go.click(); await tick(5);
  assert.deepEqual(ran.slice(-1), ['search plain words']);
  cl.input.value = ''; cl.input.dispatch('input');
  assert.equal(cl.list.querySelectorAll('[role="option"]').length, 3);       // the history, newest first
});

/* ---------------- as-of ---------------- */
test('asOf: one value, normalized, compared, told in words, mapped to the host\'s headers', () => {
  assert.equal(C.normalizeAsOf(null), 'live'); assert.equal(C.normalizeAsOf({}), 'live'); assert.equal(C.normalizeAsOf('live'), 'live');
  assert.deepEqual(C.normalizeAsOf('2026-11-27'), { date: '2026-11-27' });
  assert.deepEqual(C.normalizeAsOf('2026-11-27T16:00:00Z'), { instant: '2026-11-27T16:00:00Z' });
  assert.deepEqual(C.normalizeAsOf({ position: 4812, date: '' }), { position: '4812' });
  ['2026-13-40', 'yesterday', { when: 1 }, { instant: '2026-11-27 16:00' }].forEach((bad) => assert.throws(() => C.normalizeAsOf(bad)));
  assert.equal(C.isHistorical('live'), false); assert.equal(C.isHistorical({ date: '2026-11-27' }), true);
  assert.equal(C.asOfEquals('2026-11-27', { date: '2026-11-27' }), true);
  assert.equal(C.asOfLabel('live'), 'Live'); assert.equal(C.asOfLabel('2026-11-27'), 'As of 2026-11-27');
  assert.equal(C.asOfLabel({ instant: '2026-11-27T16:00:05Z' }), 'As of 2026-11-27 16:00 UTC');
  assert.equal(C.asOfLabel({ date: '2026-11-27', position: 'p9' }), 'As of 2026-11-27 and position p9');
  assert.deepEqual(C.asOfHeaders({ date: '2026-11-27', position: 'p9' }, { date: 'X-D' }), { 'X-D': '2026-11-27' });
  assert.deepEqual(C.asOfHeaders('live', { date: 'X-D' }), {});
});

test('asOf control: one bus event per change, step, slider, live toggle, snap, play, keys', () => {
  const doc = makeDoc(), bus = C.createBus(), seen = [];
  bus.on('asof.changed', (p) => seen.push(p));
  const a = C.asOfControl(doc, { bus: bus, min: '2026-11-23', max: '2026-11-27', markers: [{ at: '2026-11-25', label: 'Close' }] });
  assert.equal(a.get(), 'live'); assert.equal(a.historical, false);
  assert.equal(a.live.getAttribute('aria-pressed'), 'true');
  assert.equal(a.slider.getAttribute('max'), '4');
  assert.equal(a.marks.children.length, 1);
  assert.equal(a.set('2026-11-25'), true);
  assert.equal(a.set({ date: '2026-11-25' }), false);                        // same value: no event
  assert.equal(seen.length, 1);
  assert.deepEqual([seen[0].value, seen[0].previous, seen[0].live, seen[0].actionsDisabled, seen[0].source], [{ date: '2026-11-25' }, 'live', false, true, 'api']);
  assert.equal(a.slider.value, '2');
  a.step(-1); assert.deepEqual(a.get(), { date: '2026-11-24' });
  a.step(10); assert.deepEqual(a.get(), { date: '2026-11-27' });
  a.slider.value = '0'; a.slider.dispatch('input'); assert.deepEqual(a.get(), { date: '2026-11-23' });
  assert.equal(seen[seen.length - 1].source, 'slider');
  a.live.click(); assert.equal(a.get(), 'live'); assert.equal(seen[seen.length - 1].historical, false);
  a.live.click(); assert.deepEqual(a.get(), { date: '2026-11-23' });          // back to the last past value
  a.field.value = '2026-11-26'; a.field.dispatch('change'); assert.deepEqual(a.get(), { date: '2026-11-26' });
  assert.equal(a.words.textContent, 'As of 2026-11-26');
  const root = doc.createElement('div'); a.mark(root); assert.equal(root.hasAttribute('data-asof-historical'), true);
  a.set('live'); assert.equal(root.hasAttribute('data-asof-historical'), false);
  const snapped = C.asOfControl(doc, { bus: C.createBus(), min: '2026-11-23', max: '2026-11-27', snap: (v) => (v.date === '2026-11-28' ? { date: '2026-11-27' } : v) });
  snapped.set('2026-11-28'); assert.deepEqual(snapped.get(), { date: '2026-11-27' });
  const keys = C.createKeys(), off = a.bindKeys(keys);
  assert.equal(keys.list().length, 3);
  assert.throws(() => a.bindKeys(keys), /registered already/);
  keys.register; off(); assert.equal(keys.list().length, 0);
  keys.register({ id: 'mine', keys: ['Alt+L'], run() {} });
  assert.throws(() => a.bindKeys(keys), /mine/);
});

test('asOf control: instants step by the given size, positions are the host\'s, Play stops at the newest', () => {
  const doc = makeDoc(), timers = [];
  const real = { si: globalThis.setInterval, ci: globalThis.clearInterval };
  globalThis.setInterval = (f) => { timers.push(f); return timers.length; }; globalThis.clearInterval = () => { timers.length = 0; };
  try {
    const i = C.asOfControl(doc, { bus: C.createBus(), kind: 'instant', min: '2026-11-27T09:00:00Z', max: '2026-11-27T10:00:00Z', step: 'hour' });
    assert.equal(i.slider.getAttribute('max'), '1');
    i.set({ instant: '2026-11-27T09:00:00Z' }); i.step(1); assert.deepEqual(i.get(), { instant: '2026-11-27T10:00:00Z' });
    assert.equal(i.field.getAttribute('type'), 'datetime-local');
    const p = C.asOfControl(doc, { bus: C.createBus(), kind: 'position', positions: [{ id: 'p1', label: 'Open' }, { id: 'p2', label: 'Noon' }, { id: 'p3', label: 'Close' }] });
    assert.throws(() => C.asOfControl(doc, { kind: 'position' }), /positions/);
    p.play(); assert.deepEqual(p.get(), { position: 'p1' }); assert.equal(p.playBtn.getAttribute('aria-pressed'), 'true');
    timers[0](); assert.deepEqual(p.get(), { position: 'p2' });
    timers[0](); assert.deepEqual(p.get(), { position: 'p3' });
    timers[0](); assert.equal(p.playBtn.getAttribute('aria-pressed'), 'false');
    assert.equal(p.words.textContent, 'As of position p3');
  } finally { globalThis.setInterval = real.si; globalThis.clearInterval = real.ci; }
});

/* ---------------- figure ---------------- */
test('figure: label, value, delta in words and tone, a restricted value is the chip, no style attributes', () => {
  C.clearMaskReasons();
  const doc = makeDoc();
  const f = C.figure(doc, { label: 'VaR 99% 1d', value: '82.4', unit: 'USD m', delta: { value: -2.1, text: '-2.1', label: 'prior day', goodWhen: 'down' }, spark: [1, 2, 3], meter: { value: 82, limit: 100 } });
  assert.equal(f.getAttribute('aria-label'), 'VaR 99% 1d');
  assert.equal(f.find('.drishti-figure-value').textContent, '82.4 USD m');
  const d = f.find('.drishti-figure-delta');
  assert.match(d.className, /drishti-figure-good/);
  assert.equal(d.dataset.direction, 'down');
  assert.match(d.textContent, /down against prior day/);
  assert.equal(f.find('meter').getAttribute('aria-label'), 'VaR 99% 1d against its limit');
  assert.equal(C.deltaTone({ value: '+1.5%' }).tone, 'good'); assert.equal(C.deltaTone({ value: 0 }).direction, 'flat'); assert.equal(C.deltaTone({ value: 3, tone: 'bad' }).tone, 'bad');
  const r = C.figure(doc, { label: 'PnL', value: C.restrictedValue('desk'), delta: { value: 1 } });
  assert.equal(r.find('.drishti-mask') !== null, true); assert.equal(r.find('.drishti-figure-delta'), null);
  const link = C.figure(doc, { label: 'Open', value: 3, href: '/trades', notices: [{ id: 'a', text: 'As of 10:04' }] });
  assert.equal(link.tagName, 'A'); assert.equal(link.getAttribute('aria-label'), null); assert.equal(link.find('.drishti-notice').textContent, 'As of 10:04');
  assert.throws(() => C.figure(doc, { value: 1 }), /label/);
  const all = []; const walk = (n) => { all.push(n); n.children.forEach(walk); }; walk(f); walk(r);
  assert.equal(all.some((n) => 'style' in n.attrs), false);
});

/* ---------------- application shell ---------------- */
test('appShell: bar with counts, sub-bar facts and actions, link tabs, footer, notices, state in the address', () => {
  const doc = makeDoc(), heard = [], clicked = [];
  const win = { location: { href: 'https://h.example/app' }, history: { replaceState(a, b, u) { win.location.href = 'https://h.example' + u; }, pushState() {} }, addEventListener() {}, removeEventListener() {} };
  const route = C.routeState(win);
  const sh = C.appShell(doc, { brand: { text: 'Acme', href: '/' }, commandLine: { mnemonics: [{ word: 'HOME', title: 'Home', go() {} }] },
    asOf: { kind: 'date', min: '2026-11-23', max: '2026-11-27', bus: C.createBus() }, route: route,
    bar: [{ id: 'bell', label: 'Alerts', icon: '!', count: 3, run: (i) => clicked.push(i.id) }, { id: 'help', label: 'Help', href: '/help' }],
    subBar: { title: 'Rates desk', facts: [{ label: 'Trades', value: '1,204' }, { label: 'Status', value: 'Late', tone: 'bad' }], actions: [{ id: 'export', label: 'Export', run: () => clicked.push('export') }, { id: 'post', label: 'Post', disabled: true }] },
    tabs: [{ id: 'sum', label: 'Summary', href: '/s' }, { id: 'rsk', label: 'Risk', href: '/r', count: 2 }], current: 'rsk',
    footer: { text: 'Acme 2026', items: [{ text: 'Privacy', href: '/p' }, { text: 'v1' }] }, main: doc.createElement('div') });
  doc.body.appendChild(sh.el);
  sh.on('tab', (e) => heard.push('tab:' + e.id)); sh.on('state', (e) => heard.push('state:' + JSON.stringify(e.state)));
  assert.equal(sh.commandLine instanceof C.CommandLine, true); assert.equal(sh.asOf instanceof C.AsOf, true);
  assert.equal(sh.el.find('header').getAttribute('role'), 'banner');
  const bell = sh.el.find('button.drishti-shell-item');
  assert.equal(bell.getAttribute('aria-label'), 'Alerts, 3'); bell.click(); assert.deepEqual(clicked, ['bell']);
  assert.equal(sh.el.querySelectorAll('a.drishti-shell-item').length, 1);
  assert.equal(sh.el.find('[aria-current="page"]').textContent, 'Risk2');
  sh.el.querySelectorAll('.drishti-shell-tab')[0].click(); assert.deepEqual(heard, ['tab:sum']);
  sh.setCurrent('sum'); assert.equal(sh.el.find('[aria-current="page"]').textContent, 'Summary');
  assert.equal(sh.el.find('.drishti-shell-action[disabled]') !== null || sh.el.querySelectorAll('.drishti-shell-action')[1].disabled === true, true);
  sh.disableActions(true, ['export']); assert.equal(sh.el.querySelectorAll('.drishti-shell-action')[0].disabled, true);
  sh.setCount('bell', 0); assert.equal(sh.el.find('button.drishti-shell-item').getAttribute('aria-label'), 'Alerts');
  assert.equal(sh.el.find('.drishti-shell-foot').querySelectorAll('a').length, 1);
  assert.equal(sh.el.find('main').getAttribute('tabindex'), '-1');
  assert.equal(sh.el.find('.drishti-shell-skip').getAttribute('href'), '#' + sh.main.id);
  sh.setSubBar(null); assert.equal(sh.sub.hidden, true);
  sh.setState({ tab: 'rsk', n: 2 }); sh.setState({ n: null });
  assert.deepEqual(sh.get(), { tab: 'rsk' }); assert.deepEqual(route.read(), { tab: 'rsk' });
  assert.equal(heard[heard.length - 1], 'state:{"tab":"rsk"}');
  const t = sh.notify({ text: 'Loaded', tone: 'good' }); assert.match(t.element.className, /drishti-shell-toast-good/); t.close();
  const again = C.appShell(doc, { route: route }); assert.deepEqual(again.get(), { tab: 'rsk' });   // restored from the address
  sh.destroy(); assert.equal(sh.el.parentNode, null);
});
