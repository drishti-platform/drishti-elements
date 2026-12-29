#!/usr/bin/env python3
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

"""The vectors of a browser Python function without a twin (drishti-python, preview), written by the server's CPython from the same file the
browser runs: for each case of the vectors file (``fn``: the function, ``args``: its keyword arguments) the expected value, or ``throws`` when
the function refuses the input. The browser's Pyodide must then give the same answers to the file's tolerance (tests/elements/python-vectors.test.mjs).

    python3 tools/elements/python_vectors.py tests/elements/python-functions/functions.json      every declared function without "mirrors"
    python3 tools/elements/python_vectors.py FILE.json --check                                   exit 1 when a written value is stale

Needs numpy (and scipy when a function names it) in the interpreter that runs it; nothing else."""
from __future__ import annotations

import argparse
import json
import math
import platform
import sys
from pathlib import Path


def _plain(v):
    """A result as the vectors' JSON writes it: numbers (NaN and the infinities as words), lists, objects."""
    try:
        import numpy as np
        if isinstance(v, np.ndarray):
            v = v.tolist()
        elif isinstance(v, np.generic):
            v = v.item()
    except ImportError:                    # pragma: no cover
        pass
    if isinstance(v, float):
        return "NaN" if math.isnan(v) else ("Infinity" if v == math.inf else "-Infinity" if v == -math.inf else v)
    if isinstance(v, dict):
        return {k: _plain(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [_plain(x) for x in v]
    return v


def _decode(v):
    if v in ("NaN", "Infinity", "-Infinity"):
        return float(v.replace("Infinity", "inf"))
    if isinstance(v, list):
        return [_decode(x) for x in v]
    if isinstance(v, dict):
        return {k: _decode(x) for k, x in v.items()}
    return v


def load(path: Path, function: str):
    ns = {"__name__": "drishti_fn", "__file__": str(path)}
    exec(compile(path.read_text(encoding="utf-8"), str(path), "exec"), ns)
    return ns[function]


def write(table: Path, check: bool = False) -> int:
    decls = json.loads(table.read_text(encoding="utf-8"))
    stale = 0
    for d in decls:
        if d.get("mirrors") or not d.get("vectors"):
            continue
        vpath = table.parent / d["vectors"]
        doc = json.loads(vpath.read_text(encoding="utf-8"))
        fn = load(table.parent / d["file"], d["name"].rsplit(".", 1)[-1])
        import numpy
        versions = f"numpy {numpy.__version__}"
        if "scipy" in d.get("packages", []):
            import scipy
            versions += f", scipy {scipy.__version__}"
        new = dict(doc)
        new["source"] = f"computed by the server's CPython from {d['file']} (Python {platform.python_version()}, {versions})"
        cases = []
        for c in doc["cases"]:
            c = {k: v for k, v in c.items() if k not in ("expect", "throws")} | ({"throws": True} if c.get("throws") else {})
            if not c.get("throws"):
                c["expect"] = _plain(fn(**_decode(c["args"])))
            else:
                try:
                    fn(**_decode(c["args"]))
                    raise SystemExit(f"{vpath}: {c.get('name')} should refuse its input but answered")
                except ValueError:
                    pass
            cases.append(c)
        new["cases"] = cases
        if check:
            old = {c.get("name"): c.get("expect") for c in doc["cases"]}
            for c in cases:
                if "expect" in c and old.get(c.get("name")) is None:
                    print(f"{vpath}: {c.get('name')} has no expected value", file=sys.stderr)
                    stale += 1
        else:
            vpath.write_text(json.dumps(new, indent=1) + "\n", encoding="utf-8")
            print(f"wrote {vpath} ({len(cases)} cases)")
    return 1 if stale else 0


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("table", type=Path, help="the declarations (a JSON list, as functions.json)")
    ap.add_argument("--check", action="store_true", help="only check that every case has a value")
    a = ap.parse_args(argv)
    return write(a.table, a.check)


if __name__ == "__main__":
    sys.exit(main())
