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

"""The Elements' performance budget (a quick file check): each library's bundle stays under its byte budget, and the style sheets of the
components under theirs. The budgets live in the manifests (elements/<library>/drishti_library.json: ``budget.js``, ``budget.css``, and each part's ``budget``), read by tools/elements/manifest.py; the history of each raise is in git. A budget is raised only with a reason in the commit; a library that grows past it is split or lazy-loaded
(drishti-core's loader), not allowed to creep. Frame time per gallery page is the browser budget of the gallery test, not here."""
import json
import sys
from pathlib import Path

import pytest

pytestmark = pytest.mark.static

ELEMENTS = Path(__file__).resolve().parent.parent / "elements"
CSS = Path(__file__).resolve().parent.parent / "css"
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools" / "elements"))
import manifest as manifest_reader  # noqa: E402

# POLICY (3.5.0): at a release, a bundle's budget = its shipped size + 2%, rounded up to 1,000. The headroom is for patch fixes only;
# a feature that needs more splits a lazy part (drishti-core's loader) instead of raising the budget.
BUDGETS = manifest_reader.budgets(ELEMENTS)
BUNDLES, SHEETS, PARTS = BUDGETS["bundles"], BUDGETS["sheets"], BUDGETS["parts"]


@pytest.mark.parametrize("library,budget", sorted(BUNDLES.items()))
def test_a_bundle_stays_under_its_budget(library, budget):
    f = ELEMENTS / library / ("drishti_" + library.split("-", 1)[1].replace("-", "_") + ".js")
    assert f.stat().st_size <= budget, f"{f.name} is {f.stat().st_size} bytes, over its budget of {budget}: split it or lazy-load the part"


@pytest.mark.parametrize("sheet,budget", sorted(SHEETS.items()))
def test_a_component_sheet_stays_under_its_budget(sheet, budget):
    assert (CSS / sheet).stat().st_size <= budget, sheet


def test_every_library_has_a_budget():
    libs = set(json.loads((ELEMENTS / "drishti_elements.json").read_text(encoding="utf-8"))["libraries"])
    assert libs == set(BUNDLES), sorted(libs ^ set(BUNDLES))


@pytest.mark.parametrize("part,budget", sorted(PARTS.items()))
def test_a_part_stays_under_its_budget(part, budget):
    assert (ELEMENTS / part).stat().st_size <= budget, part


def test_every_part_has_a_budget():
    libs = json.loads((ELEMENTS / "drishti_elements.json").read_text(encoding="utf-8"))["libraries"]
    parts = {f"{n}/{p['file']}" for n, spec in libs.items() for p in (spec.get("parts") or {}).values()}
    parts |= {c[len("elements/"):] for spec in libs.values() for p in (spec.get("parts") or {}).values() for c in p.get("css") or []}
    assert parts == set(PARTS), sorted(parts ^ set(PARTS))


def test_the_budgets_are_the_ones_the_test_dictionaries_held_at_3_6_0():
    """The move of the budgets into the manifests changed no number (M01): the sum and the count of each kind are pinned."""
    ten = {n: b for n, b in BUNDLES.items() if n in ("drishti-core", "drishti-inputs", "drishti-chart", "drishti-grid", "drishti-tree", "drishti-graph",
                                                         "drishti-designer", "drishti-data", "drishti-events", "drishti-views")}
    assert (len(ten), sum(ten.values())) == (10, 2_794_000), "the budgets of the ten libraries of 3.6.0 (i10b E5-3: drishti-views 329,000 -> 331,000 for the star button, the card hook, the card and the star menu and their words; i10b grid1 E10/E22/E29/E21: drishti-grid 645,000 -> 661,000 and drishti-data 112,000 -> 115,000 for the aggregation depth, the compound filters and relative dates, the parent-id trees and the pager's state (drishti-values 62,000 -> 66,000, drishti-grid-model 194,000 -> 200,000); i10b grid3 E38: drishti-grid 639,000 -> 645,000 for the look; i10b grid2 E12: drishti-grid 636,000 -> 639,000 for ranges II; i10b grid3 E32: drishti-grid 631,000 -> 636,000 for the sparkline kinds, markers and tooltips; i10b grid2 E14: drishti-grid 627,000 -> 631,000 and drishti-grid-model 183,000 -> 184,000 for clipboard II (cut, repeat-paste, several ranges, processors; the HTML table form is a lazy part); i10b grid3 E15/E16: drishti-core 287,000 -> 288,000 for the one CSV writer's options; drishti-grid 624,000 -> 627,000 for the export hooks and the menu item; i10b canvas S4: the designer 156,000 -> 168,000 for the yaml-write patch primitives and the canvas commands; i10b keys17: drishti-core 280,000 -> 287,000, drishti-views 321,000 -> 329,000, drishti-values 60,000 -> 62,000 and drishti-views-core 207,000 -> 212,000 for the report words; i10b grid1 E09: drishti-grid 618,000 -> 624,000 for the group footers, the wide group rows and the grand row; i10b grid slice: drishti-grid 615,000 -> 618,000 for the pinned bottom rows and the sticky rows' hooks; i10b canvas S1: the designer 150,000 -> 156,000 for the pane layout model; i10b live-delta: drishti-core 279,000 -> 280,000 for the manifest line of drishti-linked-live; i10b S1: drishti-inputs 336,000 -> 337,000 for the filter bar's coordinator option; 3.9.0: drishti-grid 610,000 -> 615,000 for the list filter of the column menu; 3.9.0: the core 270,000 -> 279,000 for the theme switch, which lives in the kernel it holds; G02: drishti-views 308,000 -> 321,000 for the streaming ops; M16: the designer, a library that kept its name, 170,000 -> 150,000 at its shipped size plus 2%; grid parity: drishti-data 78,000 -> 112,000 for the columnar kernels, the query kernels and the Arrow stream folded into data-core; M12: the tree pack, 170,000 -> 171,000, for the narrowed imports; the old names, whether packs or not; M04: the core, now a pack of six, 245,000 -> 270,000; M06: the chart, now a pack of four, 320,000 -> 324,000; M07: with the maps' two libraries and the geo helper, 340,000; M10: the views, now a pack of three, 304,000 -> 308,000)"
    assert len(BUNDLES) == 72, "i10b ELM-023 drishti-designer-graph (the designer's graph canvas, a lazy part), i10b grid2 E13 drishti-grid-fill (the fill handle, a lazy part), i10b grid2 E14 drishti-grid-clipboard (the HTML table form of copy and paste, a lazy part), i10b grid3 drishti-grid-export (the workbook and CSV export II, a lazy part), i10b grid slice drishti-grid-groups (sticky group rows, a lazy part), i10b live-delta drishti-linked-live (the live-delta adapter, a lazy part), i10b S3 drishti-linked-brush and -chips (split from drishti-linked, loaded only by a page that says interact), i10b drishti-linked (linked and live, headless), grid parity E07 drishti-grid-server, i9f drishti-modules (the module switcher, My modules cards, the Admin tabs, drawer and node strip, the first run), grid parity E08 drishti-grid-window, E04 drishti-grid-columnar (its kernels are in drishti-data-core), M10 drishti-views-spec, -core, -kinds, the eight parts as libraries (-shell, -pages, -overlays, -makers, -tabletools, -threads, -board, -dense) and drishti-icons, M09 drishti-graph-core, -table, drishti-data-core, -rdp, drishti-events-core, -link, -mock, -inspector, M07 drishti-maps and drishti-chart-maps, M06 drishti-chart-core, -kinds, -panels, -vega and -report, M08 drishti-tree-core, -grid, -spans, -decomposition and -sequence, M05 six drishti-inputs-* (core, dates, code, forms, filters, approval), M03 added drishti-tables, -grid-model, -grid-view, -grid-ag and -grid-live, M04 drishti-kernel, -values, -visual, -keys, -resize and -app; each package that adds a library adds its budget in its manifest"
    assert (len(SHEETS), sum(SHEETS.values())) == (4, 21_000)
    assert len(PARTS) == 24


def test_the_index_is_generated_from_the_manifests():
    """elements/drishti_elements.json is written by the build from the drishti_library.json files; a hand edit is a stale file."""
    assert (ELEMENTS / "drishti_elements.json").read_text(encoding="utf-8") == manifest_reader.index_text(ELEMENTS)


def test_the_shell_stays_out_of_the_eager_views_bundle():
    """The Shell is a lazy part (3.7): the eager drishti-views bundle, about 160 bytes under its budget when the part was written, carries none of it."""
    eager = (ELEMENTS / "drishti-views" / "drishti_views.js").read_text(encoding="utf-8")
    assert "dsh-" not in eager and "drishti_shell" not in eager and "elements-shell" not in eager
