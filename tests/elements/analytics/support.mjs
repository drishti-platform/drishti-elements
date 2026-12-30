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
/* TEST ONLY: what the analytics tests share: Arrow JS, the worker scope the analytics operations expect (self.location: the worker file's address;
   fetch: the static files, read from this checkout), the compiled vendored kernel file and a table maker. */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export const ROOT = new URL('../../../', import.meta.url);
export const A = createRequire(import.meta.url)('../../../vendor/apache-arrow/21.2.0/Arrow.es2015.min.js');
export const WORKER_URL = new URL('elements/drishti-analytics/drishti_analytics-worker.js', ROOT).href;
export const KERNEL_PATH = fileURLToPath(new URL('elements/drishti-analytics/kernel/drishti_kernel.wasm', ROOT));

/** The scope of a worker: self with its address and Arrow JS; fetch reads files of this checkout. */
export function workerScope() {
  globalThis.self = globalThis.self || {};
  Object.assign(globalThis.self, { Arrow: A, location: { href: WORKER_URL } });
  if (!globalThis.self.postMessage) { globalThis.self.postMessage = () => {}; }
  globalThis.fetch = async (u) => {
    const url = new URL(u);
    if (url.protocol !== 'file:') { return { ok: false, status: 404 }; }
    try { const b = readFileSync(url); return { ok: true, status: 200, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; } catch (e) { return { ok: false, status: 404 }; }
  };
}

/** The vendored kernel's bytes. */
export function kernelBytes() { const b = readFileSync(KERNEL_PATH); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); }

/** A file of tests/elements/analytics as bytes or JSON. */
export function fixture(name, json) { const b = readFileSync(new URL('tests/elements/analytics/' + name, ROOT)); return json ? JSON.parse(b.toString('utf8')) : b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); }

/** The rows of an Arrow answer as plain objects (BigInt as Number). */
export function rowsOf(bytes) {
  const t = A.tableFromIPC(new Uint8Array(bytes));
  return t.toArray().map((r) => { const o = r.toJSON(); Object.keys(o).forEach((k) => { if (typeof o[k] === 'bigint') { o[k] = Number(o[k]); } else if (o[k] && o[k].toArray) { o[k] = Array.from(o[k].toArray()); } }); return o; });
}
