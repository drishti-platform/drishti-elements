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
"""Writes every library's TypeScript declarations into a folder, as the release tree has them (dist.library_declarations), and beside them
pkg/<name>.d.ts re-exporting each, so a compiler maps @drishti/elements/* onto them: the kits' declarations test compiles against the libraries'
own types without building the tree.

    python3 tests/support/drishti_kits_declarations.py OUT"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "elements"))
import dist  # noqa: E402


def main(out: Path) -> int:
    train = dist.Train()
    for lib in train.libs:
        for rel, body in dist.library_declarations(train, lib).items():
            (out / rel).parent.mkdir(parents=True, exist_ok=True)
            (out / rel).write_bytes(body)
        (out / "pkg").mkdir(parents=True, exist_ok=True)
        (out / "pkg" / f"{dist.short(lib)}.d.ts").write_text(f"export * from '../elements/{lib}/drishti-{dist.short(lib)}';\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1])))
