/*
 * Drishti Elements
 *
 * Copyright (c) 2026 Ashutosh Sinha.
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
/* Writes drishti_sandbox_manifest.json: {contract, files: {name: sha256}} of the three files the server serves inside a frame document and
   of the vocabulary (contract 4.4). The server checks these hashes at start-up and refuses to serve frames on a mismatch.
   node elements/drishti-sandbox/tools/drishti_sandbox_manifest.mjs [--check] */
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const HERE = new URL('..', import.meta.url);
export const FILES = {
  'drishti_sandbox_nodes.js': 'frame/drishti_sandbox_nodes.js',   // the frame document's first script, then the runtime
  'drishti_sandbox_frame.js': 'frame/drishti_sandbox_frame.js',
  'drishti_sandbox_frame.css': 'frame/drishti_sandbox_frame.css',
  'drishti_sandbox_worker.js': 'frame/drishti_sandbox_worker.js',
  'drishti_render-vocabulary-1.json': 'contract/drishti_render-vocabulary-1.json',
  'drishti_sandbox_audit.js': 'frame/drishti_sandbox_audit.js',   // the containment audit: inlined by a server only in harness mode
};

export function manifest() {
  const files = {};
  Object.keys(FILES).forEach((name) => { files[name] = createHash('sha256').update(readFileSync(new URL(FILES[name], HERE))).digest('hex'); });
  return JSON.stringify({ contract: '1.0', files: files }, null, 2) + '\n';
}

if (import.meta.url === new URL(process.argv[1], 'file://').href) {
  const target = new URL('drishti_sandbox_manifest.json', HERE), text = manifest();
  if (process.argv.includes('--check')) {
    let now = '';
    try { now = readFileSync(target, 'utf8'); } catch (e) { now = ''; }
    if (now !== text) { process.stderr.write('drishti_sandbox_manifest.json is stale: run tools/drishti_sandbox_manifest.mjs\n'); process.exit(1); }
  } else { writeFileSync(target, text); }
}
