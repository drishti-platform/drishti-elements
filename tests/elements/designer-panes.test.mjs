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
/* The pane layout model of the studio canvas (node --test): one pane set in A, B and C; widths; the drawer rule; the phone stack; the
   pane-cycling key. */
import test from 'node:test';
import { PANE_DEFAULT, PANE_IDS, paneSize } from '../../elements/drishti-designer/src/drishti_pane-layout.js';
import assert from 'node:assert/strict';
import * as KPublic from '../../elements/drishti-designer/src/drishti_index.js';
const K = { ...KPublic, PANE_IDS, PANE_DEFAULT, paneSize };

const ids = (l, f) => l.panes.filter(f || (() => true)).map((p) => p.id);

test('the same panes in A, B and C, at every width', () => {
  for (const a of ['A', 'B', 'C']) for (const w of [1440, 900, 390]) {
    assert.deepEqual(ids(K.layoutFor(a, w)).slice().sort(), K.PANE_IDS.slice().sort(), a + ' at ' + w);
  }
  assert.deepEqual(Object.keys(K.PANE_ARRANGEMENTS), ['A', 'B', 'C']);
  for (const a of Object.values(K.PANE_ARRANGEMENTS)) assert.deepEqual(Object.keys(a.panes).sort(), K.PANE_IDS.slice().sort());
});

test('B is the default; an unknown arrangement is B', () => {
  assert.equal(K.PANE_DEFAULT, 'B');
  assert.equal(K.layoutFor('Z', 1440).arrangement, 'B');
});

test('B wide: fields, passage, page and properties side by side, with their widths', () => {
  const l = K.layoutFor('B', 1440);
  assert.equal(l.size, 'wide');
  assert.deepEqual(l.columns, ['fields 1fr', 'passage 1.8fr', 'page 3fr', 'properties 1.2fr']);
  assert.deepEqual(ids(l, (p) => p.visible), ['fields', 'passage', 'page', 'properties', 'status']);
  assert.equal(l.shell, 'side-by-side');
});

test('A: passage and page are tabs of one area; C: the passage is a dock opened on request', () => {
  assert.deepEqual(ids(K.layoutFor('A', 1440), (p) => p.visible), ['fields', 'page', 'properties', 'status']);
  assert.deepEqual(ids(K.layoutFor('A', 1440, { tab: 'passage' }), (p) => p.visible), ['fields', 'passage', 'properties', 'status']);
  assert.deepEqual(ids(K.layoutFor('C', 1440), (p) => p.visible), ['fields', 'page', 'properties', 'status']);
  assert.ok(K.layoutFor('C', 1440, { passage: true }).panes.find((p) => p.id === 'passage').visible);
  assert.equal(K.layoutFor('C', 1440).shell, 'terminal');
});

test('advanced shows only when asked, in every arrangement', () => {
  for (const a of ['A', 'B', 'C']) {
    assert.equal(K.layoutFor(a, 1440).panes.find((p) => p.id === 'advanced').visible, false);
    assert.equal(K.layoutFor(a, 1440, { advanced: true }).panes.find((p) => p.id === 'advanced').visible, true);
  }
});

test('a tablet: fields and properties are drawers, closed until opened', () => {
  const l = K.layoutFor('B', 900);
  assert.equal(l.size, 'tablet');
  assert.deepEqual(ids(l, (p) => p.place === 'drawer'), ['fields', 'properties']);
  assert.deepEqual(l.columns, ['passage 1.8fr', 'page 3fr']);
  assert.deepEqual(ids(l, (p) => p.place === 'drawer' && p.visible), []);
  assert.deepEqual(ids(K.layoutFor('B', 900, { drawers: ['fields'] }), (p) => p.place === 'drawer' && p.visible), ['fields']);
});

test('a tablet shows at most one drawer: the last one named', () => {
  assert.deepEqual(ids(K.layoutFor('B', 900, { drawers: ['fields', 'properties'] }), (p) => p.place === 'drawer' && p.visible), ['properties']);
  assert.deepEqual(ids(K.layoutFor('B', 900, { drawers: ['properties', 'fields'] }), (p) => p.place === 'drawer' && p.visible), ['fields']);
});

test('the column shares are the arrangement rows, in every arrangement (no literal in the model)', () => {
  for (const a of ['A', 'B', 'C']) {
    const l = K.layoutFor(a, 1440);
    for (const c of l.columns) { const [id, fr] = c.split(' '); assert.equal(fr, K.PANE_ARRANGEMENTS[a].panes[id].fr + 'fr', a + ' ' + id); }
  }
});

test('a phone: every pane stacked, passage first, no columns', () => {
  const l = K.layoutFor('B', 390);
  assert.equal(l.size, 'phone');
  assert.deepEqual(ids(l), ['passage', 'page', 'fields', 'properties', 'advanced', 'status']);
  assert.deepEqual(ids(l, (p) => p.place === 'stack'), ['passage', 'page', 'fields', 'properties', 'advanced']);
  assert.deepEqual(l.columns, []);
  assert.deepEqual(ids(l, (p) => p.visible), ['passage', 'page', 'fields', 'properties', 'status']);
});

test('the breakpoints', () => {
  assert.equal(K.paneSize(699), 'phone'); assert.equal(K.paneSize(700), 'tablet'); assert.equal(K.paneSize(1099), 'tablet'); assert.equal(K.paneSize(1100), 'wide');
});

test('the pane-cycling key goes round the shown panes and the drawers, forward and back', () => {
  const l = K.layoutFor('B', 1440);
  assert.equal(K.nextPane(l, null), 'fields');
  assert.equal(K.nextPane(l, 'fields'), 'passage');
  assert.equal(K.nextPane(l, 'properties'), 'fields');
  assert.equal(K.nextPane(l, 'fields', -1), 'properties');
  assert.equal(K.nextPane(l, null, -1), 'properties');
  const t = K.layoutFor('B', 900);
  assert.equal(K.nextPane(t, 'passage'), 'page');
  assert.equal(K.nextPane(t, 'page'), 'properties');                  // reaching a drawer opens it
  assert.equal(K.nextPane(t, 'properties'), 'fields');
});

test('the shell label: the option or the property names the shell; without one the host element is left alone', async () => {
  const { makeDoc, El } = await import('../support/fake_dom.mjs');
  const doc = makeDoc(), mount = (o) => new K.DesignerShell(doc.body.appendChild(doc.createElement('div')), o);
  const bare = mount({});
  assert.equal(bare.label, '');
  assert.equal(bare.el.getAttribute('aria-label'), null);
  assert.equal(bare.el.getAttribute('role'), null);
  const named = mount({ label: 'Report designer' });
  assert.equal(named.label, 'Report designer');
  assert.equal(named.el.getAttribute('aria-label'), 'Report designer');
  assert.equal(named.el.getAttribute('role'), 'group');
  named.label = 'Page designer';
  assert.equal(named.el.getAttribute('aria-label'), 'Page designer');
  named.label = '';
  assert.equal(named.el.getAttribute('aria-label'), null);
  assert.equal(named.el.getAttribute('role'), null);
  const host = doc.body.appendChild(doc.createElement('div'));
  host.setAttribute('role', 'main');
  const kept = new K.DesignerShell(host, { label: 'Studio' });
  kept.label = '';
  assert.equal(host.getAttribute('role'), 'main');                          // the host's own role stays
});
