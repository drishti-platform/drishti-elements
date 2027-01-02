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

# drishti-python-element

&lt;drishti-python-runner&gt;, as a preview: one host-declared Python function run in the browser, with a run button, a cancel button and an answer marked as a preview

Bundle `elements/drishti-python-element/drishti_python_element.js`, global `Drishti.elements.python_element`, declarations `elements/drishti-python-element/drishti-python-element.d.ts`; layer 2, stability [preview](../POLICY.md#stability-tiers), since 2027.1.0, bundle 8,771 bytes. All libraries and what a page pays for each are in [LIBRARIES.md](../LIBRARIES.md).

| | |
|---|---|
| Requires | [`drishti-kernel`](drishti-kernel.md), [`drishti-python`](drishti-python.md) |
| Custom elements | `<drishti-python-runner>` |

## drishti_python-element.js

### `RUNNER_ELEMENT`

The element's tag name.

### `RUNNER_TEXT`

The element's words in English: the keys of the page's word table (tx). The mark's two are drishti-math's preview marker's.

### `defineRunnerElement(registry, win)`

Defines &lt;drishti-python-runner&gt; in a registry (once; a host calls it).

| Parameter | Type | Meaning |
|---|---|---|
| `[registry]` | `CustomElementRegistry` | default: the window's |
| `[win]` | `Window` | the window whose HTMLElement the element extends |

Returns `boolean`: whether it was defined now.

### `install(root)`

Defines the element in a window, as a library's install does (the web-component contract reads the part through it).

| Parameter | Type | Meaning |
|---|---|---|
| `[root]` | `Window` |  |

Returns `boolean`: whether it was defined now.
