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
/* Elements 5.3, the job's run card and the bulk bar without a browser (node --test, drishti_fake-dom.mjs): the cancel hook's answers,
   nothing drawn as cancelled or saved before the host says so, the row limit, the server's problems on their cells, the selection. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { fakePage } from './drishti_fake-dom.mjs';
import { JobCard } from '../../elements/drishti-inputs-runs/src/drishti_job.js';
import * as M from '../../elements/drishti-inputs-runs/src/drishti_bulk-model.js';
import { BulkBar } from '../../elements/drishti-inputs-runs/src/drishti_bulk-bar.js';

const listen = (host, names) => { const got = []; names.forEach((n) => host.addEventListener('drishti:' + n, (e) => got.push([n, e.detail]))); return got; };
const settle = () => new Promise((r) => setImmediate(r));
const running = [{ id: 'r1', state: 'running', percent: 40 }];
const cancelOf = (host) => host.byClass('di-runs-cancel')[0];

test('job card: the hook takes Cancel; nothing is cancelled until a row says so', async () => {
  const p = fakePage(), host = p.host(), asked = [];
  const c = new JobCard(host, { rows: running, title: 'Load', cancel: true, hooks: { cancel: (id) => { asked.push(id); } } });
  const got = listen(host, ['cancel', 'cancelled']);
  assert.equal(host.getAttribute('role'), 'group');
  cancelOf(host).click();
  await settle();
  assert.deepEqual(asked, ['r1']);
  assert.equal(got.length, 0);                                        // the card answers for Cancel: no event escapes
  assert.equal(cancelOf(host).disabled, true);
  c.setRows([{ id: 'r1', state: 'cancelled' }]);
  p.frame();
  assert.deepEqual(got.map(([n]) => n), ['cancelled']);
  assert.equal(cancelOf(host), undefined);
  c.destroy();
});

test('job card: a withdrawn or refused cancel is offered again, with the words', async () => {
  for (const [answer, words] of [[() => false, ''], [() => ({ refused: 'Too late' }), 'Too late'], [() => Promise.reject(new Error('No right')), 'No right'],
    [() => { throw new Error('Broken'); }, 'Broken']]) {
    const p = fakePage(), host = p.host();
    const c = new JobCard(host, { rows: running, cancel: true, hooks: { cancel: answer } });
    cancelOf(host).click();
    await settle();
    assert.equal(cancelOf(host).disabled, false);
    assert.equal(host.byClass('di-job-note')[0].textContent, words);
    c.destroy();
  }
});

test('job card: without a hook the host gets cancel {id}', () => {
  const p = fakePage(), host = p.host();
  new JobCard(host, { rows: running, cancel: true });
  const got = listen(host, ['cancel']);
  cancelOf(host).click();
  assert.deepEqual(got, [['cancel', { id: 'r1' }]]);
});

test('bulk model: rows gathered, a value back to its original is no change, the limit, problems by record', () => {
  const m = new M.Pending(2);
  assert.equal(m.change('A', 'limit', 5, { original: 1, version: 7 }), true);
  assert.equal(m.change('B', 'limit', 6), true);
  assert.equal(m.change('C', 'limit', 7), false);
  assert.equal(m.change('A', 'note', 'x'), true);
  assert.deepEqual(m.records(), [{ key: 'A', values: { limit: 5, note: 'x' }, version: 7 }, { key: 'B', values: { limit: 6 } }]);
  m.change('B', 'limit', 2, { original: 2 });
  assert.equal(m.count, 1);
  assert.equal(M.bulkMax(9000), 500); assert.equal(M.bulkMax(0), 500);
  assert.deepEqual(M.bulkProblems({ 'records[0].limit': 'high', 'records[0]': 'stale', records: 'too many' }, m.records()),
    { cells: [{ key: 'A', field: 'limit', words: 'high' }], general: ['A: stale', 'too many'] });
});

test('bulk bar: save is raised once and nothing is forgotten until saved', () => {
  const p = fakePage(), host = p.host();
  const c = new BulkBar(host, { max: 2 });
  const got = listen(host, ['save', 'discard']);
  assert.equal(host.hidden, true);
  c.change('A', 'limit', 5);
  assert.equal(host.byClass('di-bulk-status')[0].textContent, '1 row changed');
  const save = host.byClass('di-bulk-save')[0];
  save.click(); save.click();
  assert.equal(got.length, 1);
  assert.equal(c.change('B', 'limit', 1), false);                     // in flight
  assert.deepEqual(c.setProblems({ 'records[0].limit': '<b>high</b>' }).cells, [{ key: 'A', field: 'limit', words: '<b>high</b>' }]);
  assert.equal(c.getValue().length, 1);
  save.click();
  c.failed('Not now');
  assert.ok(host.textContent.includes('Not now'));
  c.change('B', 'limit', 1);
  assert.equal(c.change('C', 'limit', 1), false);
  assert.ok(host.textContent.includes('No more than 2 rows'));
  save.click();
  c.saved();
  assert.deepEqual(c.getValue(), []);
  assert.equal(host.hidden, true);
});

test('bulk bar: an action takes the selected keys and is off when empty or above the limit', () => {
  const p = fakePage(), host = p.host();
  const c = new BulkBar(host, { max: 2, actions: [{ id: 'users.disable', label: 'Disable' }] });
  const got = listen(host, ['action']);
  const act = host.byClass('di-bulk-action')[0];
  c.setSelection(['u1', 'u2', 'u3']);
  assert.equal(act.disabled, true);
  assert.ok(host.textContent.includes('Choose at most 2 rows'));
  c.setSelection(['u1', 'u1', 'u2']);
  act.click();
  assert.deepEqual(got, [['action', { id: 'users.disable', keys: ['u1', 'u2'] }]]);
  c.setSelection([]);
  assert.equal(host.hidden, true);
});

test('bulk bar: the cells not saved yet, for the table\'s marks; taken back, saved and discarded', () => {
  const p = fakePage(), b = new BulkBar(p.host(), { max: 5 });
  b.change('r1', 'qty', 5, { original: 1 }); b.change('r2', 'px', 9, { original: 8 }); b.change('r1', 'px', 3, { original: 2 });
  assert.deepEqual(b.unsaved(), [{ key: 'r1', field: 'qty' }, { key: 'r1', field: 'px' }, { key: 'r2', field: 'px' }]);
  assert.equal(b.isUnsaved('r1'), true); assert.equal(b.isUnsaved('r2', 'qty'), false);
  b.change('r1', 'qty', 1, { original: 1 });
  assert.equal(b.isUnsaved('r1', 'qty'), false);
  b.discard();
  assert.deepEqual(b.unsaved(), []);
});
