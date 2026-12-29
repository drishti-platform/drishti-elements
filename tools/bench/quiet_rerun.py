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
"""The grid benchmark on a quiet machine: refuses to run while the machine is loaded, then runs tools/bench/grid_bench.py for the two sizes
with 5 repeats and writes one JSON file per row source to a folder. Usage:

    python3 tools/bench/quiet_rerun.py --out <folder> [--max-load 2.0] [--sizes 100000,1000000]

The results go into docs/BENCHMARK.md by hand, with the machine and the load printed here. It measures the grid only."""
import argparse
import os
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--out", required=True, help="the folder the result files are written to")
    ap.add_argument("--max-load", type=float, default=2.0, help="refuse when the 1-minute load average is above this (default 2.0)")
    ap.add_argument("--sizes", default="100000,1000000")
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    for source in ("views", "columnar"):
        load = os.getloadavg()[0]
        if load > a.max_load:
            print(f"quiet_rerun: not run: the load is {load:.1f}, above {a.max_load}; run it alone on the machine", file=sys.stderr)
            return 1
        stamp = time.strftime("%Y-%m-%d %H:%M")
        print(f"quiet_rerun: {stamp}: rows={source}, load {load:.2f}, {os.cpu_count()} threads", flush=True)
        code = subprocess.run([sys.executable, str(HERE / "grid_bench.py"), "--sizes", a.sizes, "--rows", source, "--repeats", "5",
                               "--label", f"quiet {stamp} load {load:.2f}", "--out", str(out / f"grid-{source}.json")]).returncode
        if code:
            return code
        time.sleep(30)                                    # the load average settles before the next run
    return 0


if __name__ == "__main__":
    sys.exit(main())
