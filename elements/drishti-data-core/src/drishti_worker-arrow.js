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
/* Arrow JS in a worker, from one fixed address: the vendored file, resolved from the worker file's own address (both worker files sit two folders
   below the static root). No message names the address (FD-2b section 6): a field of a message is never imported. Imported by the data worker file
   only, so it is not in the page's bundle; a library's worker built on the data worker reads it as self.drishtiArrow. */
import { ARROW_VENDOR } from './drishti_arrow.js';

let arrowLoaded = null;

/**
 * The vendored Arrow JS's fixed address, seen from a worker file two folders below the static root.
 * @param {string} workerHref the worker file's own address (self.location.href)
 * @returns {string}
 */
export function workerArrowUrl(workerHref) { return new URL('../../' + ARROW_VENDOR, workerHref).href; }

/**
 * Arrow JS inside a worker: loaded once from the fixed address (workerArrowUrl), or the one a test or the scope already holds.
 * @returns {Promise<Object>}
 */
export function workerArrow() {
  const scope = typeof self !== 'undefined' ? self : globalThis;
  if (scope.Arrow && scope.Arrow.tableFromIPC) { return Promise.resolve(scope.Arrow); }
  if (!arrowLoaded) {
    arrowLoaded = import(workerArrowUrl(scope.location.href)).then(() => {
      if (!scope.Arrow) { throw new Error('Arrow JS did not load in the worker'); }
      return scope.Arrow;
    }, (e) => { arrowLoaded = null; throw e; });
  }
  return arrowLoaded;
}
