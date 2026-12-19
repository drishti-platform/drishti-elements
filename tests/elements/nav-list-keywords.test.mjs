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
import test from 'node:test';
import assert from 'node:assert/strict';
import { NavList } from '../../elements/drishti-inputs-core/src/drishti_index.js';
import { makeDoc } from '../support/fake_dom.mjs';

const rowsOf = (host) => host.querySelectorAll('.di-nav-row').map((r) => r.querySelector('.di-nav-label').text);

test('NavList: keywords are searched but never drawn', () => {
  const doc = makeDoc(), host = doc.body.appendChild(doc.createElement('div'));
  doc.defaultView = { CustomEvent: class { constructor(t, i) { this.type = t; this.detail = i && i.detail; } } }; host.dispatchEvent = () => true;
  const nav = new NavList(host, { items: [
    { id: 'a', label: 'Trade table', detail: 'rows', keywords: 'blotter positions' },
    { id: 'b', label: 'Chart' }] });
  assert.deepEqual(rowsOf(host), ['Trade table', 'Chart']);
  const q = host.querySelector('.di-nav-search');
  q.value = 'blotter'; q.dispatch('input');
  assert.deepEqual(rowsOf(host), ['Trade table']);
  assert.equal(host.textContent.includes('blotter'), false, 'hidden words are not on the page');
  q.value = 'nothing-like-it'; q.dispatch('input');
  assert.deepEqual(rowsOf(host), []);
  assert.equal(typeof nav.toggle, 'function');
});
