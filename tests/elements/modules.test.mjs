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
/* drishti-modules: the module model's data rules, the switcher (filter, keys, picks), My modules cards (switch, refusals, busy, said), the Admin tabs,
   drawer and node strip, the unavailable state, and the first-run setup and checklist, under Node on the minimal document. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../elements/drishti-modules/src/drishti_index.js';
import { makeDoc, keyEvent } from '../support/fake_dom.mjs';

const tick = (ms) => new Promise((r) => setTimeout(r, ms || 0));
const MODS = [
  { id: 'geography', title: 'Geography', family: 'cross-domain', about: 'Countries and cities', landing: '/home/geography', active: true, requires: [] },
  { id: 'energy_markets', title: 'Energy markets', family: 'energy', landing: '/home/energy', active: true, pinned: true, requires: ['geography'] },
  { id: 'energy_analytics_py', title: 'Energy analytics', family: 'energy', landing: '/m/energy_analytics_py/stats', active: false, requires: ['energy_markets'] },
  { id: 'aml', title: 'AML', family: 'financial-crime', active: true }
];
const texts = (el) => el.children.map((c) => c.textContent);

test('model: cross-domain first, then families alphabetical, entries by title; a filter keeps matching words', () => {
  const g = M.groupByFamily(MODS);
  assert.deepEqual(g.map((x) => x.family), ['cross-domain', 'energy', 'financial-crime']);
  assert.deepEqual(g[1].modules.map((m) => m.id), ['energy_analytics_py', 'energy_markets']);
  assert.deepEqual(M.groupByFamily(MODS, 'energy anal').map((x) => x.modules.map((m) => m.id)), [['energy_analytics_py']]);
  assert.equal(M.familyOf({}), 'other');
  assert.equal(M.moduleWord('aml', true), 'MODULE aml ON');
  assert.equal(M.moduleWord('aml'), 'MODULE aml');
});

test('model: the switch refusal says why, and nothing when the person may switch', () => {
  assert.match(M.switchRefusal({ title: 'Core', pinned: true }, true), /part of this application/);
  assert.match(M.switchRefusal({ title: 'x' }, false), /turned off on this installation/);
  assert.equal(M.switchRefusal({ title: 'x' }, true), null);
});

test('model: the switcher lists lenses first and only the active modules', () => {
  const s = M.switcherSections([{ id: 'risk', title: 'Risk', current: true }], MODS);
  assert.deepEqual(s.map((x) => x.heading), ['Lenses', 'cross-domain', 'energy', 'financial-crime']);
  assert.deepEqual(s[2].items.map((i) => i.id), ['energy_markets']);
  assert.equal(M.switcherSections([], MODS, 'nomatch').length, 0);
});

test('switcher: opens with the filter, filters as typed, Down and Enter pick, Escape closes and returns focus', () => {
  const doc = makeDoc(), picked = [];
  const sw = new M.ModuleSwitcher(doc, { current: { title: 'Risk' }, lenses: [{ id: 'risk', title: 'Risk', href: '/lens/risk', current: true }, { id: 'world', title: 'World', href: '/lens/world' }], modules: MODS, onPick: (p) => picked.push(p.id) });
  doc.body.appendChild(sw.element);
  assert.equal(sw.trigger.getAttribute('aria-expanded'), 'false');
  assert.ok(sw.menu.hidden);
  sw.trigger.click();
  assert.equal(sw.trigger.getAttribute('aria-expanded'), 'true');
  assert.equal(doc.activeElement, sw.field);
  assert.equal(sw.rows.length, 5);                         // risk, world, geography, energy markets, aml
  sw.field.value = 'ene'; sw.field.dispatch('input');
  assert.deepEqual(sw.rows.map((r) => r.item.id), ['energy_markets']);
  sw.field.value = 'geo'; sw.field.dispatch('input');
  sw.field.dispatch('keydown', { key: 'Enter' });
  assert.deepEqual(picked, ['geography']);
  assert.ok(sw.menu.hidden);
  assert.equal(doc.activeElement, sw.trigger);
  sw.open(); sw.field.value = ''; sw.field.dispatch('input');
  const down = sw.field.dispatch('keydown', { key: 'ArrowDown' });
  assert.ok(down.defaultPrevented);
  assert.equal(sw.active, 1);
  assert.equal(sw.field.getAttribute('aria-activedescendant'), sw.rows[1].el.id);
  sw.field.dispatch('keydown', { key: 'Escape' });
  assert.ok(sw.menu.hidden);
});

test('switcher: My modules at the foot, nothing-matches and empty words, Ctrl+K opens it', () => {
  const doc = makeDoc();
  let mine = 0;
  const sw = new M.ModuleSwitcher(doc, { modules: [], onMine: () => { mine++; } });
  doc.body.appendChild(sw.element);
  assert.match(sw.trigger.textContent, /No module yet/);
  const off = M.bindSwitcherKey(doc, sw);
  const e = keyEvent('k', { ctrlKey: true });
  doc.listeners.keydown.forEach((f) => f(e));
  assert.ok(e.defaultPrevented);
  assert.ok(sw.isOpen);
  assert.match(sw.list.textContent, /No module is in your Drishti yet/);
  sw.field.value = 'zz'; sw.field.dispatch('input');
  assert.match(sw.list.textContent, /Nothing matches "zz"/);
  sw.foot.click();
  assert.equal(mine, 1);
  assert.ok(!sw.isOpen);
  off();
  const e2 = keyEvent('k', { ctrlKey: true });
  (doc.listeners.keydown || []).forEach((f) => f(e2));
  assert.ok(!e2.defaultPrevented);
});

test('switcher: a note is said under the list', () => {
  const doc = makeDoc();
  const sw = new M.ModuleSwitcher(doc, { modules: [], note: 'Modules are not available on this server yet' });
  sw.open();
  assert.match(sw.list.textContent, /Modules are not available on this server yet/);
  sw.setData({ note: '' });
  assert.doesNotMatch(sw.list.textContent, /not available/);
});

test('cards: a card per module under its family, a switch that asks the host, says the answer and redraws', async () => {
  const doc = makeDoc(), asked = [];
  const cards = new M.ModuleCards(doc, { modules: MODS.map((m) => Object.assign({}, m)), onToggle: async (m, on) => { asked.push([m.id, on]); return { text: m.title + ' is now in your Drishti' }; } });
  assert.equal(cards.cards.size, 4);
  const card = cards.cards.get('energy_analytics_py');
  assert.equal(card.sw.getAttribute('aria-checked'), 'false');
  card.sw.click();
  await tick(5);
  assert.deepEqual(asked, [['energy_analytics_py', true]]);
  assert.match(cards.said.textContent, /Energy analytics is now in your Drishti/);
  assert.equal(cards.cards.get('energy_analytics_py').sw.getAttribute('aria-checked'), 'true');
});

test('cards: a pinned module and a site without self-service have a disabled switch that says why; a refused change is said as an error', async () => {
  const doc = makeDoc();
  const cards = new M.ModuleCards(doc, { modules: MODS.map((m) => Object.assign({}, m)), onToggle: async () => { throw new Error('Energy markets is needed by Energy analytics: turn those off first'); } });
  const pinned = cards.cards.get('energy_markets').sw;
  assert.ok(pinned.disabled);
  assert.match(pinned.getAttribute('title'), /part of this application/);
  cards.cards.get('geography').sw.click();
  await tick(5);
  assert.match(cards.said.textContent, /needed by/);
  assert.equal(cards.said.getAttribute('data-bad'), '1');
  assert.ok(!cards.cards.get('geography').sw.disabled);
  cards.setModules(MODS.map((m) => Object.assign({}, m)), { selfService: false });
  assert.ok(cards.cards.get('geography').sw.disabled);
  assert.match(cards.cards.get('geography').sw.getAttribute('title'), /ask your administrator/);
});

test('cards: a switch note takes every switch away, says it, and offers no Activate bar', () => {
  const doc = makeDoc();
  const c = new M.ModuleCards(doc, { modules: MODS.map((m) => Object.assign({}, m)), focus: 'energy_analytics_py', switchNote: 'Not available on this server yet (MM11)', onToggle: async () => { throw new Error('never'); } });
  assert.match(c.said.textContent, /MM11/);
  c.cards.forEach((x) => assert.ok(x.sw.disabled));
  assert.equal(c.cards.get('energy_analytics_py').el.querySelector('button[data-activate-open]'), null);
});

test('cards: nothing available says so; a named module offers Activate and open', async () => {
  const doc = makeDoc(), opened = [];
  const none = new M.ModuleCards(doc, { modules: [], adminHref: '/admin/modules' });
  assert.match(none.body.textContent, /Nothing is available to you yet\./);
  const c = new M.ModuleCards(doc, { modules: MODS.map((m) => Object.assign({}, m)), focus: 'energy_analytics_py', onToggle: async () => 'ok', onOpen: (m) => opened.push(m.id) });
  const btn = c.cards.get('energy_analytics_py').el.querySelector('button[data-activate-open]');
  assert.ok(btn);
  btn.click();
  await tick(5);
  assert.deepEqual(opened, ['energy_analytics_py']);
});

test('tabs: one panel shown, the others hidden; clicking and keys change it and report once', () => {
  const doc = makeDoc(), seen = [];
  const mk = (t) => doc.createElement('div');
  const tabs = new M.ModuleTabs(doc, { tabs: ['installed', 'available', 'access', 'activity'].map((id) => ({ id, label: id, panel: mk() })), onChange: (id) => seen.push(id) });
  const panels = tabs.o.tabs.map((t) => t.panel.hidden);
  assert.deepEqual(panels, [false, true, true, true]);
  tabs.tabs[2].btn.click();
  assert.deepEqual(tabs.o.tabs.map((t) => t.panel.hidden), [true, true, false, true]);
  assert.equal(tabs.tabs[2].btn.getAttribute('aria-selected'), 'true');
  assert.equal(tabs.tabs[0].btn.getAttribute('tabindex'), '-1');
  tabs.select('access');
  assert.deepEqual(seen, ['access']);
});

test('drawer: shows a module, needs a reason to switch it, calls the host once and says the answer', async () => {
  const doc = makeDoc(), calls = [];
  const dr = new M.ModuleDrawer(doc, { onSwitch: async (id, on, why) => { calls.push([id, on, why]); return 'Energy markets is off.'; } });
  dr.show({ id: 'energy_markets', title: 'Energy markets', enabled: true, sections: [{ title: 'Where', rows: [['node-1', 'loaded']] }] });
  assert.ok(!dr.element.hidden);
  const form = dr.body.querySelector('form[data-switch-form]');
  const btn = form.querySelector('button[data-switch-to]');
  assert.equal(btn.getAttribute('data-switch-to'), 'off');
  btn.click();
  await tick(1);
  assert.deepEqual(calls, []);
  assert.match(dr.said.textContent, /A reason is needed/);
  const input = form.querySelector('input');
  input.value = 'moves to its own cluster';
  btn.click();
  await tick(5);
  assert.deepEqual(calls, [['energy_markets', false, 'moves to its own cluster']]);
  assert.match(dr.said.textContent, /is off/);
  assert.equal(dr.body.querySelector('button[data-switch-to]').getAttribute('data-switch-to'), 'on');
  dr.element.dispatch('keydown', { key: 'Escape' });
  assert.ok(dr.element.hidden);
});

test('node strip: each node with its fingerprint and whether it agrees; the sentence counts them', () => {
  const doc = makeDoc();
  const s = M.nodeStrip(doc, { nodes: [{ id: 'node-1', self: true, fingerprint: 'abcdef0123', agrees: true }, { id: 'node-2', fingerprint: '99', agrees: false }, { id: 'node-3', routable: false }] });
  assert.match(s.textContent, /2 of 3 nodes agree on the set/);
  assert.match(s.textContent, /node-1 \(this node\)abcdef01/);
  assert.match(s.textContent, /differs/);
  assert.match(s.textContent, /not reachable/);
  assert.match(M.nodeStrip(doc, { nodes: [] }).textContent, /No node reported/);
});

test('unavailable: says the sentence, what is missing and the endpoint it will read; invents nothing', () => {
  const doc = makeDoc();
  const u = M.unavailableState(doc, { title: 'Access', work: 'MM10', needs: 'Entitlement per role', endpoint: 'GET /api/v1/admin/modules/access' });
  assert.match(u.textContent, /Not available on this server yet \(MM10\)\./);
  assert.match(u.textContent, /GET \/api\/v1\/admin\/modules\/access/);
  assert.equal(u.getAttribute('role'), 'status');
});

test('first run: the four steps with the current marked; an unavailable step says so and is not clickable; the checklist marks the next open item', () => {
  const doc = makeDoc(), clicked = [];
  const steps = M.guidedSetup(doc, { steps: [{ id: 'place', title: 'Place', about: 'a', state: 'done' }, { id: 'add', title: 'Add', about: 'b', state: 'unavailable' }, { id: 'grant', title: 'Grant', about: 'c', state: 'current' }, { id: 'check', title: 'Check', about: 'd', state: 'todo' }], onStep: (id) => clicked.push(id) });
  assert.equal(steps.children.length, 4);
  assert.equal(steps.children[2].getAttribute('aria-current'), 'step');
  assert.match(steps.children[1].textContent, /Not available on this server yet/);
  steps.children[1].click(); steps.children[2].click();
  assert.deepEqual(clicked, ['grant']);
  const list = M.firstRunChecklist(doc, { title: 'Get started', items: [{ id: 'a', text: 'Place modules', done: true }, { id: 'b', text: 'Add modules', unavailable: true, href: '/admin/modules' }, { id: 'c', text: 'Grant roles', href: '/admin/roles' }] });
  assert.match(list.textContent, /1 of 3 done/);
  const lis = list.querySelectorAll('li');
  assert.ok(lis[2].classList.contains('drishti-check-next'));
  assert.ok(!lis[1].classList.contains('drishti-check-next'));
  assert.match(lis[1].textContent, /Not available on this server yet/);
  assert.equal(lis[1].querySelectorAll('a').length, 0);
});

test('empty shell: draws only safe action links', () => {
  const doc = makeDoc();
  const e = M.emptyShell(doc, { title: 'No module is installed yet.', body: 'Empty on purpose.', actions: [{ label: 'Add modules', href: '/admin/modules', primary: true }, { label: 'bad', href: 'javascript:alert(1)' }] });
  assert.equal(e.querySelectorAll('a').length, 1);
});
