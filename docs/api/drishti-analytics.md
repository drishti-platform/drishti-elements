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

# drishti-analytics

Analytics in the browser (preview, off as shipped): page-held tables in the data worker, one JSON plan run by the first-party WebAssembly kernel, answers as Arrow streams, and a grid's and a chart's source over them

Bundle `elements/drishti-analytics/drishti_analytics.js`, global `Drishti.elements.analytics`, declarations `elements/drishti-analytics/drishti-analytics.d.ts`; layer 3, stability [preview](../POLICY.md#stability-tiers), since 5.1.0, bundle 45,621 bytes. All libraries and what a page pays for each are in [LIBRARIES.md](../LIBRARIES.md).

| | |
|---|---|
| Requires | [`drishti-kernel`](drishti-kernel.md), [`drishti-values`](drishti-values.md), [`drishti-data-core`](drishti-data-core.md) |

## drishti_analytics-plan.js

### class `AnalyticsError`

A refusal of drishti-analytics: `code` (AN-4xx, AN-5xx) and words.

#### `new AnalyticsError(code, message, detail)`

| Parameter | Type | Meaning |
|---|---|---|
| `code` | `string` |  |
| `message` | `string` | words first; the code is for a log |
| `[detail]` | `string` | the kernel's own words, after ours |

### `refuse(code, message, detail)`

Throws a refusal.

| Parameter | Type | Meaning |
|---|---|---|
| `code` | `string` |  |
| `message` | `string` |  |
| `[detail]` | `string` |  |

Returns `never`.

### `PLAN_VERSION`

The plan version this library runs.

### `FILTER_OPS`

The leaf comparisons of a filter.

### `AGGREGATE_OPS`

The aggregates.

### `MATRIX_OPS`

The aggregates over a matrix column.

### `WINDOW_OPS`

The window operations.

### `QUANTILE_RULES`

The nine quantile rules (Hyndman and Fan), as the server names them.

### `PLAN_CAPS`

The fixed caps of a plan.

### `checkPlan(plan)`

Checks a plan's shape and gives it back with its defaults filled in and its output form named (`form`: rows, groups, scalars or pivot). Pure: the page and the worker run it alike. Refuses the whole plan (AnalyticsError) at the first fault.

| Parameter | Type | Meaning |
|---|---|---|
| `plan` | `Object` |  |

Returns `Object`: the checked plan (a new object; the one given is not changed).

### `canonicalPlan(x)`

The canonical text of a plan (keys sorted at every level): what the answer's `plan` digest is taken over.

| Parameter | Type | Meaning |
|---|---|---|
| `x` | `*` |  |

Returns `string`.

### `PLAN_SCHEMA`

The plan's JSON Schema (draft 2020-12): the generated docs print it; checkPlan is the one checker that runs.

## drishti_analytics-runner.js

### `ANALYTICS_WORKER`

The analytics worker's file, relative to the static root.

### `PLAN_TIMEOUT_MS`

The default time limit of a plan, in ms.

### `workerError(e)`

An error from the worker (`&lt;words&gt; [AN-xxx]`) as an AnalyticsError.

| Parameter | Type | Meaning |
|---|---|---|
| `e` | `*` |  |

Returns `Error`.

### class `AnalyticsRunner`

Tables and plans in the analytics worker.

#### `new AnalyticsRunner(o)`

| Parameter | Type | Meaning |
|---|---|---|
| `[o]` | `{enabled: boolean, workerUrl: string, Worker: function, Arrow: Object, caps: {rows: number, mb: number, pageMb: number}, timeoutMs: number}` | enabled: the page turns the preview on (default false: state `off`); workerUrl: the worker's address (default the static one); Worker: a constructor (a test's); Arrow: Arrow JS for reading answers (default the vendored one); caps: the host's caps within the library's ceilings; timeoutMs: a plan's time limit |

#### `AnalyticsRunner.table(input)`

A page-held table, from Arrow IPC bytes or typed arrays; both are transferred (the page cannot use them after).

| Parameter | Type | Meaning |
|---|---|---|
| `input` | `{arrow: ArrayBuffer, columns: Object&lt;string, *&gt;, name: string, load: function(): ({arrow: ArrayBuffer}\|{columns: Object})}` | arrow or columns (see tableFromColumns for the column forms); name: for the ledger; load: gives the rows again after a worker restart |

Returns `Promise&lt;{id: string, name: string, rows: number, origin: string, preview: boolean, bytes: number, columns: Array&lt;{name: string, kind: string}&gt;}&gt;`.

#### `AnalyticsRunner.query(t, plan, o)`

Runs a plan over a table: the answer as a ColumnTable with its metadata (frozen). Refused in words (AnalyticsError with its code).

| Parameter | Type | Meaning |
|---|---|---|
| `t` | `{id: string}\|string` | the table (what table() gave, or its id) |
| `plan` | `Object` | the plan (version 1) |
| `[o]` | `{signal: AbortSignal, timeoutMs: number}` |  |

Returns `Promise&lt;{table: Object, meta: Object}&gt;`.

#### `AnalyticsRunner.restart()`

Ends the worker and starts it again: every table is gone (one made with load comes back on its next use).

Returns `void`.

#### `AnalyticsRunner.drop(t)`

Drops a table (its instance and memory go with it).

| Parameter | Type | Meaning |
|---|---|---|
| `t` | `{id: string}\|string` |  |

Returns `Promise&lt;void&gt;`.

#### `AnalyticsRunner.stats()`

The tables and the ledger as the worker holds them.

Returns `Promise&lt;{tables: Object[], bytes: number}&gt;`.

#### `AnalyticsRunner.dispose()`

Ends the worker; the runner is off after.

Returns `void`.

## drishti_analytics-source.js

### `planFilter(col, f)`

One column's grid filter as a plan filter (AN-422 for a kind with no plan form).

| Parameter | Type | Meaning |
|---|---|---|
| `col` | `string` |  |
| `f` | `Object` | the grid's filter of the column (drishti-values ColumnFilter) |

Returns `Object`.

### `planOf(req, t)`

A grid's request as a plan over a table (exported for the tests and for a host that shows the plan).

| Parameter | Type | Meaning |
|---|---|---|
| `req` | `Object` | a RowRequest |
| `t` | `{columns: Array&lt;{name: string, kind: string}&gt;}` | the table (what AnalyticsRunner.table gave) |

Returns `{plan: Object, grouped: ?string}`: grouped: the column of the group level asked, or null for leaf rows.

### `analyticsSource(an, table, o)`

A grid's data source over a page-held table in the analytics worker.

| Parameter | Type | Meaning |
|---|---|---|
| `an` | `import('./drishti_analytics-runner.js').AnalyticsRunner` |  |
| `table` | `{id: string, origin: string, columns: Array&lt;{name: string, kind: string}&gt;}` | what an.table gave |
| `[o]` | `{plans: function(Object, Object): void}` | plans: called with each plan and its answer's metadata (a host's log) |

Returns `{getRows: function(Object): Promise&lt;{rows: Object[], rowCount: number}&gt;, capabilities: Object}`: a DataSource of drishti-data-core.

### `chartFeed(an, table, plan, chart, o)`

Feeds a chart from a plan: its answer as the chart's {columns, values} data. Runs now, again on update(), and stops on stop() or when the chart's element has left the page.

| Parameter | Type | Meaning |
|---|---|---|
| `an` | `import('./drishti_analytics-runner.js').AnalyticsRunner` |  |
| `table` | `{id: string}` |  |
| `plan` | `Object` |  |
| `chart` | `{spec: Object, setSpec: function(Object): void, el: Element}` | a drishti-chart (or anything with spec and setSpec) |
| `[o]` | `{onError: function(Error): void}` |  |

Returns `{update: function(Object=, Object=): Promise&lt;void&gt;, stop: function(): void, ready: Promise&lt;void&gt;}`.

## drishti_analytics-pivot.js

### `analyticsPivot(an, table)`

The grid's `serverPivot` over a page-held table in the analytics worker: `(request) =&gt; Promise&lt;answer&gt;`, the answer in the pivot's own shape (computedBy 'browser', every figure a preview). A grid pivots its rows with it when its rows are server-side (rowModel 'server' over analyticsSource) or its clientAggregation is off.

| Parameter | Type | Meaning |
|---|---|---|
| `an` | `{query: function(Object, Object): Promise&lt;Object&gt;}` | an AnalyticsRunner |
| `table` | `{id: string, origin: string}` | a page-held table |

Returns `function({view: Object}, AbortSignal=): Promise&lt;Object&gt;`.

## drishti_analytics-kernel.js

### `KERNEL_FILE`

The kernel file, relative to the analytics worker file.

### `KERNEL_SHA256`

The SHA-256 of the vendored kernel file (equal to kernel/drishti_kernel.wasm.sha256 and drishti_kernel.md: a guard test holds the three equal).

### `KERNEL_ABI`

The ABI this library speaks.

### `EXPECTED`

The functions this library calls, with the file's argument and answer names (drishti_kernel.abi.json; a Node test holds them equal). A file that lacks one is refused in words when a plan needs it (AN-422).

### `sha256Hex(bytes)`

The SHA-256 of bytes, in hex (the platform's digest: a worker's and Node's crypto.subtle).

| Parameter | Type | Meaning |
|---|---|---|
| `bytes` | `ArrayBuffer\|Uint8Array` |  |

Returns `Promise&lt;string&gt;`.

### `compileKernel(bytes, expect)`

Compiles the kernel file once: its digest must equal `expect`, it must import nothing and carry one `drishti.abi` section of ABI 1.

| Parameter | Type | Meaning |
|---|---|---|
| `bytes` | `ArrayBuffer\|Uint8Array` |  |
| `[expect]` | `string` | the SHA-256 it must have (default KERNEL_SHA256) |

Returns `Promise&lt;{module: Object, abi: Object, sha256: string}&gt;`.

### class `Block`

A resident block of an instance's memory.

#### `new Block(ptr, bytes, length, code, width)`

| Parameter | Type | Meaning |
|---|---|---|
| `ptr` | `number` |  |
| `bytes` | `number` |  |
| `length` | `number` | elements (rows of a matrix) |
| `code` | `number` | the ABI item type |
| `[width]` | `number` | a matrix's width |

### class `Kernel`

One instance of the kernel file: the home of one table's columns.

#### `Kernel.create(file)`

A fresh instance of a compiled file.

| Parameter | Type | Meaning |
|---|---|---|
| `file` | `{module: Object, abi: Object, sha256: string}` | what compileKernel gave |

Returns `Promise&lt;Kernel&gt;`.

#### `new Kernel(instance, file)`

| Parameter | Type | Meaning |
|---|---|---|
| `instance` | `Object` | a WebAssembly.Instance of the kernel file |
| `file` | `{abi: Object, sha256: string}` |  |

#### `Kernel.has(name)`

Whether the file exports a function.

| Parameter | Type | Meaning |
|---|---|---|
| `name` | `string` |  |

Returns `boolean`.

#### `Kernel.put(arr, code, width)`

Copies a typed array into a block that stays until freed.

| Parameter | Type | Meaning |
|---|---|---|
| `arr` | `ArrayLike&lt;number&gt;` | a typed array (Float64Array, BigInt64Array, Int32Array, Uint32Array or Uint8Array) |
| `[code]` | `number` | the ABI type (default from the array's kind) |
| `[width]` | `number` | a matrix's width (its length is then rows) |

Returns `Block`.

#### `Kernel.free(b)`

Frees a block.

| Parameter | Type | Meaning |
|---|---|---|
| `b` | `?Block` |  |

Returns `void`.

#### `Kernel.read(b)`

A copy of a block's elements (out of the memory, which cannot be transferred).

| Parameter | Type | Meaning |
|---|---|---|
| `b` | `Block` |  |

Returns `ArrayLike&lt;number&gt;`: a typed array of the block's kind.

#### `Kernel.readRange(b, start, count)`

A copy of part of a block (rows start to start + count; a matrix by whole rows).

| Parameter | Type | Meaning |
|---|---|---|
| `b` | `Block` |  |
| `start` | `number` |  |
| `count` | `number` |  |

Returns `ArrayLike&lt;number&gt;`: a typed array of the block's kind.

#### `Kernel.call(name, args)`

Calls a function of the file by name with arguments by name. An array argument is a typed array (copied in for the call), a Block (resident, by address) or {values, validity} (validity: an Arrow-layout bitmap, as a Uint8Array or a Block; values: a typed array or a Block); a matrix argument is {values, rows, width} or a Block made with a width. The answer is an object of the function's out names: arrays copied out, numbers, integers (BigInt) and booleans as they are. Refused in words: no such function (AN-422), a missing argument (AN-422), the kernel's refusal (status 4: AN-422 with its words), memory (status 2: AN-413), a malformed answer (AN-500: the caller drops the instance).

| Parameter | Type | Meaning |
|---|---|---|
| `name` | `string` |  |
| `args` | `Object&lt;string, *&gt;` |  |

Returns `Object&lt;string, *&gt;`.

## drishti_analytics-table.js

### `MAX_WORDS`

The most distinct words a text column holds as a dictionary.

### `TABLE_CAPS`

The library's default caps of a page-held table, and their ceilings (FD-2b section 8).

### `capsOf(caps)`

The caps in force: the host's within the ceilings.

| Parameter | Type | Meaning |
|---|---|---|
| `[caps]` | `{rows: number, mb: number, pageMb: number}` |  |

Returns `{rows: number, mb: number, pageMb: number, resultMb: number}`.

### `kindOfArrow(A, type)`

The kind of an Arrow field's type.

| Parameter | Type | Meaning |
|---|---|---|
| `A` | `Object` | Arrow JS |
| `type` | `Object` |  |

Returns `string`: f64, i64, text, bool, matrix or passive.

### `tableFromArrow(K, A, buffer, caps)`

Builds a table in a kernel instance from Arrow IPC bytes. Caps are checked before any copy (rows and bytes are known from the stream).

| Parameter | Type | Meaning |
|---|---|---|
| `K` | `import('./drishti_analytics-kernel.js').Kernel` |  |
| `A` | `Object` | Arrow JS |
| `buffer` | `ArrayBuffer` | the IPC stream (or file) |
| `caps` | `{rows: number, mb: number}` |  |

Returns `{rows: number, names: string[], cols: Map&lt;string, Object&gt;, preview: boolean, meta: Object}`.

### `tableFromColumns(K, columns, caps)`

Builds a table in a kernel instance from columns the page handed over: a Float64Array (or any typed array of numbers: float64 in the kernel), a BigInt64Array (i64), an array of words with nulls (text), an array of booleans with nulls (bool), or {matrix: Float64Array, width} (a row-major matrix).

| Parameter | Type | Meaning |
|---|---|---|
| `K` | `import('./drishti_analytics-kernel.js').Kernel` |  |
| `columns` | `Object&lt;string, *&gt;` |  |
| `caps` | `{rows: number, mb: number}` |  |

Returns `{rows: number, names: string[], cols: Map&lt;string, Object&gt;, preview: boolean, meta: Object}`.

### `tableJsBytes(t)`

The bytes a table holds outside the kernel's memory (dictionaries, passive columns).

| Parameter | Type | Meaning |
|---|---|---|
| `t` | `{cols: Map&lt;string, Object&gt;}` |  |

Returns `number`.

### `tableKernelBytes(t)`

The bytes of a table's columns inside the kernel's memory.

| Parameter | Type | Meaning |
|---|---|---|
| `t` | `{cols: Map&lt;string, Object&gt;}` |  |

Returns `number`.

## drishti_analytics-exec.js

### `SCRATCH`

The bytes per row each step may need while it runs (the scratch bound the executor checks before a plan runs; a test measures it).

### `scratchBytes(t, p)`

The most scratch memory a plan may take on a table: checked before it runs (AN-413 when it would not fit).

| Parameter | Type | Meaning |
|---|---|---|
| `t` | `{rows: number}` |  |
| `p` | `Object` | a checked plan |

Returns `number`: bytes.

### `execute(t, p, K)`

Runs a checked plan over a table. The answer is the columns of the result (arrays, words and codes) for the Arrow writer, with its form, its row count, `total` (rows before the limit) and `preview` (tail, component tail and what-ifs, and every answer of a preview table).

| Parameter | Type | Meaning |
|---|---|---|
| `t` | `{rows: number, names: string[], cols: Map&lt;string, Object&gt;, preview: boolean, cache: Object}` |  |
| `p` | `Object` | a plan checked by checkPlan |
| `K` | `import('./drishti_analytics-kernel.js').Kernel` | the table's instance |

Returns `{form: string, columns: Object[], rows: number, total: number, preview: boolean, pivotColumns: ?string[], collation: ?string}`.

## drishti_analytics-result.js

### `BATCH_ROWS`

Rows of one record batch.

### `writeAnswer(A, answer, meta)`

Writes an answer as an Arrow IPC stream.

| Parameter | Type | Meaning |
|---|---|---|
| `A` | `Object` | Arrow JS |
| `answer` | `{columns: Object[], rows: number}` | the executor's answer |
| `meta` | `Object` | the `drishti.answer` metadata |

Returns `ArrayBuffer`: the stream's bytes (transferable).

## drishti_analytics-ops.js

### `MESSAGE_FIELDS`

The operations a message may name, each with the fields it may carry (the data worker's six, then the kernel operations).

### `checkMessage(m)`

The analytics worker's message guard: null when a message may be handled, else the reason in words.

| Parameter | Type | Meaning |
|---|---|---|
| `m` | `*` |  |

Returns `?string`.

### `putTable(store, m)`

Makes a page-held table (the work of an.put).

| Parameter | Type | Meaning |
|---|---|---|
| `store` | `Object` | the worker's one TableStore (drishti-data-core) |
| `m` | `Object` | {key, name, bytes \| columns, caps} |

Returns `Promise&lt;Object&gt;`: the table's description.

### `queryTable(store, m)`

Runs a plan over a kernel table (the work of an.query): the answer's Arrow bytes and metadata.

| Parameter | Type | Meaning |
|---|---|---|
| `store` | `Object` |  |
| `m` | `{key: string, plan: Object}` |  |

Returns `Promise&lt;{bytes: ArrayBuffer, meta: Object}&gt;`.

### `stats(store)`

The tables, the ledger and the kernel (the work of an.stats).

| Parameter | Type | Meaning |
|---|---|---|
| `store` | `Object` |  |

Returns `Object`.

### `registerAnalyticsOps()`

Adds the kernel operations to the data worker (the analytics worker file calls it once; nothing is registered by importing this module).

Returns `void`.
