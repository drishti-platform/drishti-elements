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
/* The Python worker (a module worker, preview): runs a declared, reviewed Python function by name in Pyodide (CPython on WebAssembly), off the
   page's thread. No code travels in a message: the page sends a name and arguments; the worker fetches the function's file from the host's own
   origin, checks its SHA-256 against the host-set table, runs the file once in its own namespace and then calls only the declared function.
   The runtime is loaded from the same origin (the lock file, the standard library and the packages named explicitly, so Pyodide has no
   reason to look anywhere else); `js` and `pyodide_js` are unregistered from Pyodide and hidden from Python, and the worker has no DOM.

   Messages in, and only these keys: {id, name, args}. The first is name 'drishti.init' with args {runtime, functions} (the host-set runtime
   address and function table); every later one calls a function of that table. A message with any other key (code, source, ...) is refused.
   Out: {id, started: true} (the function is prepared: the call's limit starts) then {id, ok: true, value, ms} (typed arrays transferred) |
   {id, ok: false, error: {name, message, pythonType, line, detail}}; and {id, progress: text}.

   The response that serves this file carries the host's worker policy: script-src 'self' 'wasm-unsafe-eval' (and connect-src naming only the
   host's static files and the runtime). That exception is on this file's response alone; no page ever has it. Started by PythonRunner
   (src/drishti_python-runner.js). */
// TEMPORARY DUPLICATE (accepted until Elements 5.2, design PY-0 section 4): the runtime start-up below repeats Drishti Calc's worker
// (drishti-console/web/static/js/drishti_calc-worker.js, init). In 5.2 both share one start-up module.
import { checkValue, freezeValue } from './src/drishti_python-shapes.js';

const KEYS = ['args', 'id', 'name'];
const PRELUDE = [
  'import sys, hashlib',
  'def _drishti_load(src, sha, filename, fname):',
  '    if hashlib.sha256(src.encode("utf-8")).hexdigest() != sha:',
  '        raise PermissionError(filename + ": SHA-256 does not match the host table")',
  '    ns = {"__name__": "drishti_fn", "__file__": filename}',
  '    exec(compile(src, filename, "exec"), ns)',
  '    fn = ns.get(fname)',
  '    if not callable(fn):',
  '        raise NameError(filename + " has no function " + fname)',
  '    return fn',
  'def _drishti_in(v, kind):',
  '    import numpy as np',
  '    dt = {"float64": np.float64, "float32": np.float32, "int32": np.int32, "uint8": np.uint8}',
  '    if kind == "matrix":',
  '        return np.asarray(v["data"].to_py(), dtype=np.float64).reshape(tuple(v["shape"]))',
  '    return np.asarray(v.to_py(), dtype=dt[kind])',
  'def _drishti_out(v, kind):',
  '    import numpy as np',
  '    dt = {"float64[]": np.float64, "float32[]": np.float32, "int32[]": np.int32, "uint8[]": np.uint8}',
  '    if kind in dt:',
  '        a = np.ascontiguousarray(np.asarray(v, dtype=dt[kind]).ravel())',
  '        return a',
  '    if kind == "matrix":',
  '        a = np.ascontiguousarray(np.asarray(v, dtype=np.float64))',
  '        return {"data": a.ravel(), "shape": list(a.shape)}',
  '    if kind == "number":',
  '        return float(v)',
  '    if kind == "boolean":',
  '        return bool(v)',
  '    return v',
  'for _m in ("js", "pyodide_js"):',
  '    sys.modules[_m] = None',
  'del _m'
].join('\n');

let py = null, table = null, booting = null, fatal = null;   // fatal: the interpreter can run nothing more (a wasm trap, Pyodide's fatal error)
const fns = new Map();

function post(msg, transfer) { self.postMessage(msg, transfer || []); }

/** @private an address the host set must be a path on this origin (never another site, never a data: or blob: URL) */
function sameOrigin(path) {
  const u = new URL(String(path), self.location.href);
  if (u.origin !== self.location.origin) { throw new Error('refused: ' + path + ' is not on this origin'); }
  return u.href;
}

async function boot(runtime, id) {
  const base = sameOrigin(runtime);
  post({ id, progress: 'Preparing Python…' });
  const { loadPyodide } = await import(base + 'pyodide.mjs');
  const at = base.indexOf('file:') === 0 ? decodeURIComponent(new URL(base).pathname) : base;   // file: only under Node (the vector tests): Pyodide reads paths there
  py = await loadPyodide({
    indexURL: at, packageBaseUrl: at, lockFileURL: at + 'pyodide-lock.json', stdLibURL: at + 'python_stdlib.zip', cdnUrl: at,
    stdout: () => {}, stderr: () => {}
  });
  // js and pyodide_js leave Pyodide's own module table (its finder's jsproxies on sys.meta_path), not only sys.modules (S15 review 6.5)
  ['js', 'pyodide_js'].forEach((n) => { try { py.unregisterJsModule(n); } catch (e) { /* not registered in this runtime */ } });
  py.runPython(PRELUDE);
}

/** @private a Python exception (or any failure) in the shape of PythonError: the traceback only in detail */
function failure(err, file) {
  const text = String((err && err.message) || err);
  const pythonType = (err && err.type) || null;
  let line = null;
  if (file) {
    const re = new RegExp('File "' + file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '", line (\\d+)', 'g');
    let m;
    while ((m = re.exec(text))) { line = Number(m[1]); }
  }
  const last = text.trim().split('\n').pop();
  const message = pythonType && last.indexOf(pythonType + ':') === 0 ? last.slice(pythonType.length + 1).trim() : last;
  const out = { name: pythonType ? 'PythonError' : ((err && err.name) || 'Error'), message, pythonType, line, detail: pythonType ? text : null };
  // a Python exception leaves the interpreter usable; a WebAssembly trap or Pyodide's own fatal error does not: the page must end this worker
  if (!pythonType && ((err && err.name === 'RuntimeError') || /fatal(ly)? (error|failed)|Aborted\(|memory access out of bounds|unreachable executed/i.test(text))) {
    out.fatal = true;
  }
  return out;
}

async function fnOf(name) {
  if (fns.has(name)) { return fns.get(name); }
  const f = table[name];
  const res = await fetch(sameOrigin(f.url), { credentials: 'same-origin' });
  if (!res.ok) { throw new Error('the function file of ' + name + ' answered ' + res.status); }
  const src = await res.text();
  const wanted = (f.packages || []).filter((p) => !(py.loadedPackages || {})[p]);
  if (wanted.length) { post({ id: 0, progress: 'Loading ' + wanted.join(', ') + '…' }); await py.loadPackage(wanted, { messageCallback: () => {}, errorCallback: () => {} }); }
  if (!(py.loadedPackages || {}).numpy) { await py.loadPackage(['numpy'], { messageCallback: () => {}, errorCallback: () => {} }); }   // the argument conversion uses numpy
  const load = py.globals.get('_drishti_load');
  try {
    const fn = load(src, f.sha256, f.file || f.url, f.function || name.split('.').pop());
    fns.set(name, fn);
    return fn;
  } finally { load.destroy(); }
}

/** @private the JavaScript value of one declared argument, as Python receives it */
function toPython(v, kind) {
  const conv = py.globals.get('_drishti_in');
  try {
    if (kind === 'float64[]' || kind === 'float32[]' || kind === 'int32[]' || kind === 'uint8[]') { return conv(v, kind.slice(0, -2)); }
    if (kind === 'matrix') { return conv(py.toPy({ data: v.data, shape: Array.from(v.shape) }, { depth: 1 }), 'matrix'); }
    return v;
  } finally { conv.destroy(); }
}

/** @private one value out of the wasm heap (a copy), in the declared shape */
function fromPython(p, kind, transfer) {
  const conv = py.globals.get('_drishti_out');
  let o = null;
  try {
    o = conv(p, kind);
    if (kind === 'matrix') {
      const data = fromPython(o.get('data'), 'float64[]', transfer), shape = o.get('shape').toJs();
      return { data, shape };
    }
    if (o && typeof o === 'object' && typeof o.getBuffer === 'function') {
      const b = o.getBuffer();
      try { const copy = b.data.slice(); transfer.push(copy.buffer); return copy; } finally { b.release(); }
    }
    return o && typeof o === 'object' && typeof o.toJs === 'function' ? o.toJs({ dict_converter: Object.fromEntries }) : o;
  } finally {
    conv.destroy();
    if (o && typeof o === 'object' && typeof o.destroy === 'function') { o.destroy(); }
  }
}

async function call(id, name, args) {
  const f = table[name];
  if (!f) { throw new Error('no Python function ' + name + ' in the host table'); }
  checkValue(args, f.in, 'the arguments of ' + name);
  const fn = await fnOf(name);
  post({ id, started: true });           // prepared: the page's limit for the call starts now
  const t0 = performance.now();
  const kw = {}, made = [];
  for (const k of Object.keys(f.in || {})) {
    const v = toPython(args[k], f.in[k]);
    kw[k] = v;
    if (v && typeof v === 'object' && typeof v.destroy === 'function') { made.push(v); }
  }
  let out = null;
  try {
    out = fn.callKwargs(kw);
    const transfer = [];
    let value;
    if (typeof f.out === 'string') { value = fromPython(out, f.out, transfer); } else {
      value = {};
      for (const k of Object.keys(f.out || {})) {
        let item;
        try { item = out.get(k); } catch (e) { throw new TypeError(name + ' returned no ' + k); }
        if (item === undefined) { throw new TypeError(name + ' returned no ' + k); }
        value[k] = fromPython(item, f.out[k], transfer);
        if (item && typeof item === 'object' && typeof item.destroy === 'function') { item.destroy(); }
      }
    }
    checkValue(value, f.out, 'the result of ' + name);
    post({ id, ok: true, value: freezeValue(value, false), ms: Math.round(performance.now() - t0) }, transfer);
  } finally {
    made.forEach((v) => v.destroy());
    if (out && typeof out === 'object' && typeof out.destroy === 'function') { out.destroy(); }
  }
}

self.onmessage = (e) => {
  const m = e.data;
  const id = m && typeof m === 'object' && Number.isInteger(m.id) ? m.id : 0;
  const keys = m && typeof m === 'object' ? Object.keys(m).sort() : [];
  if (keys.join(',') !== KEYS.join(',') || typeof m.name !== 'string') {
    post({ id, ok: false, error: { name: 'Error', message: 'refused: a message carries only {id, name, args}', pythonType: null, line: null, detail: null } });
    return;
  }
  if (fatal) { post({ id, ok: false, error: fatal }); return; }   // nothing runs on a broken interpreter
  let job;
  if (m.name === 'drishti.init') {
    if (booting) { job = booting; } else {
      const a = m.args || {};
      table = {};
      (Array.isArray(a.functions) ? a.functions : []).forEach((f) => { table[f.name] = f; });
      booting = job = boot(a.runtime, id);
    }
    job = job.then(() => post({ id, ok: true, value: { runtime: py.version }, ms: 0 }));
  } else {
    job = (booting || Promise.reject(new Error('the worker was not started'))).then(() => call(id, m.name, m.args || {}));
  }
  job.catch((err) => {
    const error = failure(err, table && table[m.name] ? (table[m.name].file || table[m.name].url) : null);
    if (error.fatal) { fatal = error; }
    post({ id, ok: false, error });
  });
};
