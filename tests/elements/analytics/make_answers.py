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

"""Writes the pyarrow side of drishti-analytics' executor tests (tests/elements/analytics-exec.test.mjs): a seeded table as an Arrow IPC stream
(sample.arrow, 3 000 rows: text with nulls, a dictionary column, 32-bit integers, floats with nulls, booleans with nulls, a matrix of 8 scenarios) and
the answers pyarrow.compute gives for a set of plans (pyarrow-answers.json). Run by hand with the test interpreter (DRISHTI_PYTHON, which has pyarrow);
the files are committed, so the Node tests need no Python:

    $DRISHTI_PYTHON tests/elements/analytics/make_answers.py
"""
import json
import random
from pathlib import Path

import numpy as np
import pyarrow as pa
import pyarrow.compute as pc

HERE = Path(__file__).resolve().parent
N, W = 3000, 8


def table():
    r = random.Random(20261229)
    desks = ["Rates", "Credit", "FX", "Equities", None]
    ccys = ["USD", "CAD", "EUR", "JPY"]
    desk = [r.choice(desks) for _ in range(N)]
    ccy = [r.choice(ccys) for _ in range(N)]
    book = [f"B{r.randrange(12)}" for _ in range(N)]
    qty = [r.randrange(-50, 50) for _ in range(N)]
    mtm = [None if r.random() < 0.05 else round(r.uniform(-1e6, 1e6), 2) for _ in range(N)]
    w = [round(r.uniform(0, 2), 3) for _ in range(N)]
    flag = [None if r.random() < 0.1 else r.random() < 0.5 for _ in range(N)]
    pnl = [[round(r.gauss(0, 1000), 4) for _ in range(W)] for _ in range(N)]
    return pa.table({
        "desk": pa.array(desk, pa.string()),
        "ccy": pa.array(ccy, pa.string()),
        "book": pa.array(book, pa.string()).dictionary_encode(),
        "qty": pa.array(qty, pa.int32()),
        "mtm": pa.array(mtm, pa.float64()),
        "w": pa.array(w, pa.float64()),
        "flag": pa.array(flag, pa.bool_()),
        "pnl": pa.array(pnl, pa.list_(pa.float64(), W)),
    })


def groups(t, key, aggs):
    g = t.group_by(key, use_threads=False).aggregate(aggs)
    return {("null" if k is None else str(k).lower() if isinstance(k, bool) else str(k)): row for k, row in zip(g.column(key).to_pylist(), g.drop_columns([key]).to_pylist())}


def main():
    t = table()
    with pa.ipc.new_stream(HERE / "sample.arrow", t.schema) as s:
        for b in t.to_batches(max_chunksize=1024):          # several batches: the reader joins chunks
            s.write_batch(b)
    mtm, desk = t["mtm"], t["desk"]
    fx = t.filter(pc.equal(desk, "FX"))
    near = t.filter(pc.and_(pc.greater_equal(mtm, -100000), pc.less_equal(mtm, 100000)))
    t2 = t.append_column("mw", pc.multiply(t["mtm"], t["w"]))
    pnl = np.array(t["pnl"].to_pylist())
    keep = np.array([d != "Credit" for d in desk.to_pylist()])
    answers = {
        "rows": N,
        "scalars": {"sum": pc.sum(mtm).as_py(), "count": pc.count(mtm).as_py(), "rows": N, "mean": pc.mean(mtm).as_py(),
                    "q90": pc.quantile(mtm, q=0.9, interpolation="linear").to_pylist()[0], "abs": pc.sum(pc.abs(mtm)).as_py()},
        "fx": {"sum": pc.sum(fx["mtm"]).as_py(), "count": fx.num_rows},
        "near": {"count": near.num_rows},
        "byDesk": groups(t2, "desk", [("mtm", "sum"), ("mtm", "count"), ("mtm", "mean"), ("mw", "sum"), ("qty", "count")]),
        "byFlag": groups(t, "flag", [("qty", "sum"), ("qty", "count")]),
        "byBook": groups(t, "book", [("qty", "sum")]),
        "vsum": pnl.sum(axis=0).tolist(),
        "vsumKept": pnl[keep].sum(axis=0).tolist(),
    }
    (HERE / "pyarrow-answers.json").write_text(json.dumps(answers, indent=1, sort_keys=True) + "\n")


if __name__ == "__main__":
    main()
