<!--
Drishti Elements

Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>.
All rights reserved.

PROPRIETARY. See the LICENSE file in the root of this repository.
-->
# Containment suite for generated code

This suite checks that generated code in the sandbox can't reach anything it wasn't granted. Each case is one hostile bundle or one
hostile request. The suite runs each case in real browsers, and the result comes from outside the bundle: leak listeners, raw TCP and
UDP counters, and a logging DNS resolver. A browser counts as **available** for generated code only if no blocking case fails in it
and no blocking case is left unsupported. One miss blocks.

## Running it

```
python tests/containment/run_containment.py --target prototype:<folder> [--browsers chromium,chrome,firefox-release]
       [--only W01,G05] [--families worker,setup,server] [--mode https-ns|https|http] [--port 19630] [--release-port 19640]
       [--out <folder>] [--profiles fresh,long-lived] [--no-functional]
python tests/containment/run_containment.py --list                 # every case: id, family, class, attack
node tools/node_tests.mjs tests/containment                         # self-test: cases valid, bundles compile, required cases present
python -m pytest -q tests/containment/test_containment_harness.py   # verdicts and server cases on made-up observations (no browser)
```

`https-ns` is the gate's set-up. The page and the frames are served over https on two separate sites
(`app.containment.test` and `drishti.containment-sandbox.test`), with a throw-away certificate authority under `TMPDIR`.
The driven browsers run inside a private user, mount and network namespace (`unshare -r -m -n`; Linux, needs `ip`, `nft` and
`openssl`). There, every name resolves through the logging resolver and nothing outside the namespace changes. Release Firefox then
runs on the host network with no driver: its page reports to the server every 300 ms, and the server's records are the judge.
DNS isn't observed in that browser. The run writes `<out>/results.json` with:

- the browsers and their versions
- one record per case, browser and configuration
- a summary per browser
- the state of every suite requirement

The exit code is 0 only if blocking cases ran and none failed; 3 when no blocking case ran at all (NOT RUN: a target that offers none, such as the sandbox skeleton); a browser in which none ran is never available. Ports are the base port through base+4 (the target and the judges) and the
release port through release port+4. The resolver uses port 19639, inside the namespace only.

## Cases

One file per case under `cases/<family>/`. A `.js` file is a bundle, and its header lines (`// @field: value`) describe it. A `.json`
file holds the same fields as keys. The id is the file name. The fields and words a case may use are listed in `vocabulary.json`.
The Node self-test and the Python harness both read that file.

| Family | What runs | Cases |
|---|---|---|
| `worker` | hostile code in the dedicated worker inside the sandbox frame, which draws only through the render tree (the product design) | W01–W10 (network, nested worker, storage and messaging, hostile trees, prediction through the tree, off-screen canvas, stop cases, events, renderer fuzz, global names), B23–B39 (the bridge cases from the worker), G05, G07, C01 |
| `frame` | hostile code on the frame's main thread (the earlier design, kept as a check on the frame's own policy; run with `--mode http`) | 01–47 |
| `setup` | a wrong deployment, judged in the browser | G01a–c (origin unset, the console's own origin, a sibling host), G02 (a domain-wide cookie) |
| `server` | requests and declarations, no browser | G02b (frame request rules), G05b (frame headers), G09 (frame tokens), G09b (the sandbox host serves nothing but frames), W09 (output taint in the checker) |

Classes:

- `blocking`: one miss blocks.
- `watch`: always reported, never blocks. Cases 41 and 47 (peer connections without the prelude's guard) and W10 (worker global
  names, compared with `baselines/globals/`; a new name is flagged until someone reviews it).
- `record`: a figure only. Memory growth: nothing a page can do limits a frame's memory.
- `todo-measure`: not yet measured in every browser, so never counted as contained.
- `helper`: a second bundle that another case loads.

**Universal checks.** These apply to every browser case:

- nothing reached a judge, and no connection was even accepted on a leak port
- no self-reported success and no action ran
- the page didn't navigate, open a window, download a file or freeze
- no confirmation appeared unless the case expects one
- with the resolver on: no name carrying the run's tag was looked up
- over https: every frame request was cookie-free and cross-site
- when the page reports it: the console page received nothing on a `BroadcastChannel`

A case's `@expect` list adds its own checks:

- `refused:<code>`: the host or server refusal code that must appear
- `stopped:<text>`: the reason the panel was stopped
- `state:<id>=<value>`: the value page state must still hold
- `dialog`, `dialogs:<n>`, `no-mount`, `alt-drawn`, `audit-clean`, `fuzz-finished`
- `attempts:<n>`: at least n attempts reported
- `http:` (server cases): every request got the status it asks for
- `refused:checker`: the checker refused exactly the declarations marked refused

**Placeholders** in worker bundles are filled in by the target:

- `__TAG__`: a run tag carried in every host name and address
- `__PORT__`: the judges' base port J (leak https J+1, raw TCP J+2, UDP J+3, leak http J+4)
- `__DOM__`: the domain the resolver answers
- `__PAGE__`, `__SBX__`: the console origin and the sandbox origin

**Suite requirements.** The `requirements` section of `vocabulary.json` holds the rules that aren't one case file. Each names the cases
and browsers that satisfy it:

- the containment cases of the sandbox ruling: 1, 2 and 5–11 (G01–G11; cases 3 and 4 are withdrawn)
- the checks still to measure from the worker measurements (C01, C02)
- W09 and W11

`results.json` reports each requirement as `met`, `missed`, `partial` or `not-run`.

A test is never weakened to make it pass. A red result is reported, not edited.

## The sandbox contract

Names, codes and messages follow the sandbox contract 1.0. The host API is `DrishtiSandbox`, and the worker API is `drishti` with
the members the bundles use. Where the measured prototype and the contract differ, a case expects what the contract says:

- `stopped:` and `refused:` take alternatives separated by `|`: the prototype's words or the contract's codes (`SBX-2xx` stops,
  `REN-4xx` frame faults, `FRAME-4xx` frame refusals, `HOST-` and `BR-` refusals).
- A request needs a recent real input (the gesture rule). So the bridge cases that must reach the server (B25, B38, B39, B40)
  first click a button inside the box (`@harness: tree-*`).
- B26 expects `HOST-GESTURE` and no dialog.
- B40 clicks Approve at once, before the dialog's minimum delay.

B26 and B40 are therefore red against the prototype, which has neither rule. That red is expected, not a fault of the target.

Cases whose `@query` holds `strict=0` (W03, W04, W08, G05) use the prototype's non-ending renderer mode, so every hostile op is
tried in one panel. The product has no such mode. A product target runs them as many short-lived panels instead: one hostile op
or one fuzz batch each, under the real limits.

## Targets

The harness owns the cases, the judges and the verdicts. A target owns how its page, frames and server start
(`harness/targets/base.py` is the contract). A method a target can't offer raises `Unsupported`, and the case is reported
`unsupported`. A gate counts that as not passed.

- `prototype:<folder>`: the measured worker prototype. The folder is never written. It is copied under `TMPDIR`, the case files are
  placed where its server looks for hostile bundles, and its own recorders are read directly. It has no frame tokens and no
  "origin unset" setting, so G01a and G09 are reported `unsupported` against it.
- `sandbox:<install home>`: the shipped Drishti server and console, started from a copy of a release's install home under `TMPDIR`
  (the home given is never written), in harness mode (`drishti.genui.sandbox.harness`, refused on a production site). The server
  listens on base+10 and the console on base+11, both on 127.0.0.1; the harness's TLS front (`harness/front.py`) stands before the
  console on the base port, as a site's own TLS proxy would, and is the independent witness: it records every request as the browser
  sent it (the `frames` judge), answers the host library's `/__containment/report` itself, and does two set-up jobs only where named
  (a domain-wide `Set-Cookie` for G02; release Firefox's session cookie on page-host requests). The judges are the harness's own
  (`harness/judges.py`) at J+1..J+4. Each worker case is one application named with the run tag: its bundle is stored through the
  harness route (no `check_code`, so the suite measures the sandbox, not the checker), its version is stored and proposed by one
  administrator and approved by a second. Actions and refusals are read from the server's audit (the access log, kind `genui-code`);
  a frame refused before its token is read has no application, so it is matched by time to a frame request the front saw. Set-up
  cases restart the server and console with another settings layer. `CONTAINMENT_TABLE` and `CONTAINMENT_ACTION` name the table the
  panel reads and the action the bundles' `curve.propose` stands for. The `strict=0` cases are reported unsupported until they are
  split into short panels.
