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

# drishti-grid-export

Export of a grid II: a workbook writer with several sheets, fills, fonts, borders, merged headings and a title row, frozen panes, formulas and totals, outline levels, list validation and deflate; CSV options (separator, quoting, line ending, decimal comma, no heading); a server export hook. A lazy part loaded by the first workbook export

Bundle `elements/drishti-grid-export/drishti_grid_export.js`, global `Drishti.elements.grid_export`, declarations `elements/drishti-grid-export/drishti-grid-export.d.ts`; layer 3, stability stable, since 4.0.0, bundle 21,154 bytes. All libraries and what a page pays for each are in [LIBRARIES.md](../LIBRARIES.md).

| | |
|---|---|
| Requires | [`drishti-kernel`](drishti-kernel.md), [`drishti-values`](drishti-values.md), [`drishti-grid-model`](drishti-grid-model.md) |
| Provides | `grid.export`: `workbook` |

## drishti_workbook.js

### `toWorkbook(sheets, o)`

The workbook as bytes, every part stored.

| Parameter | Type | Meaning |
|---|---|---|
| `sheets` | `Array&lt;Object&gt;` | see workbookParts |
| `[o]` | `Object` | see workbookParts |

Returns `Uint8Array`.

### `toWorkbookDeflated(sheets, o)`

The workbook as bytes, every part deflated (a context without CompressionStream stores).

| Parameter | Type | Meaning |
|---|---|---|
| `sheets` | `Array&lt;Object&gt;` | see workbookParts |
| `[o]` | `Object` | see workbookParts |

Returns `Promise&lt;Uint8Array&gt;`.

### `WORKBOOK_TYPE`

The media type of an .xlsx file.

## drishti_formats.js

### `toCsvWith`

The table as CSV text, with options: drishti-values' toCsv (separator, quote, eol, decimal, heading, bom, formatted). One writer.

### `serverExport(model, hook, o)`

The file made by the host's server: the hook gets what the grid shows (the state, the shown columns, the format) and answers with the file. Nothing is made in the page.

| Parameter | Type | Meaning |
|---|---|---|
| `model` | `Object` | a grid model |
| `hook` | `function(Object): (Promise&lt;(string\|Uint8Array\|Blob)&gt;\|string\|Uint8Array\|Blob)` |  |
| `[o]` | `{format: ('xlsx'\|'csv'), sheetName: string}` |  |

Returns `Promise&lt;(string\|Uint8Array\|Blob)&gt;`.

### `tableOf(model)`

The table to export from a grid model (shown columns and rows as shown).

| Parameter | Type | Meaning |
|---|---|---|
| `model` | `{toTable: function(): Object}` |  |

Returns `Object`.

## drishti_zip.js

### `deflateRaw(bytes)`

Raw deflate of bytes, or null where the platform has no CompressionStream.

| Parameter | Type | Meaning |
|---|---|---|
| `bytes` | `Uint8Array` |  |

Returns `Promise&lt;?Uint8Array&gt;`.

### `zipEntries(files, o)`

The zip of entries: drishti-grid-model's zipStore, each entry deflated first when it gets smaller.

| Parameter | Type | Meaning |
|---|---|---|
| `files` | `Array&lt;{name: string, data: (Uint8Array\|string)}&gt;` |  |
| `[o]` | `{deflate: boolean}` | deflate: compress each entry that gets smaller (default false) |

Returns `Promise&lt;Uint8Array&gt;`.
