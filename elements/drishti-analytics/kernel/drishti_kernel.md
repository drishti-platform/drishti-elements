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
# The kernel file of drishti-analytics

`drishti_kernel.wasm` is the first-party browser kernel of **drishti-math**, copied here by hash. It is not built in this repository and is
never edited here: a new kernel is a new copy from drishti-math, with this page, `drishti_kernel.wasm.sha256`, `drishti_kernel.abi.json` and
`KERNEL_SHA256` in `src/drishti_analytics-kernel.js` changed together (a Node test holds the four equal).

| | |
|---|---|
| File | `drishti_kernel.wasm` (199 372 bytes) |
| SHA-256 | `e8514d116b6a6b82779a54982360685567301a411ccfab9d363a636b5fba00d3` |
| Source | drishti-math, branch `s15/rust-kernel`, commit `fed952a8909c529f8f2c1dd50b9411e05cee71fc` (2026-12-29), `rust/dist/` |
| Built by | `python rust/build_wasm.py build` in drishti-math (Rust 1.98.1, `wasm32-unknown-unknown`); the same bytes from two folders, logged |
| ABI | 1 (the `drishti.abi` section; exports `memory`, `dr_alloc`, `dr_free`, `dr_call`; no imports; declared maximum memory 1 024 MiB) |
| Functions | 16: `sum dot wsum quantiles tail weighted_tail age_weights histogram grouped_sum mask_compare mask_between mask_in matrix_total matrix_scaled matrix_kept component_tail` |
| Bits | `tests/elements/analytics/kernel.bits.json` (written by Node from this file in drishti-math) is answered bit for bit by the library's own `Kernel` class |

The functions of AN-K (masks combined, moments, grouped minimum, maximum and variance, keys of several columns, pivots, sorts, gathers, windows)
are not in this file yet. The library names them in `EXPECTED` and refuses a plan that needs one in words (`AN-422`, "this kernel file has no
argsort"); there is no JavaScript stand-in. They light up when a drishti-math file that exports them is copied here.

The worker fetches this file from its fixed place beside the worker file, checks its SHA-256 against `KERNEL_SHA256` and compiles it once; a
page's policy for the worker needs `script-src 'self' 'wasm-unsafe-eval'`.
