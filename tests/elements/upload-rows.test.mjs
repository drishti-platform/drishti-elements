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
/* Elements 5.3, the upload file list and the rows editor without a browser (node --test, tests/support/fake_dom.mjs): no address and no byte
   sent by the element, only the server's five facts kept, refused files never a value, Remove, the most files, focus; a rows field as a
   live form, min and max, add / remove / move, the server's problems at their cells. The drawn look and axe run in the browser
   suite. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FakeEvent, fakePage } from '../support/fake_dom.mjs';
import * as U from '../../elements/drishti-inputs-runs/src/drishti_index.js';
import { UploadList } from '../../elements/drishti-inputs-runs/src/drishti_index.js';
import { FileDrop } from '../../elements/drishti-inputs-core/src/drishti_index.js';
import * as M from '../../elements/drishti-inputs-forms/src/drishti_rows.js';
import { Rows, rowsWidget } from '../../elements/drishti-inputs-forms/src/drishti_rows.js';
import { Form } from '../../elements/drishti-inputs-forms/src/drishti_index.js';

const listen = (host, names) => { const got = []; names.forEach((n) => host.addEventListener('drishti:' + n, (e) => got.push([n, e.detail]))); return got; };
const file = (name, size) => ({ name: name, size: size || 100 });
const reply = (handle, extra) => Object.assign({ handle: handle, name: 'a.jsonl', bytes: 100, mediaType: 'application/x-ndjson', checks: [{ name: 'type', ok: true, words: 'JSON lines' }] }, extra);

test('upload model: a reply keeps five facts, a failed check or no handle refuses, sizes as words', () => {
  assert.deepEqual(Object.keys(U.replyFacts(reply('h1', { sha256: 'abc', path: '/x' }))), ['handle', 'name', 'bytes', 'mediaType', 'checks']);
  assert.equal(U.refusedWords(U.replyFacts(reply('h1'))), null);
  assert.equal(U.refusedWords(U.replyFacts(reply(''))), '');
  assert.equal(U.refusedWords(U.replyFacts(reply('h1', { checks: [{ name: 'scan', ok: false, words: 'Scanner refused it' }] }))), 'Scanner refused it');
  assert.equal(U.maxFiles(undefined), 1); assert.equal(U.maxFiles('3'), 3); assert.equal(U.maxFiles(-2), 1);
  assert.deepEqual(U.endings(['.jsonl', 'text/csv', '.gz']), ['.jsonl', '.gz']);
  assert.equal(U.sizeText(512), '512 B'); assert.equal(U.sizeText(1500), '1.5 KB'); assert.equal(U.sizeText(2e9), '2 GB');
});

test('upload: a chosen file raises send, progress moves its bar, the accepted reply becomes the value without a hash', () => {
  const p = fakePage(), host = p.host();
  const c = new UploadList(host, { accept: ['.jsonl'] });
  const got = listen(host, ['send', 'files', 'refused', 'pick']);
  assert.equal(c.drop.take(file('a.jsonl', 200)), true);
  assert.deepEqual(got.map(([n]) => n), ['send']);                              // FileDrop's own pick stays inside
  const id = got[0][1].id;
  assert.equal(c.busy, true);
  c.setProgress(id, 50);
  const bar = host.all((n) => n.getAttribute('role') === 'progressbar' && n.getAttribute('aria-label') === 'Upload of a.jsonl')[0];
  assert.equal(bar.getAttribute('aria-valuenow'), '25');
  assert.equal(c.setReply(id, reply('h1', { sha256: 'abc' })), true);
  assert.equal(c.busy, false);
  assert.equal(got[1][0], 'files');
  assert.equal(got[1][1].files[0].handle, 'h1');
  assert.equal('sha256' in got[1][1].files[0], false);
  assert.ok(host.textContent.includes('Passed') && host.textContent.includes('JSON lines') && host.textContent.includes('Ready'));
  c.setRefused(id, 'late');                                                     // a finished line takes no more reports
  assert.equal(c.getValue().length, 1);
  c.drop.take(file('a.exe'));
  assert.equal(got[got.length - 1][0], 'refused');
  c.destroy();
});

test('upload: a refused file is never a value; one file replaces the old; Remove raises the handle and moves the focus', () => {
  const p = fakePage(), host = p.host();
  const c = new UploadList(host, {});
  const got = listen(host, ['send', 'remove', 'files']);
  c.add([file('a.jsonl')]);
  assert.equal(c.setReply(got[0][1].id, reply('h1', { checks: [{ name: 'scan', ok: false, words: '<b>bad</b>' }] })), false);
  assert.deepEqual(c.getValue(), []);
  assert.ok(host.textContent.includes('<b>bad</b>'));
  c.add([file('b.jsonl')]);                                                     // max 1: the old line goes first
  assert.deepEqual(got.map(([n]) => n), ['send', 'remove', 'send']);
  assert.equal(got[1][1].handle, '');
  c.setReply(got[2][1].id, reply('h2'));
  host.byClass('di-upload-remove')[0].click();
  assert.deepEqual(got.slice(-2), [['remove', { id: got[2][1].id, handle: 'h2' }], ['files', { files: [] }]]);
  assert.equal(p.doc.activeElement, c.drop.zone);
});

test('upload: several files keep their order, the ones above the most are refused, disabled takes none', () => {
  const p = fakePage(), host = p.host();
  const c = new UploadList(host, { multiple: 2 });
  const got = listen(host, ['send', 'refused']);
  c.add([file('1'), file('2'), file('3')]);
  assert.deepEqual(got.map(([n]) => n), ['send', 'send', 'refused']);
  c.setReply(got[1][1].id, reply('h2'));
  c.setReply(got[0][1].id, reply('h1'));
  assert.deepEqual(c.getValue().map((f) => f.handle), ['h1', 'h2']);
  c.setDisabled(true);
  c.add([file('4')]);
  assert.equal(got.length, 3);
});

test('upload model: the zone line and the state words', () => {
  assert.equal(U.zoneHint(['.jsonl', '.gz', '.zip'], 2e9, 4), '.jsonl, .gz or .zip \u00b7 up to 2 GB \u00b7 4 files at most');
  assert.equal(U.zoneHint([], 0, 1), 'one file');
  assert.equal(U.limitBytes('2000'), 2000); assert.equal(U.limitBytes(-1), 0); assert.equal(U.limitBytes('x'), 0);
  assert.deepEqual(['sending', 'done', 'failed', 'refused'].map((k) => U.stateWords(k, 62)), ['Uploading 62 %', 'Ready', 'Checks failed', 'Refused']);
});

test('upload list: the zone says its words, a refused ending or size is a card never sent, Cancel while sending, ready when every card is', () => {
  const p = fakePage(), host = p.host();
  const c = new UploadList(host, { accept: ['.jsonl', '.gz', '.zip', 'text/csv'], multiple: 4, maxBytes: 1000, label: 'Load a file' });
  const got = listen(host, ['send', 'refused', 'ready', 'remove', 'files']);
  const title = host.byClass('di-upload-title')[0];
  assert.equal(title.textContent, 'Drop files here');
  assert.ok(host.textContent.includes('Choose files'));
  assert.ok(host.textContent.includes('.jsonl, .gz or .zip \u00b7 up to 1 KB \u00b7 4 files at most'));
  assert.equal(c.drop.input.getAttribute('accept'), '.jsonl,.gz,.zip');
  assert.equal(c.drop.zone.getAttribute('role'), 'button');
  c.drop.zone.dispatchEvent(new FakeEvent('dragenter', { bubbles: true }));
  assert.equal(title.textContent, 'Release to upload');
  c.drop.zone.dispatchEvent(new FakeEvent('dragleave', { bubbles: true }));
  assert.equal(title.textContent, 'Drop files here');
  c.add([file('positions.jsonl.gz', 500), file('notes.pdf', 90), file('huge.zip', 5000)]);
  assert.deepEqual(got.map(([n]) => n), ['send', 'refused', 'refused']);
  assert.equal(title.textContent, 'Drop more files here');
  const cards = host.byClass('di-upload-file');
  assert.deepEqual(cards.map((x) => x.dataset.state), ['sending', 'refused', 'refused']);
  assert.ok(cards[1].textContent.includes('This file type is not accepted. Accepted: .jsonl, .gz, .zip.'));
  assert.ok(cards[2].textContent.includes('larger than 1 KB'));
  const id = got[0][1].id;
  c.setProgress(id, 310);
  assert.ok(cards[0].textContent.includes('Uploading 62 %'));
  const cancel = cards[0].byClass('di-upload-remove')[0];
  assert.equal(cancel.textContent, 'Cancel');
  assert.equal(cancel.getAttribute('aria-label'), 'Cancel the upload of positions.jsonl.gz');
  assert.equal(c.ready, false);
  host.byClass('di-upload-file')[1].byClass('di-upload-remove')[0].click();      // Remove on a refused card: never sent, no handle
  host.byClass('di-upload-file')[1].byClass('di-upload-remove')[0].click();
  assert.equal(c.setReply(id, reply('h1', { checks: [{ name: 'cols', ok: true, words: '12 columns as expected' }, { name: 'rows', ok: true, words: '1,204 rows, no empty keys' }] })), true);
  assert.equal(c.ready, true);
  const ready = got.filter(([n]) => n === 'ready').map(([, d]) => d.ready);
  assert.deepEqual(ready, [true]);
  const card = host.byClass('di-upload-file')[0];
  assert.ok(card.textContent.includes('Ready') && card.textContent.includes('12 columns as expected') && card.textContent.includes('Remove'));
  c.add([file('trades.zip', 300)]);
  assert.equal(c.ready, false);
  const id2 = got.filter(([n]) => n === 'send').pop()[1].id;
  c.setReply(id2, reply('h2', { checks: [{ name: 'cols', ok: true, words: 'Columns as expected' }, { name: 'keys', ok: false, words: '3 rows have no trade id (rows 14, 90, 311)' }] }));
  const failed = host.byClass('di-upload-file')[1];
  assert.equal(failed.dataset.state, 'failed');
  assert.ok(failed.textContent.includes('Checks failed') && failed.textContent.includes('Failed') && failed.textContent.includes('3 rows have no trade id'));
  assert.deepEqual(c.getValue().map((x) => x.handle), ['h1']);
  assert.deepEqual(got.filter(([n]) => n === 'ready').map(([, d]) => d.ready), [true, false]);
});

const FIELDS = [{ id: 'account', type: 'enum', options: ['cash', 'fees'], required: true }, { id: 'amount', label: 'Amount', type: 'money', currency: 'USD' },
  { id: 'note', type: 'text' }, { id: 'secret', type: 'password' }, { id: 'sub', type: 'rows' }];

test('rows model: the schema, the limits, the fields a row does not take, problem paths', () => {
  const s = M.rowsSchema({ fields: FIELDS, required: true, max: 999 }, 'Line', 'Lines').properties.rows;
  assert.deepEqual(Object.keys(s.items.properties), ['account', 'amount', 'note']);
  assert.deepEqual([s.minItems, s.maxItems, s.items.required], [1, 200, ['account']]);
  assert.deepEqual(s.items.properties.account.enum, ['cash', 'fees']);
  assert.equal(s.items.properties.amount.currency, 'USD');
  assert.equal(M.rowsSchema({ fields: FIELDS }, 'Line', 'Lines').properties.rows.maxItems, 50);
  assert.throws(() => M.rowsSchema({ fields: [{ id: 'x', type: 'file' }] }, 'Line', 'Lines'), /at least one field/);
  assert.deepEqual(M.rowsProblems({ 'lines[1].amount': 'Too big', lines: 'Unbalanced', linesX: 'no', other: 'no' }, 'lines'), { 'rows[1].amount': 'Too big', rows: 'Unbalanced' });
  assert.equal(M.sameRows([{ a: 1, b: undefined }], [{ a: 1 }]), true);
  assert.equal(M.sameRows([{ a: 1 }], [{ a: 2 }]), false);
});

test('rows: add, remove and move keep whole records; change carries the rows; min and max hold', () => {
  const p = fakePage(), host = p.host();
  const c = new Rows(host, { name: 'lines', fields: FIELDS, min: 1, max: 3, rows: [{ account: 'cash', amount: 5 }] });
  const got = listen(host, ['change']);
  const act = (label) => host.all((n) => n.tagName === 'BUTTON' && (n.getAttribute('aria-label') === label || n.textContent === label))[0];
  assert.equal(act('Remove Line 1').hasAttribute('disabled'), true);             // at min
  act('Add line').click();
  assert.equal(c.getValue().length, 2);
  act('Move Line 2 up').click();
  assert.deepEqual(c.getValue(), [{}, { account: 'cash', amount: 5 }]);
  act('Remove Line 1').click();
  assert.deepEqual(c.getValue(), [{ account: 'cash', amount: 5 }]);
  assert.equal(got.length, 3);
  assert.deepEqual(Object.keys(got[2][1]), ['rows']);                           // never the form's own path detail
  act('Add line').click(); act('Add line').click();
  assert.equal(act('Add line').hasAttribute('disabled'), true);                 // at max
});

test('rows: problems at their cells, cleared by a move; validate names the field; the same rows redraw nothing', () => {
  const p = fakePage(), host = p.host();
  const c = new Rows(host, { name: 'lines', fields: FIELDS, rows: [{ account: 'cash', amount: 5 }, { amount: 1 }] });
  assert.deepEqual(Object.keys(c.validate().errors), ['lines[1].account']);
  c.setProblems({ 'lines[0].amount': 'Above the limit' });
  assert.ok(host.textContent.includes('Above the limit'));
  host.all((n) => n.getAttribute('aria-label') === 'Move Line 2 up')[0].click();
  assert.equal(host.textContent.includes('Above the limit'), false);
  const first = host.all((n) => n.tagName === 'INPUT')[0];
  c.setRows(c.getValue());
  assert.equal(host.all((n) => n.tagName === 'INPUT')[0], first);
  c.setRows([{ account: 'fees', amount: 2 }]);
  assert.deepEqual(c.getValue(), [{ account: 'fees', amount: 2 }]);
  const big = new Rows(p.host(), { fields: FIELDS, max: 2, rows: [{}, {}, {}] });
  assert.equal(big.getValue().length, 2);
});

test('rows as a form field: the part defines the widget rows; a field that names it draws the rows and gives the form whole records', () => {
  const p = fakePage(), host = p.host();
  const f = new Form(host, { schema: { type: 'object', properties: { lines: { type: 'array', title: 'Lines', widget: 'rows', options: { fields: FIELDS, max: 3 } } } },
    value: { lines: [{ account: 'cash', amount: 5 }] } });
  assert.equal(typeof rowsWidget, 'function');
  assert.equal(host.querySelectorAll('.di-rows').length, 1);
  assert.deepEqual(f.getValue().lines, [{ account: 'cash', amount: 5 }]);
  f.destroy();
});

/* An XMLHttpRequest that answers each send at once with the next body of the list. */
const answering = (page, bodies) => {
  let n = 0;
  page.win.XMLHttpRequest = class {
    constructor() { this.upload = {}; }
    open() {}
    setRequestHeader() {}
    send() { const [status, body] = bodies[n++]; this.status = status; this.responseText = body; Promise.resolve().then(() => this.onload()); }
    abort() {}
  };
};

test('file drop: done carries the typed reply (five facts, no hash) beside the raw body; a body that is no record has none', async () => {
  const p = fakePage(), host = p.host();
  const c = new FileDrop(host, {});
  const got = listen(host, ['done', 'file']);
  answering(p, [[201, JSON.stringify(reply('h1', { sha256: 'abc' }))], [500, 'gateway down'], [200, '[1]']]);
  c.take(file('a.jsonl'));
  const r = await c.send('/up');
  assert.equal(r.body.sha256, 'abc');                                           // the raw body is what it was
  assert.equal(got[0][1].body.sha256, 'abc');
  assert.deepEqual(got[0][1].reply, U.replyFacts(reply('h1')));
  assert.deepEqual(got[0][1].replies, [{ path: 'a.jsonl', status: 201, reply: got[0][1].reply }]);
  c.take(file('b.jsonl'));
  await c.send('/up');
  assert.equal(got[1][1].reply, null);
  c.take(file('c.jsonl'));
  await c.send('/up');
  assert.equal(got[2][1].reply, null);
});

test('file drop: many files send one typed reply each, on file and together on done', async () => {
  const p = fakePage(), host = p.host();
  const c = new FileDrop(host, { multiple: true });
  const got = listen(host, ['done', 'file']);
  answering(p, [[201, JSON.stringify(reply('h1'))], [409, JSON.stringify({ checks: [{ name: 'dup', ok: false, words: 'Already there' }], secret: 1 })]]);
  c.takeMany([{ file: file('a.jsonl'), path: 'a.jsonl' }, { file: file('b.jsonl'), path: 'in/b.jsonl' }]);
  await c.sendMany((it) => '/up/' + it.path);
  assert.deepEqual(got.map(([n]) => n), ['file', 'file', 'done']);
  assert.equal(got[0][1].reply.handle, 'h1');
  assert.equal(got[1][1].reply.checks[0].words, 'Already there');
  assert.equal('secret' in got[1][1].reply, false);
  const done = got[2][1];
  assert.deepEqual(done.replies.map((x) => [x.path, x.status, x.reply.handle]), [['a.jsonl', 201, 'h1'], ['in/b.jsonl', 409, '']]);
  assert.equal(done.reply, null);                                               // several files: read `replies`
  assert.equal(done.body.length, 2);
});

/* what a Sutra may read of an event: its manifest's fields, less those marked x-code (code only), through arrays, unions and named types */
const manifest = JSON.parse(readFileSync(new URL('../../elements/drishti_kinds.json', import.meta.url), 'utf8')).kinds.find((k) => k.kind === 'el.file-drop');
const DEFS = JSON.parse(readFileSync(new URL('../../elements/drishti-inputs-core/drishti_options.schema.json', import.meta.url), 'utf8')).$defs;
const readable = (schema, value) => {
  if (!schema || 'x-code' in schema || value === null || value === undefined) { return undefined; }
  if (schema.$ref) { return readable(DEFS[schema.$ref.split('/').pop()], value); }
  if (schema.anyOf) { return readable(schema.anyOf.find((s) => s.type !== 'null'), value); }
  if (schema.type === 'array') { return value.map((v) => readable(schema.items, v)); }
  if (schema.properties) { return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, readable(schema.properties[k], v)])); }
  assert.ok(['string', 'number', 'boolean', 'integer'].includes(schema.type), 'an open shape a Sutra could read: ' + JSON.stringify(schema));
  return value;
};

test('file drop: nothing seeded in the raw server answer is readable by a Sutra, for one file or several', async () => {
  const seed = 'SEEDED-SECRET';
  const answer = JSON.stringify(reply('h1', { sha256: seed, token: { inner: seed }, checks: [{ name: 'scan', ok: true, words: 'ok', detail: seed }] }));
  for (const many of [false, true]) {
    const p = fakePage(), host = p.host();
    const c = new FileDrop(host, { multiple: many });
    const got = listen(host, ['done', 'file']);
    answering(p, [[201, answer], [201, answer]]);
    if (many) { c.takeMany([{ file: file('a.jsonl'), path: 'a.jsonl' }, { file: file('b.jsonl'), path: 'b.jsonl' }]); await c.sendMany(() => '/up'); } else { c.take(file('a.jsonl')); await c.send('/up'); }
    assert.equal(got.length, many ? 3 : 1);
    for (const [name, detail] of got) {
      assert.match(JSON.stringify(detail), new RegExp(seed), 'the seed is in the event for a page script');
      assert.doesNotMatch(JSON.stringify([detail.reply, detail.replies]), new RegExp(seed), name + ': the typed reply as it is sent');
      const seen = JSON.stringify(readable(manifest.eventDetail[name].detail, detail));
      assert.doesNotMatch(seen, new RegExp(seed), name);
      assert.match(seen, /"handle":"h1"/, name);
    }
  }
});
