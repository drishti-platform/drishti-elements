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
/* The data worker's operations a part adds (a library that needs a kernel run off the page's thread): `registerOp(name, fn)`, where
   fn(message, {tableOf}) returns the answer (plain data, or {result, transfer} with a transfer list). The worker file of the library imports its op
   module and then the data worker; DataWorker.run(op, key, payload) calls it in the worker, or on the page's thread when there is no worker: the same
   function, so the same answer either way. An operation may answer a promise: the worker waits for it.

   workerArrow(): Arrow JS in a worker, from one fixed address (the vendored file, resolved from the worker file's own address: both worker files sit
   two folders below the static root). No message names the address (FD-2b section 6): a field of a message is never imported. */
import { ARROW_VENDOR } from './drishti_arrow.js';

/** The operations added to the data worker, by name (registerOp fills it; the worker and the page's thread read it). */
export const OPS = new Map();

/**
 * Adds an operation to the data worker (and to the page's thread, for a table held without a worker).
 * @param {string} name
 * @param {function(Object, {tableOf: function(string): Object}): *} fn
 * @returns {void}
 */
export function registerOp(name, fn) { OPS.set(name, fn); }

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
