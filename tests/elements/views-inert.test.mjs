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
 */
/* The restricted value, the mask chip and the notice slot (drishti-core, drishti_restricted.js) under Node, drawn into a minimal document:
/* The inert renderer, the historical state and the live notice lane under Node (a minimal document): untrusted words never make a link,
   an image, a script or a handler; hidden characters are shown as tokens; the length cap says what it left out; a past view refuses what
   writes and says so once; the live table's paused words are one notice of the shared slot. The drawn forms of these are tested in
   test_views_inert_browser.py and test_elements_guarded_browser.py. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDoc } from '../support/fake_dom.mjs';
import * as V from '../../elements/drishti-views-core/src/drishti_index.js';
import * as C_0 from '../../elements/drishti-kernel/src/drishti_index.js';
import * as C_1 from '../../elements/drishti-values/src/drishti_index.js';
const C = { ...C_0, ...C_1 };
import { LiveNotices } from '../../elements/drishti-grid-live/src/drishti_live-edit.js';

function docOf() { const d = makeDoc(); d.createDocumentFragment = () => d.createElement('#frag'); return d; }
function all(n, out) { out = out || []; out.push(n); (n.children || []).forEach((c) => all(c, out)); return out; }

test('a markup link is words and its target as text, never an anchor; an image is a placeholder', () => {
  const doc = docOf(), f = V.markupNodes(doc, 'See [the report](https://x.example/r?a=1) and ![chart](https://x.example/c.png).', { inert: true });
  const tags = all(f).map((n) => n.tagName);
  assert.ok(!tags.includes('A') && !tags.includes('IMG') && !tags.includes('SCRIPT'));
  const text = f.textContent;
  assert.match(text, /the report \(https:\/\/x\.example\/r\?a=1\)/);
  assert.match(text, /\[image: chart\] \(https:\/\/x\.example\/c\.png\)/);
});

test('a tag, an event handler and a javascript address in the words stay words', () => {
  const doc = docOf(), f = V.markupNodes(doc, '<img src=x onerror=alert(1)> <script>boom()</script> [go](javascript:alert(1))', { inert: true });
  const els = all(f).filter((n) => n.tagName && !n.tagName.startsWith('#'));
  assert.ok(els.every((n) => ['P', 'SPAN', '#FRAG'].includes(n.tagName) || n.tagName === 'P'), els.map((n) => n.tagName).join());
  assert.ok(all(f).every((n) => !Object.keys(n.attrs || {}).some((k) => /^on/i.test(k) || k === 'href' || k === 'src')));
  assert.match(f.textContent, /<script>boom\(\)<\/script>/);
  assert.match(f.textContent, /go \(javascript:alert\(1\)\)/);
});

test('bidi controls and zero-width marks are visible tokens with their code points', () => {
  const doc = docOf(), nodes = V.inertText(doc, 'abc‮def​ghi');
  const marks = nodes.filter((n) => n.className === 'dv-inert-mark');
  assert.deepEqual(marks.map((n) => n.textContent), ['‹U+202E RLO›', '‹U+200B ZWSP›']);
  assert.equal(V.hiddenToken('﻿'), 'U+FEFF BOM');
  assert.equal(V.inertText(doc, 'a\tb\nc').length, 1);                       // a tab and a newline are not hidden
});

test('the length cap draws the head and says how many characters were left out', () => {
  const doc = docOf(), r = V.inertContent(doc, 'x'.repeat(50), { max: 20 });
  assert.equal(r.truncated, true);
  assert.equal(r.shown, 20);
  assert.match(r.nodes.textContent, /30 more characters not shown/);
  assert.equal(V.inertContent(doc, 'short').truncated, false);
  assert.equal(V.inertContent(doc, null).length, 0);
});

test('a past view refuses what writes, lets reading through, and says it once', () => {
  const seen = [], bus = C.createBus();
  const view = { options: { asOf: bus }, root: { classList: { toggle() {} }, setAttribute() {}, removeAttribute() {}, querySelectorAll: () => [] }, ctx: { doc: docOf() }, screen: null, emit: (n, d) => seen.push([n, d]) };
  const past = new V.Historical(view);
  assert.equal(past.blocks('p', 'action'), false);
  bus.emit('asof.changed', { value: { date: '2026-11-27' }, historical: true, actionsDisabled: true });
  assert.equal(past.on, true);
  assert.equal(past.blocks('p', 'action'), true);
  assert.equal(past.blocks('p', 'submit'), true);
  assert.equal(past.blocks('p', 'row-click'), false);
  assert.deepEqual(seen.map((s) => s[0]), ['historical', 'blocked', 'blocked']);
  bus.emit('asof.changed', { value: { date: '2026-11-27' }, historical: true, actionsDisabled: true });
  assert.equal(seen.filter((s) => s[0] === 'historical').length, 1);
  bus.emit('asof.changed', { value: 'live', historical: false, actionsDisabled: false });
  assert.equal(past.blocks('p', 'action'), false);
  past.stop();
});

test('the live table\'s paused words are one notice of the shared slot, announced once', () => {
  const doc = docOf(), host = doc.createElement('div');
  host.append = (...k) => k.forEach((c) => host.appendChild(c));
  const n = new LiveNotices(host, { scroller: () => null });
  n.state({ live: { state: 'paused', reason: 'the broker is absent' } });
  assert.equal(n.banner.hidden, false);
  assert.equal(n.banner.getAttribute('role'), 'status');
  assert.match(n.banner.textContent, /paused: the broker is absent/);
  assert.equal(n.banner.getAttribute('data-state'), 'paused');
  assert.equal(n.slot.list()[0].tone, 'warn');
  n.state({ live: { state: 'up' } });
  assert.equal(n.banner.hidden, true);
  assert.equal(n.slot.list().length, 0);
});

test('contract 1.3: a masked Cell is the one mask chip with its reason\'s words; a 1.2 Cell is drawn as before; ok is a good notice', async () => {
  const { drawCell, updateCell } = await import('../../elements/drishti-views-core/src/drishti_views-cells.js');
  const doc = docOf(), ctx = { doc: doc };
  C.clearMaskReasons();
  const old = drawCell(ctx, { label: 'Limit', text: '•••' });
  assert.equal(old.className, 'dv-cell');
  assert.equal(old.textContent, '•••');
  assert.equal(old.querySelector('.drishti-mask'), null, 'a 1.2 Cell without masked keeps its text');
  C.registerMaskReasons({ desk: 'not your desk' });
  const cell = drawCell(ctx, { label: 'Limit', text: '•••', masked: { $masked: true, reason: 'desk' } });
  assert.match(cell.className, /dv-masked/);
  const chip = cell.querySelector('.drishti-mask');
  assert.equal(chip.getAttribute('aria-label'), 'Restricted: not your desk');
  const plain = drawCell(ctx, { text: '•••', masked: { $masked: true, reason: 'unknown-word' } }).querySelector('.drishti-mask');
  assert.equal(plain.getAttribute('aria-label'), 'Restricted', 'an unknown reason is the plain mask');
  assert.deepEqual(C.normalizeNotices([{ id: 'scope', text: 'Only your desks', tone: 'ok' }])[0].tone, 'good');
  const host = doc.createElement('div');
  host.appendChild(old);
  old.replaceWith = (n) => { host.replaceChild(n, old); };
  const now = updateCell(ctx, old, { text: '•••', masked: { $masked: true, reason: 'desk' } });
  assert.ok(now.querySelector('.drishti-mask'), 'a live update to a masked Cell draws the chip');
  C.clearMaskReasons();
});
