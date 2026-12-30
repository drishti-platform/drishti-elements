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


"""Every page of Elements draws as it did in 3.6.0 (tools/elements/census.py, tests/baseline_v3_6_0/census/, one file per gallery demo and harness page): each gallery demo in the
playground and in every tab of the documentation, and every mode of every harness page, compared by the signature of its DOM, its computed
styles and its boxes (see the tool's description for what is read and what is masked, and why).

The census is split over the workers: the harness pages by library, the gallery's demos in eight slices. The static tests show that the
record covers the pages that exist, and the stability test draws a group twice and shows the two runs agree (the record is only worth
having if it does)."""
import json
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools" / "elements"))
import census  # noqa: E402

RECORD = census.BASELINE
SLICES = 8


def recorded() -> dict:
    return census.load_record(RECORD)


def slice_of(demos: list[str], i: int) -> list[str]:
    return demos[i::SLICES]


@pytest.mark.static
def test_the_record_holds_every_harness_page():
    rec = recorded()
    missing = [p for p in census.pages() if p not in rec]
    assert not missing, f"not in the record: {missing}"
    assert len(census.pages()) >= 70


@pytest.mark.static
def test_the_record_holds_every_gallery_demo_in_every_tab():
    rec = recorded()
    demos = rec["__demos__"]
    assert len(demos) >= 90
    gone = [f"gallery:{d}:{w}" for d in demos for w in ["playground"] + [f"docs:{t}" for t in census.DOC_TABS]
            if f"gallery:{d}:{w}" not in rec and not census.left_out(f"gallery:{d}:{w}")]
    assert not gone, gone[:10]
    assert not [k for k, v in rec.items() if k != "__demos__" and "error" in v], "a page that could not be read was recorded"


@pytest.mark.static
def test_every_harness_page_the_census_draws_is_a_file_of_the_tree():
    for pid, address, _, _ in census.harness_pages():
        assert (ROOT / address.split("?")[0].lstrip("/")).is_file(), pid


@pytest.mark.static
def test_the_masks_are_the_documented_list():
    assert all(m[3] for m in census.MASKS), "every mask says why"
    assert len(census.MASKS) == 11, "a new mask is a decision (M06: the generated Node test count of a demo; S14: the figures of the Connection example's live grid; 5.1: the datasets page's last announcement): add it here with its reason in tools/elements/census.py"


@pytest.mark.static
def test_what_is_left_out_says_why_and_is_few():
    assert all(why for why in census.LEFT_OUT.values())
    assert len(census.LEFT_OUT) <= 12, "a page left out is a page no longer proved: the list only shrinks"
    assert census.left_out("gallery:events-ticker:docs:a11y") and not census.left_out("gallery:grid:playground")


@pytest.mark.static
def test_a_difference_is_reported_in_words():
    then = {"harness:x:y": {"nodes": 3, "dom": "a", "style": "b", "box": "c", "tags": {"div": 2, "span": 1}, "classes": {"k": 1}}}
    now = {"harness:x:y": {"nodes": 4, "dom": "a2", "style": "b", "box": "c", "tags": {"div": 3, "span": 1}, "classes": {"k": 1}}}
    got = census.compare(then, now)
    assert len(got) == 1 and "dom differ" in got[0] and "nodes 3 -> 4" in got[0] and "'div': (2, 3)" in got[0], got
    assert census.compare(then, {}) == ["harness:x:y: not drawn"]
    assert census.compare(then, then) == []


@pytest.mark.chromium_only(reason="the census record is a Chromium measurement: style and boxes differ by engine")
@pytest.mark.spread
@pytest.mark.parametrize("library", ["chart", "designer", "events", "graph", "grid", "inputs", "tree", "views"])
def test_every_harness_page_of_the_library_draws_as_in_3_6_0(browsers, library):
    only = f"harness:{library}:"
    got = browsers.run(census.census(browsers, ROOT, only, demos=[]), timeout=900)
    problems = census.compare(recorded(), got, only)
    assert not problems, "\n".join(problems[:20])
    assert sum(1 for k in got if k.startswith(only)) == sum(1 for p in census.pages() if p.startswith(only))


@pytest.mark.chromium_only(reason="the census record is a Chromium measurement: style and boxes differ by engine")
@pytest.mark.spread
@pytest.mark.parametrize("part", range(SLICES))
def test_the_gallery_demos_draw_as_in_3_6_0(browsers, part):
    rec = recorded()
    demos = slice_of(rec["__demos__"], part)
    got = browsers.run(census.census(browsers, ROOT, "gallery", demos=demos), timeout=1500)
    then = {k: v for k, v in rec.items() if k == "__demos__" or any(k.startswith(f"gallery:{d}:") for d in demos)}
    problems = census.compare(then, {**got, "__demos__": rec["__demos__"]}, "gallery")
    assert not problems, "\n".join(problems[:20])
    assert len([k for k in got if k.startswith("gallery:")]) >= len([d for d in demos if not census.left_out(f"gallery:{d}:")]) * 6


@pytest.mark.spread
def test_the_census_is_stable_two_runs_agree(browsers):
    first = browsers.run(census.census(browsers, ROOT, "harness:chart:", demos=[]), timeout=600)
    second = browsers.run(census.census(browsers, ROOT, "harness:chart:", demos=[]), timeout=600)
    assert first == second
