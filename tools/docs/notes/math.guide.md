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

## What it is for, and what it is not

[`drishti-math`](../api/drishti-math.md) computes in the browser for **previews, what-ifs and presentation**: a figure that follows a slider, a
summary of rows already on the page, a curve drawn between points. It is **not** where official figures come from: anything stored, exported,
reported or used for a limit is computed by the server's engines, and a page asks the server for it on save or export.

- **The preview rule.** A figure computed in the browser is a preview. A page that shows one beside or instead of a server figure of the same kind
  labels it with the word Preview (not colour alone) and never writes it to a store, an export, a report or a limit check. `markPreview(el)` is the
  one helper: it adds the word, a description for assistive technology ("Computed in the browser as a preview; the official figure comes from the
  server.") and the attribute `data-drishti-preview="true"`; `unmarkPreview(el)` takes it away when the server's figure arrives. The library itself
  returns plain numbers.
- **One maths, two places.** Every function has the name, the argument order and the definition of the server's Drishti Math: `variance(x, ddof)`,
  `quantile(x, p, rule)` with the rules `'R1'` to `'R9'` of Hyndman and Fan, `skewness(x, 'SAMPLE' | 'POPULATION')`, `rank(x, 'AVERAGE' | 'MIN' |
  'MAX')`, `curve(x, y, 'MONOTONE_CUBIC', 'FLAT')`, `normal(mu, sigma)`. Nothing has a default: the rule, the divisor and the bias are always named.
  Returns, cumulative returns, drawdown, resampling and histograms have no server counterpart yet; their reference entries say so.
- **Shared test vectors.** The expected values are generated from Drishti Math's own implementation and its 40-digit reference tables
  (`tools/elements/math-vectors/`), kept under a SHA-256 manifest, and every export is checked against them in the Node tests. The tolerances:
  order statistics (R1 to R3, minimum, maximum, ranks) bit-equal; moments, covariance, interpolated quantiles and series relative 1e-12;
  distribution densities and distribution functions 1e-12, their quantiles 1e-11; special functions 1e-13 (or 5e-15 absolute near zero).
  Results may differ from the server in the last digits and from one browser engine to another (`Math.exp` and `Math.log` are not the same
  everywhere); only order statistics are promised to the bit.
- **NaN and empty input.** The server's behaviour, function by function: where it refuses (a quantile, a rank or a median of values holding NaN,
  no values where one is needed, a probability outside [0, 1] for an empirical quantile, lengths that differ, an unknown word) a `MathError` says
  why in words; where it answers NaN (`n <= ddof`, the shape of a constant series, the correlation of a constant, the sum or mean of values holding
  NaN, a distribution's quantile outside [0, 1]) the answer is NaN. A `null` or `undefined` element of an array is a hole and becomes NaN; any
  other value that is not a number is refused. A Float64Array argument is read in place and never changed; every array answer is a new Float64Array.
- **Large arrays.** `new MathRunner().run('quantiles', [x, [0.01, 0.99], 'R7'])` runs a function by name in the module worker
  `elements/drishti-math/drishti_math-worker.js`: a page's policy needs `worker-src 'self'` (or `script-src 'self'`), no `blob:`, no `eval`. The
  arguments are copied (`{transfer: true}` moves the typed arrays instead: do not use them after); a refusal arrives as a `MathError`. Without a
  worker (none in the browser, a policy that forbids it, a worker that stops) the same function runs on the page's thread: never a different
  answer; `usesWorker()` says which. The distributions and `curve` answer with functions and run on the page's thread only.
- **Matrices.** One type, `Matrix {rows, cols, data}` (row-major Float64Array); a function also takes an array of equal-length rows.

## Linear algebra and numerics

`dot`, `gemm` and `gemv`, `cholesky`, `lu` (with `solve` and the determinant), `solve`, `qr` and `leastSquares`, `symmetricEigen` (Jacobi) with the
server's names and argument order; matrices are `Matrix` or arrays of rows, never changed; a factorisation returns a frozen object with the
server's field names (cholesky: `order`, `l`, `logDeterminant`, `solve`; lu: `order`, `packed`, `permutation`, `singular`, `determinant`, `solve`;
qr: `rows`, `cols`, `q`, `r`, `applyQt`, `leastSquares`; symmetricEigen: `order`, `values`, `vectors`, `sweeps`). Checked by residual and invariant
to 1e-10 (a factor's signs and pivots are free). `findRoot` and `minimiseScalar` (Brent), `nelderMead` (pass `NELDER_MEAD_DEFAULTS` or a copy
with changes), `simpson` and `integrate` (adaptive Gauss-Kronrod, infinite bounds allowed; no server twin). The tolerance is always named.
Functions that take a function, and `cholesky`, `lu` and `qr`, run on the page's thread only; `MathRunner` refuses them by name.

## Risk previews (drishti-math-finance)

[`drishti-math-finance`](../api/drishti-math-finance.md) holds `historicalVar(pnl, alpha, rule)` with rule `'KTH_WORST'` or `'INTERPOLATED'`,
`expectedShortfall`, `tailRank`, the parametric forms and `yearFraction(days)` = days / 365, as the server's risk maths defines them: P&L gains
positive in, losses positive out; k = max(1, min(n, ceil(n (1 - alpha) - 1e-9))); ties and near ties take the older scenario. An empty vector:
VaR 0, expected shortfall refused. 10-day by the square-root-of-time rule is the 1-day figure times `Math.sqrt(10)`. No other day count and no
built-in 252. Every figure is a preview: label it Preview, never store, export or check a limit with it.

## Examples

```js
const M = Drishti.elements.math;                     // or: import * as M from '/elements/drishti-math/src/drishti_index.js'
const s = M.summary(pnl);                            // count, mean, min, max, both variances, both skewness and kurtosis forms
const q = M.quantile(pnl, 0.01, 'R7');               // the rule is always named
const sd = M.stdDev(pnl, 1);
const z = M.normal(0, 1).quantile(0.99);             // 2.32635 (to 1e-11 of the server)
const h = M.ewmaVariance(returns, 0.94, NaN);        // n + 1 values, started from the first 30 squares
const yc = M.curve(tenors, rates, 'MONOTONE_CUBIC', 'FLAT').values([0.5, 1.5, 7]);
const fit = M.ols(rows, y, true);                    // coefficients, standardErrors, tStatistics, pValues, rSquared, ...
cell.textContent = q.toFixed(2);
M.markPreview(cell);                                 // the word Preview beside a browser figure

const runner = new M.MathRunner();                   // a module worker; the page's thread when there is none
const big = await runner.run('quantiles', [scenarios, [0.01, 0.025], 'R7']);
```
