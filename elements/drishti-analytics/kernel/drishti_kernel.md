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
| File | `drishti_kernel.wasm` (329 367 bytes) |
| SHA-256 | `54a83d0bdf9954440bc496889d9318d96cceab9e148428be0e1e2e7894b82966` |
| Source | drishti-math, branch `s15/rust-kernel`, commit `c20754a380b27b1f460a2517c1061ce88d00da63` (2026-12-29; the file as of `7fd41a6`), `rust/dist/` |
| Built by | `python rust/build_wasm.py build` in drishti-math (Rust 1.98.1, `wasm32-unknown-unknown`); the same bytes from two folders, logged |
| ABI | 1 (the `drishti.abi` section; exports `memory`, `dr_alloc`, `dr_free`, `dr_call`; no imports; declared maximum memory 1 024 MiB) |
| Functions | 36, in FD-2b's order: `mask_compare mask_between mask_in mask_present mask_and mask_or mask_not mask_count sum dot wsum minmax moments key_combine key_compact group_agg group_pivot argsort topk gather_f64 gather_i64 gather_u32 quantiles histogram tail weighted_tail age_weights matrix_total matrix_scaled matrix_kept matrix_group_sum component_tail cumulate rolling lag_diff rank` |
| Bits | `tests/elements/analytics/kernel.bits.json` (written by Node from this file in drishti-math) is answered bit for bit by the library's own `Kernel` class |

This file carries the analytics kernels of AN-K (masks combined, moments, grouped aggregates, keys of several columns, pivots, multi-key orders,
gathers, windows). `EXPECTED` in `src/drishti_analytics-kernel.js` names each function the library calls with the file's own argument names (a
Node test holds it equal to `drishti_kernel.abi.json`); a file without one is refused in words (`AN-422`, "this kernel file has no argsort"), and
there is no JavaScript stand-in.

The worker fetches this file from its fixed place beside the worker file, checks its SHA-256 against `KERNEL_SHA256` and compiles it once; a
page's policy for the worker needs `script-src 'self' 'wasm-unsafe-eval'`.
