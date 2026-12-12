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
/* A tree over a Data Protocol table without a page or a server: rdpChildren asks a fake source for a node's children by an exact set filter on
   the parent column, the top level by a blank one, reads every page, and imports nothing of drishti-data. Status chips (L16) and the notices
   option of the tree card chrome are checked here at the level of their pure parts. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from '../../elements/drishti-tree-core/src/drishti_index.js';

const ROWS = [{ id: 'a', parent: null, label: 'A' }, { id: 'b', parent: 'a', label: 'B' }, { id: 'c', parent: 'a', label: 'C' }, { id: 'd', parent: 'b', label: 'D' }];
function fake(rows, log) {
  return { getRows(req) {
    log.push(JSON.parse(JSON.stringify(req)));
    const f = req.filterModel.parent, hit = rows.filter((r) => (f.type === 'blank' ? r.parent === null : f.values.indexOf(r.parent) >= 0));
    return Promise.resolve({ rows: hit.slice(req.startRow, req.endRow), rowCount: hit.length });
  } };
}

test('the top level is a blank filter and a node\'s children an exact set filter on the parent column', async () => {
  const log = [], hook = T.rdpChildren(fake(ROWS, log), { parent: 'parent' });
  assert.deepEqual((await hook.root()).map((r) => r.id), ['a']);
  assert.deepEqual(log[0].filterModel, { parent: { type: 'blank' } });
  assert.deepEqual((await hook({ id: 'a', label: 'A', kind: '', path: ['a'], data: ROWS[0] })).map((r) => r.id), ['b', 'c']);
  assert.deepEqual(log[1].filterModel, { parent: { type: 'set', values: ['a'] } });
  assert.deepEqual(await hook({ id: 'c', label: 'C', kind: '', path: ['a', 'c'], data: ROWS[2] }), []);
  assert.deepEqual(await hook(null).then((r) => r.length), 1, 'no node: the top level');
});

test('a key names the field of the node\'s row that its children hold; every page is read', async () => {
  const many = [];
  for (let i = 0; i < 1203; i++) { many.push({ id: 'n' + i, parent: 'P', label: 'x' + i }); }
  const log = [], hook = T.rdpChildren(fake(many, log), { parent: 'parent', key: 'code', pageRows: 500 });
  assert.equal((await hook({ id: 'ignored', label: '', kind: '', path: [], data: { code: 'P' } })).length, 1203);
  assert.equal(log.length, 3);
  assert.deepEqual(await hook({ id: 'x', label: '', kind: '', path: [], data: {} }), [], 'a node without the key has no children to ask');
});

test('more children than maxPages say so instead of being cut silently; a bad call is refused at once', async () => {
  const many = []; for (let i = 0; i < 30; i++) { many.push({ id: 'n' + i, parent: 'P' }); }
  await assert.rejects(T.rdpChildren(fake(many, []), { parent: 'parent', pageRows: 10, maxPages: 2 })({ id: 'P', data: {} }), /cut/);
  assert.throws(() => T.rdpChildren({}, { parent: 'p' }), /getRows/);
  assert.throws(() => T.rdpChildren(fake([], []), {}), /parent/);
});

test('drishti-tree imports nothing of drishti-data', () => {
  ['drishti-tree-core', 'drishti-tree-grid', 'drishti-tree-spans', 'drishti-tree-decomposition'].forEach((lib) => {
    const dir = new URL('../../elements/' + lib + '/src/', import.meta.url);
    fs.readdirSync(dir).forEach((f) => { assert.ok(!/drishti-data/.test(fs.readFileSync(new URL(f, dir), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')), f); });
  });
});

test('a node\'s status word becomes a chip word and a tone from the host\'s tones, never a made-up status', () => {
  const n = { values: {}, data: { status: 'near' } };
  assert.deepEqual(T.nodeStatus(n, undefined, { near: 'warn' }), { word: 'near', tone: 'warn' });
  assert.deepEqual(T.nodeStatus(n, 'status', {}), { word: 'near', tone: null });
  assert.deepEqual(T.nodeStatus({ values: { s: 'ok' }, data: { s: 'no' } }, 's', { ok: 'good' }), { word: 'ok', tone: 'good' }, 'the node\'s values first');
  assert.equal(T.nodeStatus({ values: {}, data: {} }), null);
  assert.equal(T.nodeStatus({ values: {}, data: { status: { $masked: true } } }), null, 'a restricted or object status draws no chip');
  assert.equal(T.nodeStatus(null), null);
});
