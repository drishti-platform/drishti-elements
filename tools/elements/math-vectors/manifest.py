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
"""Writes tests/elements/math-vectors/MANIFEST.json: the SHA-256 of every vector file, which tests/elements/math-vectors.test.mjs recomputes.

Run it after DrishtiMathVectors.java (or a sibling generator) rewrote the vectors:   python3 tools/elements/math-vectors/manifest.py
A vector file edited by hand no longer matches its line here, and the test says so.
"""
import hashlib
import json
from pathlib import Path

DIR = Path(__file__).resolve().parents[3] / "tests" / "elements" / "math-vectors"


def main():
    paths = sorted(DIR.glob("*.json")) + sorted((DIR / "callbacks").glob("*.json"))
    files = {p.relative_to(DIR).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest() for p in paths if p.name != "MANIFEST.json"}
    body = {"about": "SHA-256 of each vector file as its generator wrote it (tools/elements/math-vectors)", "files": files}
    (DIR / "MANIFEST.json").write_text(json.dumps(body, indent=2) + "\n", encoding="utf-8")
    print(f"MANIFEST.json: {len(files)} files")


if __name__ == "__main__":
    main()
