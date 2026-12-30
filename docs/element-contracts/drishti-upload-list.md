# Element contract: the upload file list (`el.file-drop` with an upload contract)

Files on their way through an upload contract: the drop zone of `<drishti-file-drop>` and one line per file with its progress, the
server's check words and Remove. The element holds no address and sends no byte. Source of the shape: Rachana level 1.13, 2.21.4.
Library: `drishti-inputs-more` (class `UploadList`). The tag, the export and the offer as `el.file-drop` with an `upload` key come with
S16; until then the class is used directly.

## Options

| Name | Type | Default | Meaning |
|---|---|---|---|
| `accept` | list of text | any | name endings the zone takes (`.jsonl`); media types in the list are the server's to check |
| `multiple` | integer from 1 | `1` | the most files; with 1 a new file replaces the old |
| `label`, `hint` | text | "Files", the accepted endings | words of the zone and the group |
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
| `drishti:refused` | `{name, reason}` | a file was not taken (ending, or above `multiple`) |

The value (`getValue()`) is the accepted replies in the order of the files. A reply with a failed check or without a handle is refused and
is never a value. Only `handle`, `name`, `bytes`, `mediaType` and `checks` are kept from a reply. `busy` is true while a file goes up.

## Accessibility

The element is a `group` with a name; the zone is a button (Enter or Space chooses). Each bar is a `progressbar` named for its file. Each
Remove is a native button named "Remove <name>"; after it the focus moves to the next Remove, else to the zone. A finished or refused
file is announced politely; a file not taken is an `alert`. State is drawn in words; every text goes in through `textContent`.

## Tokens and classes

Classes `di-upload-*` in `staging/drishti-inputs-more/drishti_upload-list.css`. Tokens: `--d-accent`, `--d-border`, `--d-ok`, `--d-bad`,
`--d-muted`, `--d-ink`, `--d-sp-2`, `--d-sp-4`, `--d-sp-6`, `--d-sp-8`, `--d-radius-pill`, `--d-fs-12`.
