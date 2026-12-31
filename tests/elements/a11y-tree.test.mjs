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
/* The drawn tree (org chart, sunburst, icicle) through the keyboard and name checks (tools/elements/a11y): one tab stop, every node reached
   by the arrows, each slice a tree item with its level and selection. The tree grid mode is the grid's and needs a page; axe needs one too. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { El, makeDoc, keyEvent } from '../support/fake_dom.mjs';
import { keyboardProblems } from '../../tools/elements/a11y/drishti_a11y-keyboard.js';
import { Tree } from '../../elements/drishti-tree-core/src/drishti_index.js';

El.prototype.getBoundingClientRect = () => ({ width: 800, height: 500, top: 0, left: 0 });   // this document has no layout; the drawing only needs a size

const data = () => ({
  measures: [{ field: 'count', label: 'Count', additive: true }],
  root: { id: 'all', label: 'All', children: [{ id: 'rates', label: 'Rates', count: 1, children: [{ id: 'irs', label: 'IRS', count: 1 }] }, { id: 'fx', label: 'FX', count: 2 }] }
});

function tree(mode, extra) {
  const doc = makeDoc();
  doc.defaultView = { CustomEvent: class { constructor(t, i) { this.type = t; this.detail = i && i.detail; } }, getComputedStyle: () => ({ getPropertyValue: () => '', direction: 'ltr' }), addEventListener() {}, removeEventListener() {} };
  const host = doc.body.appendChild(doc.createElement('div'));
  host.dispatchEvent = () => true;
  const t = new Tree(host, { data: data(), mode: mode, openDepth: -1, ...extra });
  return { doc, host, t };
}

for (const [mode, extra] of [['org', {}], ['org', { editable: true }], ['sunburst', {}], ['icicle', {}]]) {
  test(mode + (extra.editable ? ', editable' : '') + ': no keyboard problem, one tree with one tab stop, the arrows reach every node', () => {
    const { doc, host } = tree(mode, extra);
    assert.deepEqual(keyboardProblems(host), []);
    const items = () => host.querySelectorAll('[role="treeitem"]');
    assert.equal(host.querySelectorAll('[role="tree"]').length, 1);
    assert.equal(items().length, 4);
    items().find((x) => x.getAttribute('tabindex') === '0').focus();
    const press = (key) => doc.activeElement.dispatch('keydown', keyEvent(key, { target: doc.activeElement }));
    const seen = new Set([doc.activeElement.getAttribute('data-id')]);
    press('Home');
    for (let i = 0; i < 4; i += 1) { seen.add(doc.activeElement.getAttribute('data-id')); press('ArrowDown'); }
    assert.deepEqual([...seen].sort(), ['all', 'fx', 'irs', 'rates']);
    assert.deepEqual(keyboardProblems(host), [], 'and after moving');
  });
}

test('a slice says its level and whether it is selected', () => {
  const { host, t } = tree('icicle', {});
  t.select('irs');
  const slice = host.querySelectorAll('[role="treeitem"]').find((x) => x.getAttribute('data-id') === 'irs');
  assert.equal(slice.getAttribute('aria-level'), '3');
  assert.equal(slice.getAttribute('aria-selected'), 'true');
  assert.deepEqual(keyboardProblems(host), []);
});
