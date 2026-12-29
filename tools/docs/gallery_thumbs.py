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

"""The thumbnails of the gallery's landing page: a picture of every demo and showcase, taken in a browser, never drawn by hand.

``--check`` (fast, no browser; a gate line and tests/test_elements_gallery_thumbs.py run it): every demo and showcase has its picture in
gallery/thumbs/ and the index (gallery/drishti_gallery-thumbs.js) holds the fingerprint of the source it was taken from; a demo changed
since is named as stale, a picture of nothing is named as an orphan. ``--write``: takes the pictures again, in the browser runner
(tests/test_elements_gallery_thumbs_browser.py with DRISHTI_GALLERY_THUMBS=write, through the lane's heavy-job runner), then writes the index.
The fingerprint of a demo is that of its JSON from tools/docs/gallery_demos.mjs (its examples and their code); of a showcase, its file and the
fingerprints of the examples it names."""
from __future__ import annotations

import hashlib
import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
THUMBS = "gallery/thumbs"
INDEX = "gallery/drishti_gallery-thumbs.js"
SIZE = (320, 200)                 # the card's picture, CSS pixels (16:10)
SHOT = (960, 600)                 # the part of the stage it is taken from, scaled down three times


def demos(root: Path = ROOT) -> list[dict]:
    out = subprocess.run(["node", str(root / "tools" / "docs" / "gallery_demos.mjs"), str(root)], check=True, capture_output=True, text=True).stdout
    return json.loads(out)


def showcases(root: Path = ROOT, listed: list[dict] | None = None) -> dict[str, dict]:
    """Showcase id -> {file text, the example ids it names} (read from the files, no page): those of the index, then the demos tagged
    'showcase' (one example each, no file), as the showcase page lists them."""
    out = {}
    index = (root / "gallery" / "showcase" / "drishti_showcase-index.js").read_text(encoding="utf-8")
    for sid in re.findall(r"\{ id: '([a-z0-9-]+)'", index):
        f = root / "gallery" / "showcase" / f"drishti_showcase-{sid}.js"
        text = f.read_text(encoding="utf-8") if f.is_file() else ""
        out[sid] = {"text": text, "examples": re.findall(r"example: '([a-z0-9-]+)'", text)}
    for d in (listed if listed is not None else demos(root)):
        if "showcase" in (d.get("tags") or []) and d["id"] not in out and d["examples"]:
            out[d["id"]] = {"text": "", "examples": [d["examples"][0]["id"]]}
    return out


def fingerprints(root: Path = ROOT) -> dict[str, str]:
    """Picture name -> the fingerprint of the source it shows (demo id, or showcase-<id>)."""
    out, by_example = {}, {}
    listed = demos(root)
    for d in listed:
        fp = hashlib.sha256(json.dumps(d, sort_keys=True).encode()).hexdigest()[:16]
        out[d["id"]] = fp
        for e in d["examples"]:
            by_example[e["id"]] = fp
    for sid, s in showcases(root, listed).items():
        parts = [s["text"]] + [by_example.get(e, "?") for e in s["examples"]]
        out["showcase-" + sid] = hashlib.sha256("\n".join(parts).encode()).hexdigest()[:16]
    return out


def recorded(root: Path = ROOT) -> dict[str, str]:
    text = (root / INDEX).read_text(encoding="utf-8")
    m = re.search(r"GAL\.thumbs = (\{.*?\});", text, re.S)
    return json.loads(m.group(1)) if m else {}


def check(root: Path = ROOT) -> list[str]:
    """What is wrong with the pictures: missing, stale (the source changed since), orphan (no such demo). Empty when all is current."""
    want, have = fingerprints(root), recorded(root)
    files = {p.stem for p in (root / THUMBS).glob("*.jpg")} if (root / THUMBS).is_dir() else set()
    problems = []
    for name, fp in sorted(want.items()):
        if name not in files or name not in have:
            problems.append(f"missing: {name}")
        elif have[name] != fp:
            problems.append(f"stale: {name} (its source changed since the picture was taken)")
    problems += [f"orphan: {n} (no demo or showcase of that name)" for n in sorted((files | set(have)) - set(want))]
    return problems


def write_index(taken: dict[str, str], root: Path = ROOT) -> None:
    """Writes the index of the pictures taken (name -> fingerprint), keeping the header of the file."""
    path = root / INDEX
    text = path.read_text(encoding="utf-8")
    body = json.dumps(dict(sorted(taken.items())), indent=None, separators=(", ", ": "))
    body = body.replace(", \"", ",\n    \"") if len(body) > 120 else body
    path.write_text(re.sub(r"GAL\.thumbs = \{.*?\};", lambda m: "GAL.thumbs = " + body + ";", text, flags=re.S), encoding="utf-8")


def main(argv: list[str]) -> int:
    if "--write" in argv:
        env = dict(os.environ, DRISHTI_GALLERY_THUMBS="write")
        py = os.environ.get("DRISHTI_PYTHON", sys.executable)
        return subprocess.call([py, "-m", "pytest", "-q", str(ROOT / "tests" / "test_elements_gallery_thumbs_browser.py")], env=env, cwd=ROOT)
    problems = check()
    for p in problems:
        print(p)
    if problems:
        print(f"{len(problems)} thumbnails to take again: python3 tools/docs/gallery_thumbs.py --write (a browser run)")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
