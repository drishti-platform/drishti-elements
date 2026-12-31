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

# Element contract: the job's run card

One job's newest run as a titled card: state, progress and Cancel. It is `drishti-progress` with a title and the host's cancel hook, so
the run row, the states, the bar and steps, the once-per-run events, the redraw cap and the accessibility are those of
[drishti-progress](drishti-progress.md) and are not repeated here. Source of the shape: Rachana level 1.13, 2.21.2. Library:
`drishti-inputs-more` (class `JobCard`). The tag, the export and the painter use come with the registration. It starts no job.

## Options

`rows`, `steps`, `states`, `cancel` (boolean, default `false`) and `every` as for progress, and:

| Name | Type | Default | Meaning |
|---|---|---|---|
| `title` | text | "Job" | the card's heading and the group's name; also the bar's name |
| `hooks.cancel` | function `(id)` | none | the host's cancel: it confirms with the server's words and runs the contract's cancel |

## The cancel hook

| It answers | The card |
|---|---|
| nothing or `true`, or a promise of one | keeps "Cancel asked" until a row says the run stopped |
| `false` (the reader withdrew at the confirmation) | offers Cancel again |
| `{refused: words}`, a throw or a rejected promise | offers Cancel again and shows the words (`role="alert"`) |

Without a hook the card raises `drishti:cancel {id}`. Nothing is drawn as cancelled before a row says so.

## Events, methods, accessibility

`drishti:done`, `drishti:failed`, `drishti:cancelled` (`{run}`) bubble from the progress inside. `setRows(rows)` is the live path. The card
is a `role="group"` named by its `h3`. Cancel is a native button.

Classes `di-job-*` in `staging/drishti-inputs-more/drishti_job-bulk.css`.
