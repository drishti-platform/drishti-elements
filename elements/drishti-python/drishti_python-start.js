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
/* The one start of the Pyodide runtime in a worker, for drishti-python's worker and Drishti Calc's (design PY-0 section 4: the 5.2 end of the
   two start-ups). A worker-side module beside the worker: a worker imports it, never the page bundle. It only loads the interpreter; what a worker
   does with it afterwards (Calc's bridge and cell output; drishti-python's prelude) stays with that worker. Everything is read from one
   folder on the worker's own origin, so Pyodide has no reason to look anywhere else. */

/**
 * The absolute address of a host-set path, refused unless it is on the worker's own origin (never another site, never a data: or blob: URL).
 * @param {string} path
 * @param {string} here the worker's own address (self.location.href)
 * @returns {string}
 */
export function sameOrigin(path, here) {
  const u = new URL(String(path), here), own = new URL(here);
  if (u.protocol !== own.protocol || u.host !== own.host) { throw new Error('refused: ' + path + ' is not on this origin'); }
  return u.href;
}

/**
 * Loads Pyodide from the runtime folder: its module, lock file, standard library and packages, all named explicitly.
 * @param {string} runtime the runtime folder's address on this origin, ending in '/'
 * @param {{here?: string, env?: Object<string, string>, stdout?: function(string): void, stderr?: function(string): void,
 *   importModule?: function(string): Promise<Object>}} [o] here: the worker's address (default self.location.href); env: the interpreter's
 *   environment (default Pyodide's own); stdout, stderr: where Python's output goes (default nowhere); importModule: for tests
 * @returns {Promise<Object>} the Pyodide interpreter
 */
export async function startPyodide(runtime, o) {
  o = o || {};
  const base = sameOrigin(runtime, o.here || self.location.href);
  const { loadPyodide } = await (o.importModule || ((u) => import(u)))(base + 'pyodide.mjs');
  const at = base.indexOf('file:') === 0 ? decodeURIComponent(new URL(base).pathname) : base;   // file: only under Node (tests): Pyodide reads paths there
  const silent = () => {};
  const options = {
    indexURL: at, packageBaseUrl: at, lockFileURL: at + 'pyodide-lock.json', stdLibURL: at + 'python_stdlib.zip', cdnUrl: at,
    stdout: o.stdout || silent, stderr: o.stderr || silent
  };
  if (o.env) { options.env = o.env; }
  return loadPyodide(options);
}

/**
 * Takes Pyodide's `js` and `pyodide_js` modules out of its own module table (its finder's proxies, not only sys.modules), for a worker that
 * runs declared functions only (S15 review 6.5). A worker whose Python is meant to reach JavaScript (Calc) does not call it.
 * @param {Object} py the interpreter
 * @returns {void}
 */
export function hideJsModules(py) {
  ['js', 'pyodide_js'].forEach((n) => { try { py.unregisterJsModule(n); } catch (e) { /* not registered in this runtime */ } });
}
