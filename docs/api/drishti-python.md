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

# drishti-python

Python in the browser, as a preview: a runner that calls host-declared, reviewed Python functions (NumPy, SciPy) by name in a Pyodide worker, with typed arrays in and out, one call at a time, timeouts and cancellation that end the worker, and every answer marked as a preview

Bundle `elements/drishti-python/drishti_python.js`, global `Drishti.elements.python`, declarations `elements/drishti-python/drishti-python.d.ts`; layer 1, stability [preview](../POLICY.md#stability-tiers), since 2027.1.0, bundle 20,876 bytes. All libraries and what a page pays for each are in [LIBRARIES.md](../LIBRARIES.md).

| | |
|---|---|
| Requires | [`drishti-kernel`](drishti-kernel.md) |
| Provides | `python.runner`: `page` |

## drishti_python-runner.js

### `PYTHON_WORKER`

The worker's file, relative to the static root.

### `PYTHON_STATES`

The runner's states.

### class `PythonRunner`

Runs declared Python functions in a worker.

#### `new PythonRunner(o)`

| Parameter | Type | Meaning |
|---|---|---|
| `o` | `{runtimeBase: string, functions: (Array<Object>\|Object), workerUrl?: string, idleMs?: number, maxBytes?: number, startMs?: number, Worker?: function}` | runtimeBase, functions and workerUrl are host-set (the runtime's address, e.g. /pyodide/314.0.7/; the table; the worker's address, default the static one); idleMs: end the worker after this long without a call (default 300000); maxBytes: the most an argument set or a result may carry (default 32 MiB); startMs: the start-up limit (default 60000); Worker: the class to start (tests) |

#### `static PythonRunner.shared(o)`

The page's one runner (the kernel registry keeps it): the first call makes it with these options, later calls answer the same one.

| Parameter | Type | Meaning |
|---|---|---|
| `o` | `Object` | as the constructor's |

Returns `PythonRunner`.

#### `PythonRunner.on(type, fn)`

Listens to 'state' ({state, why}) or 'progress' ({text}).

| Parameter | Type | Meaning |
|---|---|---|
| `type` | `string` |  |
| `fn` | `function(Object): void` |  |

Returns `function(): void`: stops listening.

#### `PythonRunner.names()`

The functions the host declared, by name.

Returns `string[]`.

#### `PythonRunner.warm(o)`

Starts the runtime before the first call (optional).

| Parameter | Type | Meaning |
|---|---|---|
| `[o]` | `{signal?: AbortSignal}` |  |

Returns `Promise<void>`: rejects with a PythonError (code 'unavailable' or 'cancelled').

#### `PythonRunner.call(name, args, o)`

Calls a declared function, e.g. call('risk.var_preview', {pnl: Float64Array, level: 0.99}). The arguments are checked against the declaration on the page; typed arrays are copied, or moved with transfer: true (do not use them after). Resolves with a frozen {value, preview: true, ms, runtime}; rejects with a PythonError whose code says why (python, shape, too-big, timeout, cancelled, unavailable, run-again).

| Parameter | Type | Meaning |
|---|---|---|
| `name` | `string` |  |
| `args` | `Object` |  |
| `[o]` | `{signal?: AbortSignal, timeoutMs?: number, transfer?: boolean}` | timeoutMs: at most the declaration's |

Returns `Promise<{value: *, preview: boolean, ms: number, runtime: string}>`.

#### `PythonRunner.dispose()`

Ends the worker for good; every waiting call rejects (code 'cancelled').

Returns `void`.

## drishti_python-shapes.js

### `PYTHON_KINDS`

The kinds a declaration may name.

### `PYTHON_PACKAGES`

The packages a function may name (the runtime profile `maths`).

### class `PythonError`

A Python function raised, or the runner refused a call: the Python type and line when there is one; the traceback only in `detail`.

#### `new PythonError(message, o)`

| Parameter | Type | Meaning |
|---|---|---|
| `message` | `string` |  |
| `[o]` | `{pythonType?: ?string, line?: ?number, detail?: ?string, code?: string}` | code: 'cancelled', 'timeout', 'unavailable', 'shape', 'too-big', 'run-again', 'python' |

### `functionTable(functions)`

The host-set function table, checked and frozen: {name: {name, url, sha256, packages, in, out, timeoutMs, mirrors, file, function}}. An entry the table refuses throws a TypeError naming it (a host's mistake, never a person's).

| Parameter | Type | Meaning |
|---|---|---|
| `functions` | `(Array<Object>\|Object<string,Object>)` | a list of entries, or an object of them by name |

Returns `Object<string,Object>`.

### `isKind(v, kind)`

Whether a value is of a kind (the kinds above).

| Parameter | Type | Meaning |
|---|---|---|
| `v` | `*` |  |
| `kind` | `string` |  |

Returns `boolean`.

### `checkValue(value, spec, what)`

Checks a value against a declaration (a kind, or a flat object of kinds: every declared key present, no other key); throws a PythonError (code 'shape') saying what differs.

| Parameter | Type | Meaning |
|---|---|---|
| `value` | `*` |  |
| `spec` | `(string\|Object<string,string>)` |  |
| `what` | `string` | for the message ("the arguments of risk.var_preview") |

Returns `void`.

### `byteSize(v)`

The bytes a value carries (typed arrays and strings; a number counts 8).

| Parameter | Type | Meaning |
|---|---|---|
| `v` | `*` |  |

Returns `number`.

## drishti_python-element.js

### `RUNNER_ELEMENT`

The element's tag name.

### `RUNNER_TEXT`

The element's words in English: the keys of the page's word table (tx). Their Hindi comes with the element's wiring into the library.

### `defineRunnerElement(registry, win)`

Defines &lt;drishti-python-runner&gt; in a registry (once; a host calls it).

| Parameter | Type | Meaning |
|---|---|---|
| `[registry]` | `CustomElementRegistry` | default: the window's |
| `[win]` | `Window` | the window whose HTMLElement the element extends |

Returns `boolean`: whether it was defined now.
