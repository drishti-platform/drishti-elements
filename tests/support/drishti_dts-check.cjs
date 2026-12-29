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
// Compiles TypeScript files with the compiler API under strict (no emit, no skipping of the declarations) and prints what is wrong.
// node drishti_dts-check.cjs <folder of the typescript package> <file.ts> ...      exit 1 when anything is reported
'use strict';
const [where, ...files] = process.argv.slice(2);
const ts = require(require('node:path').join(where, 'lib', 'typescript.js'));
const program = ts.createProgram(files, {
  strict: true, noImplicitAny: true, noEmit: true, skipLibCheck: false, types: [],
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
  lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts', 'lib.dom.asynciterable.d.ts'],
});
const found = ts.getPreEmitDiagnostics(program);
for (const d of found.slice(0, 60)) {
  const at = d.file ? d.file.fileName.split('node_modules/').pop() + ':' + (d.file.getLineAndCharacterOfPosition(d.start).line + 1) + ' ' : '';
  console.log(at + 'TS' + d.code + ' ' + ts.flattenDiagnosticMessageText(d.messageText, ' '));
}
console.log(found.length + ' diagnostics');
process.exit(found.length ? 1 : 0);
