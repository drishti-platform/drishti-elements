<!-- Copyright (c) 2026 Ashutosh Sinha. Proprietary. All rights reserved. -->
# drishti-sandbox (contract 1.0)

Generated code for one panel runs in a dedicated worker inside a sandboxed frame on another site. It has no DOM: it draws by sending
render-tree patches that the frame runtime checks op by op against a closed vocabulary. The page never runs it and never takes an
address, a right or a declaration from it; the server decides every read and write from the stored declaration.

| Part | File | Runs in | Trusted |
|---|---|---|---|
| Host library `DrishtiSandbox` | `src/drishti_sandbox_host.js` (entry `src/drishti_index.js`, page sheet `drishti_sandbox.css`) | the console page | yes |
| Frame runtime | `frame/drishti_sandbox_frame.js` | the frame's main thread, pinned by hash | yes |
| Frame sheet | `frame/drishti_sandbox_frame.css` | the frame, pinned by hash | yes |
| Worker prelude `drishti` | `frame/drishti_sandbox_worker.js` | the worker, before the generated script | **no** (a layer) |
| Vocabulary and schemas | `contract/drishti_*-1*.json` | data (byte-for-byte copies of contract 1.0) | – |
| Manifest | `drishti_sandbox_manifest.json` (`tools/drishti_sandbox_manifest.mjs`) | read by the server at start-up | – |

The server builds the frame document (contract 4.4) from the three frame files and the vocabulary, and refuses to serve frames when
their hashes do not match the manifest.

## Host API

```js
DrishtiSandbox.contract                     // "1.0"
DrishtiSandbox.available({apiBase?})        // Promise<{ok: true, origin} | {ok: false, code, reason}>, never rejects
DrishtiSandbox.mount(container, {app, version, page, panel, store, effects, onStatus?, apiBase?})   // Promise<handle>, never rejects
handle.status   // frozen {panel, mid, ready, height, stopped: null | {code, reason, at}, refused: [{t, code, why}] (last 50), dropped, oversize}
handle.stop(reason?)
handle.element  // the panel's box
```

`store` is the painter's page state (`get`, `set`, `subscribe`); `effects(event, detail)` is the painter's one effect runner for the
panel's own `on.<event>` list. The host runs no effect itself.

## Worker API (`drishti`)

`contract`, `h(tag, props, ...children)`, `render(vnode)`, `measure(ref)`, `focus(ref)`, `ready()`, `size(px)`,
`read(name, {start, size})`, `state.get/set/onChange`, `emit(event, detail)`, `request(action, input)`. Props: vocabulary attributes,
`style`, `on`, `key`, `ref`, `capture`, `prevent`, `onCanvas` (canvas only, `alt` required). A call outside the contract's shapes is
refused in the worker (a rejected promise with `code`), so a slip does not end the panel.

## Theme

The frame is another document on another site: the console theme cannot reach it, and its sheet is pinned by hash. The sheet copies
the Elements tokens under their own names: the default theme ("Terminal") and, when the system asks for light, "Parchment" (as
`css/drishti_tokens.css` does with no `data-theme`). A guard test keeps the copies equal to the tokens.

| Class | Tokens | | Class | Tokens |
|---|---|---|---|---|
| `dr-panel` | `--d-surface`, `--d-border`, `--d-radius` | | `dr-line` | stroke `--d-accent` |
| `dr-row`, `dr-col`, `dr-gap` | layout only | | `dr-area` | fill `--d-accent` at 15 % |
| `dr-muted` | `--d-muted` | | `dr-pt` | fill `--d-surface`, stroke `--d-accent` |
| `dr-strong`, `dr-small` | weight 600, 11 px | | `dr-pt-active` | fill `--d-accent` |
| `dr-num` | `--d-font-mono`, tabular | | `dr-axis` | stroke `--d-muted` |
| `dr-btn` | `--d-ink`, `--d-surface-2`, `--d-border` | | `dr-grid` | stroke `--d-border` |
| `dr-btn-primary` | `--d-accent`, `--d-on-accent` | | `dr-label`, `dr-tenor` | `--d-muted`, 11 px |
| `dr-input` | `--d-ink`, `--d-bg`, `--d-border` | | `dr-up` / `dr-down` | `--d-pos` / `--d-neg` |
| `dr-table` | `--d-border`, header `--d-muted` | | `dr-warn` / `dr-ok` | `--d-warn` / `--d-ok` |
| `dr-chart` | layout only | | `dr-hidden` | display none |
| `dr-focus` | outline `--d-link` | | `dr-canvas` | top rule `--d-border` |
| `dr-node` | fill `--d-surface-2`, stroke `--d-link` | | `dr-edge` | stroke `--d-faint` |

The other ten themes are not shown inside a frame; following the console's theme would need a theme name in the frame configuration
(a contract change).

## Tests

`test/*.test.mjs` (Node, no browser): the checker (every refusal row, every barred name in every spelling, 100 000 random patches
audited by an auditor written apart), the runtime started from its real file in a fresh context, the prelude's patches applied by the
real renderer, the host's rules, and the guards (contract copies, manifest, tokens, classes). `test/browser/drishti_sandbox_proof.py`:
the browser proof on two https sites (ports 19630–19634).
