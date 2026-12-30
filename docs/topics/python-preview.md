<!--
  Drishti Elements

  Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>.
  All rights reserved.

  PROPRIETARY.

  This file is the proprietary property of Ashutosh Sinha.
  Copying, use, modification or distribution of this file, via any medium,
  is not permitted except with the express prior written permission of the
  copyright holder.

  See the LICENSE file in the root of this repository.
-->
# Python in the browser (Preview)

`drishti-python` calls a **reviewed Python function by name** in the browser: NumPy and SciPy in Pyodide (CPython compiled to WebAssembly),
in a worker, off the page's thread. It is for what JavaScript lacks (SciPy's optimisers and distribution fits, linear algebra at size); for
instant previews `drishti-math` stays the default ([Maths](maths-preview.md)). Like `drishti-math`, it is a **Preview** library and every
figure it gives is a preview: anything stored, exported, reported or used for a limit is computed by your server.

## Off unless the host turns it on

Two switches, both off as shipped: the host's setting (in Drishti, `elements.python.enabled`; off, the worker's address answers 404) and the
page asking for the library (`drishti-python` is in no default bundle and no kit). The host also serves the runtime and sets, for the page,
the runtime's address, the function table and the worker's address. A page or a Sutra cannot name a file.

## The runtime: installed by command, never committed

```sh
python3 tools/elements/python_runtime.py                       # profile maths (numpy, scipy), about 30 MB, into target/pyodide/314.0.7
python3 tools/elements/python_runtime.py --tarball FILE        # an already downloaded archive (offline machines; its SHA-256 is still checked)
python3 tools/elements/python_runtime.py --dest DIR --profile calc
```

The installer downloads the pinned Pyodide release once (or takes `--tarball`), checks its SHA-256, and unpacks only the core and the closure
of the profile's packages, with a lock file listing exactly those: the browser can install nothing (`micropip` is never unpacked) and asks
no other site. Every licence file of what it unpacks goes under `licenses/`. Drishti's Calc uses the same pin, cache and folder layout:
a console with Calc installed needs nothing more.

## The policy: the exception is on the worker, never on a page

Only the response that serves `elements/drishti-python/drishti_python-worker.js` may carry `'wasm-unsafe-eval'`:

```
default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src <host>/static/ <host>/pyodide/
```

Pages keep their strict policy and need only `worker-src 'self'`. A browser that applies the page's policy to the worker cannot start the
runtime: the runner says `unavailable` and the caller falls back. A sandboxed frame (an opaque origin) cannot start the worker at all.

## Calling a function

```js
await Drishti.elements.load('drishti-python');
const { PythonRunner } = Drishti.elements.python;
const py = PythonRunner.shared(host.python);          // {runtimeBase, functions, workerUrl}: set by the host
py.on('progress', (p) => status.textContent = p.text); // "Preparing Python…", "Loading scipy…"
try {
  const r = await py.call('risk.var_preview', { pnl: Float64Array.from(rows), level: 0.99 }, { timeoutMs: 2000 });
  cell.textContent = r.value.var.toFixed(0);           // r = {value, preview: true, ms, runtime}, frozen
} catch (e) {
  if (e.code === 'unavailable') { cell.textContent = Drishti.elements.math.quantile(rows, 0.01, 'R7').toFixed(0); }
  else { throw e; }                                      // a PythonError: e.pythonType, e.line; the traceback only in e.detail
}
Drishti.elements.math.markPreview(cell);
```

- **Values**: number, boolean, string, null; `Float64Array`, `Float32Array`, `Int32Array`, `Uint8Array`; a matrix as `{data, shape}`; a
  flat object of those. Arguments are checked against the declaration on the page; results in the worker. More than `maxBytes` (default
  32 MiB) is refused. `transfer: true` moves the typed arrays instead of copying them (do not use them after).
- **One call at a time.** A call's `timeoutMs` counts from the moment the worker has prepared the function (its file fetched and checked,
  its packages loaded: that part has the start-up limit, as SciPy alone is 14 MB). Cancelling (an `AbortSignal`) or timing out the running call **ends the worker** (Pyodide cannot be interrupted
  without cross-origin isolation); a cancelled queued call only leaves the queue; the other calls go to a fresh worker. Start-up has its own
  limit (60 s). The worker ends after `idleMs` without a call (default 5 minutes), so the tab gets its memory back.
- **States**: `off`, `loading`, `ready`, `busy`, `unavailable` (sticky: the caller chooses `drishti-math` or the server).

## Declaring a function

One plain `.py` file (at most 20 KB) with one public function of the declared name, and a declaration the host turns into the table:

```yaml
browser:
  python:
    - name: var_preview                  # called as "<module>.var_preview"
      file: browser/var_preview.py
      packages: [numpy]                  # scipy is loaded only when named
      in:  {pnl: float64[], level: number}
      out: {var: number, tail: float64[]}
      timeoutMs: 2000                    # a ceiling: a caller may ask for less
      mirrors: drishti-math:quantile     # optional: the function it previews
      vectors: browser/var_preview.vectors.json
```

The worker fetches the file from the host, checks its SHA-256 against the table, runs it once in its own namespace and then calls only the
declared function; no code travels in a message, and Python cannot reach the page (`js` and `pyodide_js` are unregistered from Pyodide and hidden). The same file runs
under the server's CPython, so it is tested there. A function with `mirrors` passes the same shared vector files as its `drishti-math`
twin (to their tolerance, today 1e-12 relative); one without a twin carries vectors the server's CPython wrote from the same file
(`tools/elements/python_vectors.py`), to at most 1e-9 relative with a stated reason.

## Start-up

HTTP cache only (no service worker): the runtime's address carries its version and a function's address its hash, both served as
immutable. The core (13.4 MB) loads at the first `warm` or `call`, NumPy (3 MB) and SciPy (14 MB) when a function names them. The measured
times are in [BENCHMARK.md](../BENCHMARK.md#python-in-the-browser-drishti-python).
