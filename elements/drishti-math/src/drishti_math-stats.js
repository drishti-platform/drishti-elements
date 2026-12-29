/*
 * Drishti Elements
 *
 * Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>.
 * All rights reserved.
 *
 * PROPRIETARY.
 *
 * This file is the proprietary property of Ashutosh Sinha.
 * Copying, use, modification or distribution of this file, via any medium,
 * is not permitted except with the express prior written permission of the
 * copyright holder.
 *
 * See the LICENSE file in the root of this repository.
 */
/* drishti-math, statistics: moments, quantiles under the nine rules of Hyndman and Fan, ranks, covariance and correlation, histograms and
   the tail measures of a P&L vector. The definitions are drishti-math's (the server's maths): the same names, the same divisors, the same
   NaN and empty-input rules; the shared test vectors are written from its implementation. */
import { MathError, f64, refuseNaN, refuseEmpty, sameLength, integer, sum, Kahan, Matrix, asMatrix, sorted } from './drishti_math-core.js';

/** The quantile rules, R1 to R9 (Hyndman and Fan 1996, as R's `quantile(type = )`): `[a, b, discrete]`. */
const RULES = {
  R1: [0, 0, 1], R2: [0, 0, 2], R3: [0, 0, 3], R4: [0, 1, 0], R5: [0.5, 0.5, 0], R6: [0, 0, 0], R7: [1, 1, 0], R8: [1 / 3, 1 / 3, 0], R9: [3 / 8, 3 / 8, 0]
};
const FUZZ = 4 * Number.EPSILON;

/** The names of the quantile rules. */
export const QUANTILE_RULES = Object.freeze(Object.keys(RULES));

/** @private the central sums of the values: count, mean, m2, m3, m4 (two passes, compensated) */
function central(x) {
  const n = x.length;
  let m = sum(x) / n;
  const k1 = new Kahan();
  for (let i = 0; i < n; i++) { k1.add(x[i] - m); }
  m += k1.value() / n;
  const s2 = new Kahan(), s3 = new Kahan(), s4 = new Kahan();
  for (let i = 0; i < n; i++) { const d = x[i] - m, d2 = d * d; s2.add(d2); s3.add(d2 * d); s4.add(d2 * d2); }
  return { n, mean: m, m2: s2.value(), m3: s3.value(), m4: s4.value() };
}

/**
 * Every descriptive figure of the values: count, mean, min, max, the sample and population variances, and the sample (G1, G2) and population
 * (g1, g2) skewness and excess kurtosis. No values: count 0 and NaN for the rest; any NaN: NaN for every figure but the count.
 * @param {ArrayLike<number>} x
 * @returns {{count: number, mean: number, min: number, max: number, sampleVariance: number, populationVariance: number, sampleSkewness: number,
 *   sampleExcessKurtosis: number, populationSkewness: number, populationExcessKurtosis: number}}
 */
export function summary(x) {
  x = f64(x, 'x');
  const n = x.length, q = NaN;
  const nan = { count: n, mean: q, min: q, max: q, sampleVariance: q, populationVariance: q, sampleSkewness: q, sampleExcessKurtosis: q, populationSkewness: q, populationExcessKurtosis: q };
  if (n === 0) { return nan; }
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { const v = x[i]; if (v !== v) { return nan; } if (v < lo) { lo = v; } if (v > hi) { hi = v; } }
  const c = central(x);
  let g1 = NaN, g2 = NaN;
  if (c.m2 > 0 && n > 1) { g1 = Math.sqrt(n) * c.m3 / Math.pow(c.m2, 1.5); g2 = n * c.m4 / (c.m2 * c.m2) - 3; }
  return {
    count: n, mean: c.mean, min: lo, max: hi,
    sampleVariance: n > 1 ? c.m2 / (n - 1) : NaN, populationVariance: c.m2 / n,
    sampleSkewness: n > 2 ? g1 * Math.sqrt(n * (n - 1)) / (n - 2) : NaN,
    sampleExcessKurtosis: n > 3 ? (n - 1) / ((n - 2) * (n - 3)) * ((n + 1) * g2 + 6) : NaN,
    populationSkewness: g1, populationExcessKurtosis: g2
  };
}

/**
 * The arithmetic mean; NaN for no values or when any value is NaN.
 * @param {ArrayLike<number>} x
 * @returns {number}
 */
export function mean(x) { return summary(x).mean; }

/**
 * The variance with divisor `n - ddof` (1, the default, is the sample variance; 0 the population variance); NaN when `n <= ddof` or a value is NaN.
 * @param {ArrayLike<number>} x
 * @param {number} [ddof=1]
 * @returns {number}
 */
export function variance(x, ddof = 1) {
  integer(ddof, 'ddof', 0);
  const s = summary(x);
  if (s.count <= ddof) { return NaN; }
  if (ddof === 0) { return s.populationVariance; }
  return ddof === 1 ? s.sampleVariance : s.populationVariance * s.count / (s.count - ddof);
}

/**
 * The standard deviation, the square root of `variance`.
 * @param {ArrayLike<number>} x
 * @param {number} [ddof=1]
 * @returns {number}
 */
export function stdDev(x, ddof = 1) { return Math.sqrt(variance(x, ddof)); }

/** @private 'sample' or 'population' */
function bias(b) {
  if (b !== 'sample' && b !== 'population') { throw new MathError("bias must be 'sample' or 'population': " + b); }
  return b === 'sample';
}

/**
 * The skewness: 'sample' (the default) is the adjusted G1 (NaN below three values), 'population' the moment form g1; NaN for zero variance.
 * @param {ArrayLike<number>} x
 * @param {'sample'|'population'} [b='sample']
 * @returns {number}
 */
export function skewness(x, b = 'sample') { const s = summary(x); return bias(b) ? s.sampleSkewness : s.populationSkewness; }

/**
 * The excess kurtosis (0 for a normal distribution): 'sample' (the default) is G2 (NaN below four values), 'population' g2; NaN for zero variance.
 * @param {ArrayLike<number>} x
 * @param {'sample'|'population'} [b='sample']
 * @returns {number}
 */
export function excessKurtosis(x, b = 'sample') { const s = summary(x); return bias(b) ? s.sampleExcessKurtosis : s.populationExcessKurtosis; }

/**
 * The smallest value; NaN if any value is NaN. No values: a MathError.
 * @param {ArrayLike<number>} x
 * @returns {number}
 */
export function min(x) {
  x = f64(x, 'x'); refuseEmpty(x, 'the minimum');
  let m = Infinity;
  for (let i = 0; i < x.length; i++) { const v = x[i]; if (v !== v) { return NaN; } if (v < m) { m = v; } }
  return m;
}

/**
 * The largest value; NaN if any value is NaN. No values: a MathError.
 * @param {ArrayLike<number>} x
 * @returns {number}
 */
export function max(x) {
  x = f64(x, 'x'); refuseEmpty(x, 'the maximum');
  let m = -Infinity;
  for (let i = 0; i < x.length; i++) { const v = x[i]; if (v !== v) { return NaN; } if (v > m) { m = v; } }
  return m;
}

/** @private the order statistic position and blend of a quantile */
function plan(n, p, rule) {
  const r = RULES[rule];
  if (!r) { throw new MathError('unknown quantile rule ' + rule + ' (R1 to R9)'); }
  if (n < 1) { throw new MathError('a quantile needs at least one value'); }
  if (!(p >= 0 && p <= 1)) { throw new MathError('the probability must lie in [0, 1]: ' + p); }
  if (r[2] !== 0) {
    const nppm = rule === 'R3' ? n * p - 0.5 : n * p;
    const j = Math.floor(nppm + FUZZ);
    let h;
    if (r[2] === 1) { h = nppm > j ? 1 : 0; } else if (r[2] === 2) { h = ((nppm > j ? 1 : 0) + 1) / 2; } else { h = (nppm !== j || (j & 1) === 1) ? 1 : 0; }
    return [j, h];
  }
  const nppm = r[0] + p * (n + 1 - r[0] - r[1]);
  const j = Math.floor(nppm + FUZZ);
  let h = nppm - j;
  if (Math.abs(h) < FUZZ) { h = 0; }
  return [j, h];
}

/** @private blends the order statistics k = j and j + 1 (1-based) of sorted values */
function blend(pl, s) {
  const n = s.length;
  const lo = Math.min(Math.max(pl[0], 1), n), hi = Math.min(Math.max(pl[0] + 1, 1), n), h = pl[1];
  if (h === 0 || lo === hi) { return s[lo - 1]; }
  if (h === 1) { return s[hi - 1]; }
  const a = s[lo - 1], b = s[hi - 1];
  return a === b ? a : (1 - h) * a + h * b;
}

/**
 * The quantile of `p` (0..1) under a rule of Hyndman and Fan: 'R7' (the default; R, NumPy and PERCENTILE.INC), 'R1' (the inverse of the
 * empirical distribution: the k-th worst scenario), 'R6' (PERCENTILE.EXC), 'R8' (median-unbiased) and the others. No values, a probability outside
 * [0, 1] or any NaN: a MathError.
 * @param {ArrayLike<number>} x
 * @param {number} p
 * @param {string} [rule='R7']
 * @returns {number}
 */
export function quantile(x, p, rule = 'R7') {
  x = f64(x, 'x');
  const pl = plan(x.length, p, rule);
  refuseNaN(x, 'a quantile');
  return blend(pl, sorted(x));
}

/**
 * Several quantiles of the same values, from one sort.
 * @param {ArrayLike<number>} x
 * @param {ArrayLike<number>} ps
 * @param {string} [rule='R7']
 * @returns {Float64Array}
 */
export function quantiles(x, ps, rule = 'R7') {
  x = f64(x, 'x'); ps = f64(ps, 'ps');
  refuseNaN(x, 'a quantile');
  const s = sorted(x), out = new Float64Array(ps.length);
  for (let i = 0; i < ps.length; i++) { out[i] = blend(plan(s.length, ps[i], rule), s); }
  return out;
}

/**
 * The quantile of values already sorted ascending (the order is trusted, not checked): O(1).
 * @param {ArrayLike<number>} s
 * @param {number} p
 * @param {string} [rule='R7']
 * @returns {number}
 */
export function quantileSorted(s, p, rule = 'R7') { return blend(plan(s.length, p, rule), s); }

/**
 * The median: the quantile of 0.5 under R7 (the mean of the two middle values for an even count).
 * @param {ArrayLike<number>} x
 * @returns {number}
 */
export function median(x) { return quantile(x, 0.5, 'R7'); }

/** @private the means and centred cross sums of two vectors */
function centred(x, y) {
  x = f64(x, 'x'); y = f64(y, 'y'); sameLength(x, y);
  const n = x.length, mx = sum(x) / n, my = sum(y) / n;
  const sxy = new Kahan(), sxx = new Kahan(), syy = new Kahan();
  for (let i = 0; i < n; i++) { const dx = x[i] - mx, dy = y[i] - my; sxy.add(dx * dy); sxx.add(dx * dx); syy.add(dy * dy); }
  return [n, sxy.value(), sxx.value(), syy.value()];
}

/**
 * The covariance with divisor `n - ddof`; NaN when the divisor is not positive.
 * @param {ArrayLike<number>} x
 * @param {ArrayLike<number>} y
 * @param {number} [ddof=1]
 * @returns {number}
 */
export function covariance(x, y, ddof = 1) {
  integer(ddof, 'ddof', 0);
  const t = centred(x, y), div = t[0] - ddof;
  return div > 0 ? t[1] / div : NaN;
}

/**
 * The Pearson correlation, clamped to [-1, 1]; NaN for fewer than two values or a constant vector.
 * @param {ArrayLike<number>} x
 * @param {ArrayLike<number>} y
 * @returns {number}
 */
export function correlation(x, y) {
  const t = centred(x, y);
  if (t[0] < 2 || !(t[2] > 0) || !(t[3] > 0)) { return NaN; }
  return Math.max(-1, Math.min(1, t[1] / Math.sqrt(t[2] * t[3])));
}

/**
 * The covariance matrix of the columns of `data` (rows are observations), divisor `rows - ddof`; symmetric by construction.
 * @param {Matrix|ArrayLike<ArrayLike<number>>} data
 * @param {number} [ddof=1]
 * @returns {Matrix}
 */
export function covarianceMatrix(data, ddof = 1) {
  const d = asMatrix(data, 'data'), k = d.cols, out = new Matrix(k, k), cols = [];
  for (let j = 0; j < k; j++) { cols.push(d.column(j)); }
  for (let i = 0; i < k; i++) { for (let j = i; j < k; j++) { const c = covariance(cols[i], cols[j], ddof); out.set(i, j, c); out.set(j, i, c); } }
  return out;
}

/**
 * The correlation matrix of the columns of `data`: unit diagonal, entries in [-1, 1] (NaN where a column is constant).
 * @param {Matrix|ArrayLike<ArrayLike<number>>} data
 * @returns {Matrix}
 */
export function correlationMatrix(data) {
  const d = asMatrix(data, 'data'), k = d.cols, out = new Matrix(k, k), cols = [];
  for (let j = 0; j < k; j++) { cols.push(d.column(j)); }
  for (let i = 0; i < k; i++) {
    out.set(i, i, d.rows >= 2 && variance(cols[i], 0) > 0 ? 1 : NaN);
    for (let j = i + 1; j < k; j++) { const c = correlation(cols[i], cols[j]); out.set(i, j, c); out.set(j, i, c); }
  }
  return out;
}

/**
 * The rank of each value, 1 for the smallest; ties by the rule: 'average' (the default), 'min' or 'max'. NaN: a MathError.
 * @param {ArrayLike<number>} x
 * @param {'average'|'min'|'max'} [ties='average']
 * @returns {Float64Array}
 */
export function rank(x, ties = 'average') {
  x = f64(x, 'x'); refuseNaN(x, 'a rank');
  if (ties !== 'average' && ties !== 'min' && ties !== 'max') { throw new MathError("ties must be 'average', 'min' or 'max': " + ties); }
  const n = x.length, idx = new Array(n);
  for (let i = 0; i < n; i++) { idx[i] = i; }
  idx.sort((a, b) => x[a] - x[b] || a - b);
  const r = new Float64Array(n);
  for (let i = 0; i < n;) {
    let j = i + 1;
    while (j < n && x[idx[j]] === x[idx[i]]) { j++; }
    const v = ties === 'min' ? i + 1 : ties === 'max' ? j : (i + 1 + j) / 2;
    for (let k = i; k < j; k++) { r[idx[k]] = v; }
    i = j;
  }
  return r;
}

/**
 * The Spearman rank correlation: the Pearson correlation of the average ranks.
 * @param {ArrayLike<number>} x
 * @param {ArrayLike<number>} y
 * @returns {number}
 */
export function spearman(x, y) { return correlation(rank(x), rank(y)); }

/**
 * A histogram of equal-width bins over [min, max] (default the values' own range): `counts[i]` holds the values in [edges[i], edges[i + 1]),
 * the last bin also holding max; values outside the range are not counted (`outside` says how many). NaN: a MathError. A single repeated value
 * gets the range [v - 0.5, v + 0.5].
 * @param {ArrayLike<number>} x
 * @param {{bins?: number, min?: number, max?: number}} [o] bins: 10 by default
 * @returns {{edges: Float64Array, counts: Float64Array, outside: number}}
 */
export function histogram(x, o) {
  x = f64(x, 'x'); o = o || {}; refuseNaN(x, 'a histogram');
  const bins = integer(o.bins == null ? 10 : o.bins, 'bins', 1);
  let lo = o.min, hi = o.max;
  if (lo == null || hi == null) {
    if (x.length === 0 && (lo == null || hi == null)) { throw new MathError('a histogram of no values needs min and max'); }
    if (lo == null) { lo = min(x); }
    if (hi == null) { hi = max(x); }
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi < lo) { throw new MathError('the histogram range must be finite with min <= max: ' + lo + ', ' + hi); }
  if (lo === hi) { lo -= 0.5; hi += 0.5; }
  const edges = new Float64Array(bins + 1), counts = new Float64Array(bins), w = (hi - lo) / bins;
  for (let i = 0; i <= bins; i++) { edges[i] = i === bins ? hi : lo + i * w; }
  let outside = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    if (v < lo || v > hi) { outside++; continue; }
    let b = v === hi ? bins - 1 : Math.floor((v - lo) / w);
    if (b >= bins) { b = bins - 1; }
    while (b > 0 && v < edges[b]) { b--; }
    while (b < bins - 1 && v >= edges[b + 1]) { b++; }
    counts[b]++;
  }
  return { edges, counts, outside };
}

/** @private k = ceil(N (1 - a)), between 1 and N (the server's rank of a tail measure) */
function tailRank(n, alpha) { return Math.max(1, Math.min(n, Math.ceil(n * (1 - alpha) - 1e-9))); }

/** @private checks a P&L vector and a confidence */
function tailInput(pnl, alpha) {
  const v = f64(pnl, 'pnl');
  if (!(alpha > 0 && alpha < 1)) { throw new MathError('the confidence must lie in (0, 1): ' + alpha); }
  refuseNaN(v, 'a tail measure');
  return v;
}

/**
 * Historical-simulation value at risk of a P&L vector (gains positive), returned as a positive loss, the server's definition: 'kth-worst' (the
 * default) takes the k-th worst value with k = ceil(N (1 - alpha)) (the 6th worst of 509 at 99%); 'interpolated' interpolates linearly between the
 * order statistics around N (1 - alpha). No values: 0, as on the server. NaN: a MathError. A preview: the official figure is the server's.
 * @param {ArrayLike<number>} pnl
 * @param {number} alpha the confidence, e.g. 0.99
 * @param {'kth-worst'|'interpolated'} [rule='kth-worst']
 * @returns {number}
 */
export function historicalVar(pnl, alpha, rule = 'kth-worst') {
  const v = tailInput(pnl, alpha), n = v.length;
  if (rule !== 'kth-worst' && rule !== 'interpolated') { throw new MathError("rule must be 'kth-worst' or 'interpolated': " + rule); }
  if (n === 0) { return 0; }
  const s = sorted(v);
  if (rule === 'interpolated') {
    const pos = n * (1 - alpha), lo = Math.max(1, Math.floor(pos)), hi = Math.min(n, lo + 1), w = Math.min(1, Math.max(0, pos - lo));
    return -((1 - w) * s[lo - 1] + w * s[hi - 1]);
  }
  return -s[tailRank(n, alpha) - 1];
}

/**
 * Expected shortfall of a P&L vector (gains positive), returned as a positive loss: minus the mean of the k worst values, k = ceil(N (1 - alpha))
 * (the 13 worst of 509 at 97.5%). No values: 0, as on the server. NaN: a MathError. A preview: the official figure is the server's.
 * @param {ArrayLike<number>} pnl
 * @param {number} alpha
 * @returns {number}
 */
export function expectedShortfall(pnl, alpha) {
  const v = tailInput(pnl, alpha), n = v.length;
  if (n === 0) { return 0; }
  const s = sorted(v), k = tailRank(n, alpha);
  return -sum(s.subarray(0, k)) / k;
}
