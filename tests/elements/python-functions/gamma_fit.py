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
"""A sample browser Python function without a JavaScript twin: the maximum-likelihood gamma fit of positive values with the location fixed at
zero (SciPy's fit solves log(a) - digamma(a) = log(mean) - mean(log x) with a root finder), giving the shape, the scale and the log-likelihood
at the fit. Its vectors are written by the server's CPython from this same file (gamma_fit.vectors.json)."""
import numpy as np
from scipy import stats


def fit_gamma(x):
    """The gamma fit of x (all values positive): shape, scale and the log-likelihood."""
    x = np.asarray(x, dtype=np.float64).ravel()
    if x.size < 2 or not np.all(np.isfinite(x)) or np.any(x <= 0):
        raise ValueError("a gamma fit needs at least two finite positive values")
    shape, _, scale = stats.gamma.fit(x, floc=0)
    return {"shape": float(shape), "scale": float(scale), "loglik": float(np.sum(stats.gamma.logpdf(x, shape, loc=0, scale=scale)))}
