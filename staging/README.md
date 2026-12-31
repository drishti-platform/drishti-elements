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

# Staging: code waiting for its registration

Files here are finished Elements code that is not yet part of a library: the S16 registration moves each folder's files into the library
of the same name under `elements/` (the imports `../../../elements/<lib>/` become `../../<lib>/`), adds the exports, the css entry, the
tag and the generated pages. Nothing in `elements/` imports from here, so the libraries, their bundles and their generated documents
are unchanged until then.

| Folder | What | Contract |
|---|---|---|
| `drishti-inputs-more/` | Elements 5.3 `<drishti-progress>` (`Progress`), `<drishti-notice-list>` (`NoticeList`), their model `drishti_runs-model.js` and style sheet | [drishti-progress](../docs/element-contracts/drishti-progress.md), [drishti-notice-list](../docs/element-contracts/drishti-notice-list.md) |
| `drishti-inputs-more/` | Elements 5.3 upload file list (`UploadList`, over `FileDrop`), its model and style sheet | [drishti-upload-list](../docs/element-contracts/drishti-upload-list.md) |
| `drishti-inputs-more/` | Elements 5.3 job run card (`JobCard`, over `Progress`), bulk bar (`BulkBar`), its model and style sheet | [drishti-job](../docs/element-contracts/drishti-job.md), [drishti-bulk-bar](../docs/element-contracts/drishti-bulk-bar.md) |
| `drishti-inputs-forms/` | Elements 5.3 rows editor (`Rows`, over `Form`) and its model | [drishti-rows](../docs/element-contracts/drishti-rows.md) |
| `drishti-views-drag/` | Elements 5.3 drag layer (`DragLayer`), its model, its binding to a painted view (`viewDrag`) and style sheet: the views family's lazy part `drag` | [drishti-drag-layer](../docs/element-contracts/drishti-drag-layer.md) |

Tests: `node --test tests/elements/progress-notices.test.mjs tests/elements/upload-rows.test.mjs tests/elements/job-bulk.test.mjs tests/elements/drag-layer.test.mjs`.

The painter's side of the drag part, made with the registration: `drishti-views-core` adds `move`, `reorder`, `drop` and `move-to` to the
view's events, loads the part (`views.part/drag`) only when a panel of the ViewModel offers a drag (`dragPanels`), calls `update(vm)` after
a repaint and `destroy()` on dispose, and answers `handle.answerMove(panel, key, result)`; the table, grid, ladder, tree and live kinds
write `data-dv-key` on each row from the row key.
