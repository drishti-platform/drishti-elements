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
<!-- Hand-written element contract (Elements 5.3). Read with staging/drishti-inputs-more/src/drishti_progress.js and drishti_runs-model.js (they move to elements/drishti-inputs-more/ with the registration). -->

# Element contract: `<drishti-progress>`

The runs of one long job: the newest run as a bar or as steps, earlier runs as a short list. It draws what the host gives it and
nothing else; it starts no job, cancels no run and calls no contract or address. Source of the shape: Rachana level 1.13, 2.21.2
(the panel kind `progress` over a `job:` entry). Library: `drishti-inputs-more` (class `Progress`). Registration of the tag, the
bundle export and the painter's use of it come with the registration; until then the class is used directly.

## Data: a run row

`{id, state, step, of, percent, words, started, ended, by, result}`, newest first, as the `job:` entry gives them.

| Field | Drawn as |
|---|---|
| `id` | never drawn; the run's identity for the once-per-run rule and the `cancel` event |
| `state` | an open set: `queued`, `running`, `done`, `failed`, `cancelled` in the host's words (option `states`); any other word drawn as its text |
| `step`, `of` | "Step 2 of 5" (bar), or the current step (steps) |
| `percent` | the bar's fill and `aria-valuenow`, kept to 0..100; absent: an indeterminate bar (no `aria-valuenow`) |
| `words` | the server's words about the run, as text; also the step words when `steps` is not given |
| `started`, `ended` | `<time datetime>` with the local date and time |
| `by` | "by <name>" in the earlier list |
| `result` | never drawn; carried in the `done` event |

## Attributes and properties

| Name | Kind | Type | Default | Meaning |
|---|---|---|---|---|
| `label` | attribute (read on connect) and option | text | "Progress" | names the group (`aria-label`) |
| `options-json` | attribute (read on connect) | JSON | | every option below, as data |
| `options` | property (read and write) | object | | setting it draws again (the once-per-run memory starts again: a run already ended is not announced) |
| `value` | property (read and write) | run rows | `[]` | the rows; setting them is the live path (`setRows`) |
| `component` | property (read) | `Progress` | | the plain API |

Options: `rows` (run rows), `steps` (list of 1..12 texts: the words for steps 1..n; more are cut at 12), `states` (`{word: text}`, the
host's words per state, over the defaults), `cancel` (boolean, default `false`: set it only when the reader may cancel), `last`
(1..50, default 50: the runs drawn, the newest included), `empty` (text when there is no run), `every` (whole milliseconds, the least
time between paints; absent or 0: one animation frame). Every option is text, a number, a boolean or a list or map of text. There is
**no address option and no function option**; an unknown key is ignored.

## Element events

`drishti:<name>`, bubbling and composed, data in `detail`; also on the component's bus (`component.on(name, fn)`).

| Event | Detail | When |
|---|---|---|
| `drishti:done` | `{run}` | a run first seen not ended is now `done`: once per run per element |
| `drishti:failed` | `{run}` | the same for `failed` |
| `drishti:cancelled` | `{run}` | the same for `cancelled` (as the server says it, never on the press of Cancel) |
| `drishti:cancel` | `{id}` | the reader asked to cancel the newest running run; the host confirms and runs the contract's cancel |

A run already ended when the element first sees it raises nothing, ever. The three end events are decided when the rows arrive, not
when they are painted, so a capped paint never loses one. `run` is a copy of the row.

## Cancel

Offered (a `drishti-inputs-core` Button, "Cancel") only when `cancel` is true and the newest run is `running`. Pressing it raises `cancel` and
turns the button off with the words "Cancel asked"; the run keeps its state and its look until a row from the server says otherwise.

## Accessibility (ARIA roles)

- The element: `role="group"` with `aria-label`.
- Bar: `role="progressbar"`, `aria-valuemin="0"`, `aria-valuemax="100"`, `aria-valuenow` (only with a `percent`), `aria-valuetext`
  (the state words and the step words), `aria-label`.
- Steps: an `<ol>` with `aria-label="Steps"`; each step an `<li>`, the current one `aria-current="step"`, done ones marked by a
  visually hidden "done".
- Earlier runs: a `<ul>` with `aria-label="Earlier runs"`.
- A run's end is announced once, politely, through the kernel's `announce` (the state words and the run's words).
- Every text goes in through `textContent`: no markup sink. State is drawn in words, never by colour alone.

## Keyboard

The only gesture is Cancel: a native button, reached by Tab and pressed by Enter or Space. Nothing else takes the focus.

## Redraw cap (level 1.5)

Rows may arrive at any rate. The element paints at most once per animation frame, or once per `every` milliseconds when given, and
each paint draws the newest rows it holds (never an older answer after a newer one). A hidden page paints when it is shown again.

## Tokens and classes

Classes `di-runs-*` (the element itself `di-runs`) in `staging/drishti-inputs-more/drishti_progress-notices.css` (joined to the library at the registration). Tokens: `--d-accent` (fill), `--d-border`
(track), `--d-ok`, `--d-bad`, `--d-warn` (the edge of done, failed, cancelled), `--d-muted`, `--d-ink`, `--d-sp-4`, `--d-sp-6`,
`--d-sp-8`, `--d-radius-pill`, `--d-fs-12`, `--d-dur-base`. Logical sides only (right-to-left mirrors); `prefers-reduced-motion`
stops the indeterminate movement.
