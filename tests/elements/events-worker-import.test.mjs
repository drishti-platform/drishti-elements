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
/* The shared-hub worker part imported by another worker (in another folder): its importScripts paths resolve from the part's OWN
   address (read from the stack, or the importer's self.DRISHTI_ELEMENTS_BASE), not from the importer's entry script; an onconnect the
   importer set stays and runs beside the hub's. */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import { serveSharedWorker } from '../../elements/drishti-events-link/src/drishti_index.js';

const PART = new URL('../../elements/drishti-events-link/drishti_events-worker.js', import.meta.url);
const code = fs.readFileSync(PART, 'utf8');

/** Runs the part as a classic script of a worker whose entry script is elsewhere; returns what importScripts was asked for. */
function importFrom(filename, base) {
  const asked = [];
  const self = { importScripts: (...u) => { asked.push(...u); }, location: { href: 'https://h.example/app/other/entry.js' } };
  if (base) { self.DRISHTI_ELEMENTS_BASE = base; }
  self.self = self;
  const ctx = vm.createContext(Object.assign(self, { Error, URL, globalThis: undefined }));
  ctx.importScripts = self.importScripts;
  try { vm.runInContext(code, ctx, { filename }); } catch (e) { /* the libraries are not really loaded: only the paths matter */ }
  return asked;
}

test('imported from a worker in another folder, the paths resolve from the part\'s own address', () => {
  const asked = importFrom('https://h.example/lib/elements/drishti-events-link/drishti_events-worker.js');
  assert.ok(asked.length >= 2);
  assert.ok(asked.every((u) => u.startsWith('https://h.example/lib/elements/')), asked.join());
  assert.ok(asked.includes('https://h.example/lib/elements/drishti-kernel/drishti_kernel.js'));
  assert.ok(asked.includes('https://h.example/lib/elements/drishti-events-link/drishti_events_link.js'));
});

test('the importer can set the base', () => {
  const asked = importFrom('anonymous.js', 'https://cdn.example/e/drishti-events-link/');
  assert.ok(asked.includes('https://cdn.example/e/drishti-kernel/drishti_kernel.js'), asked.join());
});

test('serveSharedWorker keeps an onconnect the importer set', () => {
  const calls = [];
  const scope = { onconnect: () => calls.push('importer') };
  serveSharedWorker(scope);
  scope.onconnect({ ports: [{ postMessage() {}, start() {} }] });
  assert.deepEqual(calls, ['importer']);
});
