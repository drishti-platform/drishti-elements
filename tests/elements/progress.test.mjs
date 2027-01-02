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
/* Elements 5.3, <drishti-progress> without a browser (node --test, tests/support/fake_dom.mjs): run rows kept to their shape, the end events
   once per run and never for a run ended when first seen, each with its own literal name, Cancel that only raises an event, the redraw cap
   with the newest rows drawn, text only (markup stays text). The contract is docs/element-contracts/drishti-progress.md; the drawn look and
   axe run in the browser suite. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../../elements/drishti-inputs-runs/src/drishti_index.js';
import { Progress } from '../../elements/drishti-inputs-runs/src/drishti_index.js';

import { fakePage } from '../support/fake_dom.mjs';

const listen = (host, names) => { const got = []; names.forEach((n) => host.addEventListener('drishti:' + n, (e) => got.push([n, e.detail]))); return got; };
const text = (el) => el.textContent;

// ---- the model -----------------------------------------------------------------------------------------------------------------------
test('a run row is kept to its shape: text, checked numbers, percent within 0..100, last within 1..50', () => {
  const r = R.normalizeRun({ id: 7, state: ' running ', step: '2', of: 5, percent: 140, words: { html: '<b>' }, by: 'ana', result: { n: 1 } });
  assert.deepEqual(r, { id: '7', state: 'running', step: 2, of: 5, percent: 100, words: '', started: '', ended: '', by: 'ana', result: { n: 1 } });
  assert.equal(R.normalizeRun({ percent: '' }).percent, null);
  assert.equal(R.normalizeRuns(Array.from({ length: 80 }, (_, i) => ({ id: i }))).length, 50);
  assert.equal(R.normalizeRuns([{ id: 1 }, { id: 2 }], 0).length, 1);
  assert.equal(R.stepWords(Array.from({ length: 15 }, (_, i) => 'S' + i)).length, 12);
  assert.equal(R.stepWords([]), null);
});

test('the watch: an end once per run, never for a run already ended when first seen, an unknown word never ends', () => {
  const w = new R.RunWatch();
  assert.deepEqual(w.update([{ id: 'a', state: 'running' }, { id: 'old', state: 'done' }]), []);
  assert.deepEqual(w.update([{ id: 'a', state: 'running' }, { id: 'old', state: 'done' }]).length, 0);
  const e = w.update([{ id: 'a', state: 'failed' }, { id: 'old', state: 'done' }]);
  assert.deepEqual(e.map((x) => [x.state, x.run.id]), [['failed', 'a']]);
  assert.deepEqual(w.update([{ id: 'a', state: 'failed' }]), []);
  assert.deepEqual(w.update([{ id: 'a', state: 'done' }]), []);          // a second end word for the same run raises nothing
  assert.deepEqual(w.update([{ id: 'b', state: 'paused' }]), []);
  assert.deepEqual(w.update([{ id: 'b', state: 'archived' }]), []);
  assert.deepEqual(w.update([{ id: 'b', state: 'cancelled' }]).map((x) => x.state), ['cancelled']);
});

test('the pacer: frames by default, every ms when given, one pending paint at a time', () => {
  const p = fakePage();
  let n = 0;
  const f = new R.Pacer(p.win, 0, () => n++);
  f.request(); f.request(); f.request();
  assert.equal(p.frame(), 1); assert.equal(n, 1);
  const e = new R.Pacer(p.win, 250, () => n++);
  e.request(); p.advance(0); assert.equal(n, 2);                         // the first paint is at once
  e.request(); e.request(); p.advance(100); assert.equal(n, 2);
  p.advance(150); assert.equal(n, 3);                                     // then no sooner than 250 ms after the last
  e.request(); e.cancel(); p.advance(1000); assert.equal(n, 3);
});

test('progress: the newest run as a bar with its value, earlier runs as a list, unknown states as their text', () => {
  const p = fakePage(), host = p.host();
  const c = new Progress(host, { label: 'Load', rows: [{ id: 'r3', state: 'running', step: 2, of: 3, percent: 40, words: 'Checking rows' },
    { id: 'r2', state: 'paused-by-ops', words: 'Held' }, { id: 'r1', state: 'done', by: 'ana', ended: '2026-12-30T09:00:00Z' }] });
  assert.equal(host.getAttribute('role'), 'group'); assert.equal(host.getAttribute('aria-label'), 'Load');
  const bar = host.all((n) => n.getAttribute('role') === 'progressbar')[0];
  assert.equal(bar.getAttribute('aria-valuenow'), '40');
  assert.match(bar.getAttribute('aria-valuetext'), /Running.*Step 2 of 3.*40 %.*Checking rows/);
  assert.equal(host.byClass('di-runs-fill')[0].style.props['--di-pct'], '40%');
  const earlier = host.all((n) => n.tagName === 'UL')[0];
  assert.equal(earlier.getAttribute('aria-label'), 'Earlier runs');
  assert.deepEqual(earlier.children.map((li) => li.byClass('di-runs-state')[0].textContent), ['paused-by-ops', 'Done']);
  assert.equal(earlier.children[0].dataset.state, 'other');
  assert.ok(text(earlier).includes('by ana'));
  assert.equal(earlier.all((n) => n.tagName === 'TIME')[0].getAttribute('datetime'), '2026-12-30T09:00:00.000Z');
  c.destroy();
});

test('progress: no percent is an indeterminate bar; steps draw the host words with the current one marked', () => {
  const p = fakePage(), host = p.host();
  new Progress(host, { rows: [{ id: 'a', state: 'queued' }], states: { queued: 'In the queue' } });
  const bar = host.all((n) => n.getAttribute('role') === 'progressbar')[0];
  assert.equal(bar.hasAttribute('aria-valuenow'), false);
  assert.ok(bar.classList.contains('di-runs-indeterminate'));
  assert.equal(host.byClass('di-runs-state')[0].textContent, 'In the queue');
  const h2 = p.host();
  new Progress(h2, { steps: ['Read', 'Check', 'Write'], rows: [{ id: 'a', state: 'running', step: 2, of: 3, words: 'row 5,000' }] });
  const items = h2.all((n) => n.tagName === 'LI');
  assert.deepEqual(items.map((li) => li.byClass('di-runs-stepword')[0].textContent), ['Read', 'Check', 'Write']);
  assert.deepEqual(items.map((li) => li.getAttribute('aria-current')), [null, 'step', null]);
  assert.ok(text(items[0]).includes('done'));
  assert.equal(h2.all((n) => n.getAttribute('role') === 'progressbar').length, 0);
});

test('progress: done / failed / cancelled once per run, decided when rows arrive even if the paint is capped', () => {
  const p = fakePage(), host = p.host();
  const c = new Progress(host, { rows: [{ id: 'a', state: 'running' }, { id: 'old', state: 'failed' }] });
  const got = listen(host, ['done', 'failed', 'cancelled']);
  c.setRows([{ id: 'a', state: 'running', percent: 90 }, { id: 'old', state: 'failed' }]);
  c.setRows([{ id: 'a', state: 'done', words: 'Loaded 10 rows', result: { rows: 10 } }, { id: 'old', state: 'failed' }]);
  c.setRows([{ id: 'b', state: 'running' }, { id: 'a', state: 'done' }]);
  assert.deepEqual(got.map(([n, d]) => [n, d.run.id, d.run.words]), [['done', 'a', 'Loaded 10 rows']]);   // before any paint
  assert.deepEqual(got[0][1].run.result, { rows: 10 });
  assert.equal(p.frame(), 1);                                                                        // three updates, one paint
  assert.equal(host.byClass('di-runs-now')[0].dataset.state, 'running');                             // the newest rows drawn
  c.setRows([{ id: 'b', state: 'cancelled' }, { id: 'a', state: 'done' }]);
  c.setRows([{ id: 'b', state: 'cancelled' }, { id: 'a', state: 'done' }]);
  assert.deepEqual(got.map(([n]) => n), ['done', 'cancelled']);
  c.setRows([{ id: 'f', state: 'running' }, { id: 'b', state: 'cancelled' }]);
  c.setRows([{ id: 'f', state: 'failed', words: 'No market data' }, { id: 'b', state: 'cancelled' }]);
  assert.deepEqual(got.map(([n]) => n), ['done', 'cancelled', 'failed']);                         // each end under its own name
  const late = p.host(), seen = listen(late, ['done', 'failed', 'cancelled']);
  const c2 = new Progress(late, {});
  c2.setRows([{ id: 'z', state: 'done' }]);
  c2.setRows([{ id: 'z', state: 'done' }]);
  assert.deepEqual(seen, []);                                                                         // ended when first seen
});

test('progress: Cancel only raises cancel {id}; the run is not drawn as cancelled until a row says so', () => {
  const p = fakePage(), host = p.host();
  const c = new Progress(host, { cancel: true, rows: [{ id: 'a', state: 'running', percent: 10 }] });
  const got = listen(host, ['cancel', 'cancelled']);
  const btn = host.byClass('di-runs-cancel')[0];
  assert.equal(btn.tagName, 'BUTTON'); assert.equal(btn.getAttribute('type'), 'button'); assert.equal(btn.textContent, 'Cancel');
  btn.focus(); btn.click(); btn.click();
  assert.deepEqual(got, [['cancel', { id: 'a' }]]);
  const again = host.byClass('di-runs-cancel')[0];
  assert.equal(again.textContent, 'Cancel asked'); assert.equal(again.disabled, true);
  assert.equal(host.byClass('di-runs-now')[0].dataset.state, 'running');
  assert.equal(p.doc.activeElement, again);                                                           // the repaint kept the reader on it
  c.setRows([{ id: 'a', state: 'running', percent: 12 }]); p.frame();
  assert.equal(host.byClass('di-runs-cancel')[0].textContent, 'Cancel asked');
  c.setRows([{ id: 'a', state: 'cancelled' }]); p.frame();
  assert.deepEqual(got.map(([n]) => n), ['cancel', 'cancelled']);
  assert.equal(host.byClass('di-runs-cancel').length, 0);
  const h2 = p.host();
  new Progress(h2, { rows: [{ id: 'a', state: 'running' }] });
  assert.equal(h2.byClass('di-runs-cancel').length, 0);                                                // not offered unless cancel: true
});

test('progress: text only (markup stays text), every option given as data; an every cap paints no sooner than asked', () => {
  const p = fakePage(), host = p.host();
  const c = new Progress(host, { every: 500, rows: [{ id: 'a', state: '<img src=x onerror=1>', words: '<script>x</script>' }] });
  assert.ok(text(host).includes('<img src=x onerror=1>'));
  assert.ok(text(host).includes('<script>x</script>'));
  assert.equal(host.all((n) => n.tagName === 'IMG' || n.tagName === 'SCRIPT').length, 0);
  c.setRows([{ id: 'a', state: 'running', percent: 1 }]); p.advance(0);
  c.setRows([{ id: 'a', state: 'running', percent: 2 }]); c.setRows([{ id: 'a', state: 'running', percent: 3 }]);
  p.advance(200); assert.equal(host.byClass('di-runs-fill')[0].style.props['--di-pct'], '1%');
  p.advance(300); assert.equal(host.byClass('di-runs-fill')[0].style.props['--di-pct'], '3%');
  assert.equal(p.frame(), 0);
  assert.deepEqual(c.getValue(), [{ id: 'a', state: 'running', percent: 3 }]);
  const empty = p.host(); new Progress(empty, { empty: 'Nothing has run' });
  assert.equal(text(empty), 'Nothing has run');
});
