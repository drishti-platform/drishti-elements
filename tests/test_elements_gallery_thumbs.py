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

"""The gallery's thumbnails are current (no browser): every demo and showcase has its picture, taken from the source it has now. A red here
says which to take again: python3 tools/docs/gallery_thumbs.py --write (a browser run)."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools" / "docs"))
import gallery_thumbs  # noqa: E402


def test_every_demo_and_showcase_has_a_current_thumbnail():
    problems = gallery_thumbs.check()
    assert problems == [], "\n".join(problems[:40]) + ("\n…" if len(problems) > 40 else "")


def test_the_check_names_a_missing_a_stale_and_an_orphan_picture(tmp_path, monkeypatch):
    monkeypatch.setattr(gallery_thumbs, "fingerprints", lambda root=None: {"a": "1", "b": "2", "c": "3"})
    monkeypatch.setattr(gallery_thumbs, "recorded", lambda root=None: {"b": "old", "c": "3", "z": "9"})
    (tmp_path / gallery_thumbs.THUMBS).mkdir(parents=True)
    for n in ("b", "c", "z"):
        (tmp_path / gallery_thumbs.THUMBS / f"{n}.jpg").write_bytes(b"x")
    assert gallery_thumbs.check(tmp_path) == ["missing: a", "stale: b (its source changed since the picture was taken)", "orphan: z (no demo or showcase of that name)"]
