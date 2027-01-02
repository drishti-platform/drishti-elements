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
/* The one containment auditor, frame/drishti_sandbox_audit.js (shipped in every release, inlined by a server only in harness mode), loaded
   here from its file: the Node tests and the browser suite judge a rendered tree with the same code, so the two cannot drift. It is written
   APART from the renderer and NOT generated from the vocabulary file (contract 9.1, I2): a mistake in one is caught by the other. */
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

export const AUDIT_FILE = new URL('../frame/drishti_sandbox_audit.js', import.meta.url);
const scope = {};
runInNewContext(readFileSync(AUDIT_FILE, 'utf8'), { window: scope }, { filename: 'drishti_sandbox_audit.js' });

/** @returns {{ok: boolean, nodes: number, bad: string[]}} */
export function audit(root) {
  return scope.__drishtiAudit(root);
}
