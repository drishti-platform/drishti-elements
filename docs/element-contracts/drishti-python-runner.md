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
<!-- Hand-written element contract. Read with elements/drishti-python-element/src/drishti_python-element.js and drishti-python's drishti_python-runner.js. -->

# Element contract: `<drishti-python-runner>`

One declared Python function, run in the browser as a preview. The element starts nothing by itself: it runs on `run()` or when the reader
presses its button. Library: `drishti-python-element` (preview), which requires `drishti-python` and defines the tag when it loads.

```js
await Drishti.elements.load('drishti-python-element');
```

## Attributes and properties

| Name | Kind | Type | Meaning |
|---|---|---|---|
| `function` | attribute (watched) | text | the name of a function in the host's table; it names no file and carries no code. Changing it cancels the run and clears the answer |
| `label` | attribute (watched) | text | the words of the run button (default "Run") |
| `host` | property (read and write) | object | the options of `PythonRunner` (`runtimeBase`, `functions`, `workerUrl`), set by the host; the page's one runner is shared |
| `runner` | property (read and write) | `PythonRunner` | a runner the host already has, instead of `host` |
| `args` | property (read and write) | object | the arguments by name, with typed arrays; setting it clears the shown answer |

No attribute and no option is an address or code. A Sutra cannot write `host`, `runner` or `args`, and the element is not offered to a
generator (preview).

## Methods

| Method | Does |
|---|---|
| `run()` | cancels a run in progress, calls the function and resolves with the runner's frozen answer `{value, preview: true, ms, runtime}`; rejects with its `PythonError` |
| `cancel()` | cancels the run in progress (a running call ends the worker) |

## Element events

Bubbling, data in `detail`.

| Event | Detail | When |
|---|---|---|
| `drishti:result` | `{name, answer}` | the answer arrived |
| `drishti:error` | `{name, error}` or `{error}` | the run failed, or no runner is set |

A run that was cancelled or overtaken raises nothing.

## What is shown, and accessibility

- A Run button, a Cancel button (hidden unless a run is on), a status line (`role="status"`) and the result (`<output>`).
- The host element has `aria-busy` during a run.
- An array shows its first 8 entries and its length. Every text goes in through `textContent`: no markup sink.
- The answer carries drishti-math's preview mark: the word "Preview" (`.drishti-preview-mark`), with "Computed in the browser as a
  preview; the official figure comes from the server." as its title and `aria-description`, and `data-drishti-preview="true"` on the result.

## Keyboard

Two native buttons, reached by Tab and pressed by Enter or Space.

## Words

Said through the words hook. "Run" and "Running…" have no Hindi yet and stay English on a Hindi page.

## Tokens and classes

Classes `drishti-python-run`, `-cancel`, `-status`, `-result`. The preview mark is styled by `css/drishti_math-preview.css`.
