# Drishti Elements
#
# Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>.
# All rights reserved.
#
# PROPRIETARY.
#
# This file is the proprietary property of Ashutosh Sinha.
# Copying, use, modification or distribution of this file, via any medium,
# is not permitted except with the express prior written permission of the
# copyright holder.
#
# See the LICENSE file in the root of this repository.
"""A sample browser Python function with a twin (mirrors drishti-math:quantile and drishti-math:quantiles): the quantiles of values under the
nine rules of Hyndman and Fan, with the server maths' definitions (the plan and the blend of drishti-math, the same floating-point steps), so
it passes the same shared vector file as the JavaScript twin. Runs unchanged under the server's CPython and in the browser (Pyodide)."""
import math

import numpy as np

RULES = {"R1": (0.0, 0.0, 1), "R2": (0.0, 0.0, 2), "R3": (0.0, 0.0, 3), "R4": (0.0, 1.0, 0), "R5": (0.5, 0.5, 0), "R6": (0.0, 0.0, 0),
         "R7": (1.0, 1.0, 0), "R8": (1.0 / 3.0, 1.0 / 3.0, 0), "R9": (3.0 / 8.0, 3.0 / 8.0, 0)}
FUZZ = 4 * 2.220446049250313e-16


def _plan(n, p, rule):
    r = RULES.get(rule)
    if r is None:
        raise ValueError("unknown quantile rule " + str(rule) + " (R1 to R9)")
    if n < 1:
        raise ValueError("a quantile needs at least one value")
    if not (0 <= p <= 1):
        raise ValueError("the probability must lie in [0, 1]: " + str(p))
    if r[2] != 0:
        nppm = n * p - 0.5 if rule == "R3" else n * p
        j = math.floor(nppm + FUZZ)
        if r[2] == 1:
            h = 1 if nppm > j else 0
        elif r[2] == 2:
            h = ((1 if nppm > j else 0) + 1) / 2
        else:
            h = 1 if (nppm != j or (j & 1) == 1) else 0
        return j, h
    nppm = r[0] + p * (n + 1 - r[0] - r[1])
    j = math.floor(nppm + FUZZ)
    h = nppm - j
    if abs(h) < FUZZ:
        h = 0
    return j, h


def _blend(j, h, s):
    n = len(s)
    lo, hi = min(max(j, 1), n), min(max(j + 1, 1), n)
    if h == 0 or lo == hi:
        return float(s[lo - 1])
    if h == 1:
        return float(s[hi - 1])
    a, b = float(s[lo - 1]), float(s[hi - 1])
    return a if a == b else (1 - h) * a + h * b


def _sorted(x):
    x = np.asarray(x, dtype=np.float64).ravel()
    if np.isnan(x).any():
        raise ValueError("a quantile refuses NaN")
    return np.sort(x)


def quantile(x, p, rule):
    """The quantile of p (0..1) of x under a rule R1..R9."""
    x = np.asarray(x, dtype=np.float64).ravel()
    j, h = _plan(len(x), float(p), rule)
    return _blend(j, h, _sorted(x))


def quantiles(x, ps, rule):
    """Several quantiles of x, from one sort."""
    s = _sorted(x)
    ps = np.asarray(ps, dtype=np.float64).ravel()
    return np.array([_blend(*_plan(len(s), float(p), rule), s) for p in ps], dtype=np.float64)
