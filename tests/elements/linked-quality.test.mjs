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
/* S14 data quality on a linked page: the held and the quality pills (first in the order, icon and word, never colour alone), their popover (each hold's
   reason, who and when, the counts in words, the two links, a script link refused), the words hook, and the header dot of drishti-grid-headings.
   Synthetic data only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../../elements/drishti-linked/src/drishti_index.js';
import { PILL_ORDER, pillsOf, qualityWords } from '../../elements/drishti-linked/src/drishti_mark-pills.js';
import { withMarks } from '../../elements/drishti-linked/src/drishti_marks.js';
import * as H from '../../elements/drishti-grid-headings/src/drishti_index.js';
import { defineWords, setLanguage } from '../../elements/drishti-kernel/src/drishti_index.js';
import { makeDoc } from '../support/fake_dom.mjs';

const Q = (extra) => Object.assign({ state: 'failed', warn: 1, fail: 2, notRun: 3, held: false, runAt: '2026-11-19T09:00:00Z', issues: 2, holds: [],
  links: { issues: '/dq/issues', page: '/dq' }, columns: ['amount'], columnWords: { amount: '2 rows over the source' } }, extra || {});

test('data quality: marksOf reads marks.quality as given; no summary is null', () => {
  const m = L.marksOf({ marks: { quality: Q({ held: true, holds: [{ id: 'H-1', reason: 'Twice the source', placedBy: 'Steward', placedAt: '09:05', rule: 'r1' }] }) } });
  assert.equal(m.quality.held, true); assert.equal(m.quality.fail, 2); assert.equal(m.quality.holds[0].placedBy, 'Steward');
  assert.deepEqual(m.quality.columns, ['amount']); assert.equal(m.quality.links.page, '/dq');
  assert.equal(L.marksOf({}).quality, null);
  assert.equal(withMarks(m, { stale: true }).quality.held, true, 'a changed mark keeps the summary');
  assert.equal(PILL_ORDER[0], 'held'); assert.equal(PILL_ORDER[1], 'quality');
});

test('data quality: Held comes first (tone danger); with nothing held, "N checks failed" (warn + fail) for warned or failed only', () => {
  const pills = (q, more) => pillsOf(L.marksOf({ stale: true, marks: Object.assign({ quality: q, staleSince: 0 }, more || {}) }), { now: 60000 });
  let p = pills(Q({ held: true }));
  assert.deepEqual(p.map((x) => x.key), ['held', 'stale'], 'held, then the other marks; no quality pill when held');
  assert.equal(p[0].tone, 'danger'); assert.equal(p[0].text, 'Held'); assert.ok(p[0].glyph);
  p = pills(Q());
  assert.deepEqual(p.map((x) => [x.key, x.tone, x.text]).slice(0, 1), [['quality', 'warn', '3 checks failed']]);
  assert.equal(pills(Q({ fail: 1, warn: 0 }))[0].text, '1 check failed');
  assert.equal(pills(Q({ state: 'warned', fail: 0, warn: 2 }))[0].text, '2 checks failed');
  assert.deepEqual(pills(Q({ state: 'passed', fail: 0, warn: 0 })).map((x) => x.key), ['stale'], 'passed: no quality pill');
});

test('data quality: the popover says each hold, who and when, the counts in words and the two links; a script link is not drawn', () => {
  const doc = makeDoc(), said = [], mp = new L.MarkPills(doc, { title: 'Trades', announce: (t) => said.push(t) });
  const panel = doc.createElement('section'); doc.body.appendChild(panel); panel.appendChild(mp.el);
  mp.set(L.marksOf({ marks: { quality: Q({ held: true, holds: [{ reason: 'Twice the source', placedBy: 'Steward', placedAt: '2026-11-19 09:05' }] }) } }), {});
  const b = mp.el.children[0];
  assert.equal(b.tagName, 'BUTTON'); assert.equal(b.children[0].getAttribute('aria-hidden'), 'true', 'the glyph is hidden; the word is the name');
  assert.match(b.textContent, /Held/); assert.deepEqual(said, ['Trades: held'], 'held is announced once');
  b.click();
  const pop = doc.body.querySelector('[role="dialog"]');
  assert.match(pop.textContent, /Twice the source/); assert.match(pop.textContent, /Placed by Steward, 2026-11-19 09:05/);
  assert.match(pop.textContent, /2 failed, 1 warned, 3 not run/);
  const links = pop.querySelectorAll('a');
  assert.deepEqual(links.map((a) => [a.textContent, a.getAttribute('href')]), [['Open issues', '/dq/issues'], ['Data quality', '/dq']]);
  const w = qualityWords(L.marksOf({ marks: { quality: Q({ links: { issues: 'javascript:alert(1)', page: 'https://dq.example/p' } }) } }).quality);
  assert.deepEqual(w.links.map((l) => l.href), ['https://dq.example/p'], 'only a web or page address is a link');
});

test('data quality: the words go through the words hook', () => {
  defineWords('xx', { 'linked.quality.held': 'Rokā', 'linked.quality.nFailed': '{n} jānch vifal' });
  setLanguage('xx');
  try {
    const p = pillsOf(L.marksOf({ marks: { quality: Q({ held: true }) } }));
    assert.equal(p[0].text, 'Rokā');
    assert.equal(pillsOf(L.marksOf({ marks: { quality: Q() } }))[0].text, '3 jānch vifal');
  } finally { setLanguage('en'); }
});

test('data quality: qualityDots puts the server\'s words on the columns it names and redraws; no columns, no dots', () => {
  let drawn = 0;
  const view = { refresh: () => { drawn++; } };
  assert.deepEqual(H.qualityDots(view, Q({ columns: ['amount', 'qty'] })), { amount: '2 rows over the source', qty: 'Checks failed on this column' });
  assert.equal(view.headNotes.amount, '2 rows over the source'); assert.equal(drawn, 1);
  assert.deepEqual(H.qualityDots(view, null), {}); assert.equal(drawn, 2);
});
