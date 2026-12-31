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
# Element contract: the upload file list (`el.file-drop` with an upload contract)

Files on their way through an upload contract, drawn as layout U1: a large drop area (the words "Drop files here", the look of a
"Choose files" button, then the accepted endings, the size ceiling and the most files in one line) and one card per file with its name,
size, state in words, its own progress, the server's check words and Cancel (while it goes up) or Remove. The element holds no address and sends no byte. Source of the shape: Rachana level 1.13, 2.21.4.
Library: `drishti-inputs-runs` (class `UploadList`, tag `<drishti-upload-list>`).

## Options

| Name | Type | Default | Meaning |
|---|---|---|---|
| `accept` | list of text | any | name endings the zone takes (`.jsonl`); media types in the list are the server's to check |
| `multiple` | integer from 1 | `1` | the most files; with 1 a new file replaces the old |
| `maxBytes` | integer above 0 | none | the size ceiling said in the zone's line ("up to 2 GB"); a larger file is a refused card, never sent (the server keeps its own ceiling) |
| `label` | text | "Files" | the group's name, shown above the zone |
| `hint` | text | the endings, the ceiling and the most files | the zone's line under its words |
| `disabled` | boolean | `false` | nothing can be chosen or removed |

No address option and no function option.

## The host's side

| Call | When |
|---|---|
| event `drishti:send {id, file}` | a file was chosen: send its bytes to the contract's door |
| `setProgress(id, loaded, total?)` | bytes sent |
| `setReply(id, reply)` | the server's reply `{handle, name, bytes, mediaType, checks: [{name, ok, words}]}` |
| `setRefused(id, words, checks?)` | the server or the host refused it |
| event `drishti:remove {id, handle}` | a line was removed; `handle` is empty while the file was still going up: stop the send |

## Events and value

| Event | Detail | When |
|---|---|---|
| `drishti:files` | `{files: [reply]}` | the accepted set changed |
| `drishti:refused` | `{name, reason}` | a file was not taken (ending, `maxBytes`, or above `multiple`): it is a refused card |
| `drishti:ready` | `{ready}` | whether there is a file and every card is Ready changed (a host keeps its Load off until it is true) |

The value (`getValue()`) is the accepted replies in the order of the files. A reply with a failed check or without a handle is refused and
is never a value. Only `handle`, `name`, `bytes`, `mediaType` and `checks` are kept from a reply. `busy` is true while a file goes up;
`ready` is true when there is a file and every card is Ready.

## States of a card

| State (`data-state`) | Words | Button | Below |
|---|---|---|---|
| `sending` | "Uploading 62 %" | Cancel | the progress bar |
| `done` | "Ready" | Remove | each check's words, marked Passed |
| `failed` | "Checks failed" | Remove | each check's words, marked Passed or Failed |
| `refused` | "Refused" | Remove | the words of the refusal (the server's, or "This file type is not accepted. Accepted: …") |

## Accessibility

The element is a `group` with a name; the zone is a button named "Choose files or drop them here" (Enter or Space chooses; the
"Choose files" inside it is its look, hidden from a screen reader, so no control is nested in another). Each card is a list item named
for its file; each bar is a `progressbar` named for its file. Cancel and Remove are native buttons named "Cancel the upload of <name>"
and "Remove <name>"; after one the focus moves to the next card's button, else to the zone. A ready, failed or refused file is announced
politely. State is drawn in words; every text goes in through `textContent`.

## Tokens and classes

Classes `di-upload-*` in `elements/drishti-inputs-runs/drishti_inputs-runs.css`. Tokens: `--d-accent`, `--d-accent-tint`, `--d-border`, `--d-ok`,
`--d-bad`, `--d-muted`, `--d-ink`, `--d-surface`, `--d-sp-2`, `--d-sp-4`, `--d-sp-6`, `--d-sp-8`, `--d-sp-16`, `--d-radius`, `--d-radius-pill`,
`--d-fs-12`, `--d-fs-14`.
