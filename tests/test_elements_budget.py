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
    assert len(BUNDLES) == 85, "drishti-python-element is one more (preview: <drishti-python-runner>, out of the runner's bundle); drishti-python is one more (preview: the Python-in-browser runner, on request only); 5.3.0 adds drishti-inputs-runs (job progress and run card, notice list, bulk Save bar, upload file list: a library of its own, so no page that draws a slider downloads them) and drishti-views-drag (the drag layer of the painted view, a lazy part); 5.1.0 adds drishti-sandbox (preview: generated code in a sandboxed frame, the shared node builder; the frame files ship as assets); 5.0.0 adds drishti-math and drishti-math-finance (maths in the browser for previews, and the risk previews), drishti-kits (the framework kits), drishti-inputs-more (number input, slider, masked text, tags input, accordion and wizard: a library of its own, so the inputs core does not grow) and drishti-locale-hi (Hindi, a lazy library), and removes the grid's compatibility adapter; A3b follow-up drishti-chart-map-zoom (the map's crumb, region shading and place pick, out of drishti-chart-map; a lazy part), i11 drishti-chart-map (the map panel of the painter's charts, out of the chart panels; a lazy part), i11 drishti-grid-xlsx (the plain Excel writer, out of the grid model; a lazy part), i10b canvas row 5 drishti-designer-rules (the Format pane's rules editor, a lazy part), i10b grid7 round 2 drishti-grid-words (the grid's word table, pseudo-locale and sample locales, a lazy part), i10b grid7 round 2 drishti-grid-formula (calculated columns and cell formulas, a lazy part), i10b grid6 round 2 drishti-grid-tools (find, batch bar, set filter, advanced filter and row spans, a lazy part), i10b grid7 drishti-grid-detail (master-detail panels, a lazy part), i10b grid6 drishti-grid-chrome (side bar, status panels, host menu items, overlays, tooltips, cell notes, a lazy part), i10b grid7 drishti-grid-charts (range charts and pivot charts docked beside the grid, a lazy part), i10b grid6 drishti-grid-headings (heading drag, pin zones, group well and locks, a lazy part), i10b Vyuha drishti-tree-compare (run compare) and drishti-events-agui (the AG-UI codec, reducer and turn view), both lazy parts, i10b grid slice drishti-grid-groups (sticky group rows, a lazy part), i10b live-delta drishti-linked-live (the live-delta adapter, a lazy part), i10b S3 drishti-linked-brush and -chips (split from drishti-linked, loaded only by a page that says interact), i10b drishti-linked (linked and live, headless), grid parity E07 drishti-grid-server, i9f drishti-modules (the module switcher, My modules cards, the Admin tabs, drawer and node strip, the first run), grid parity E08 drishti-grid-window, E04 drishti-grid-columnar (its kernels are in drishti-data-core), M10 drishti-views-spec, -core, -kinds, the eight parts as libraries (-shell, -pages, -overlays, -makers, -tabletools, -threads, -board, -dense) and drishti-icons, M09 drishti-graph-core, -table, drishti-data-core, -rdp, drishti-events-core, -link, -mock, -inspector, M07 drishti-maps and drishti-chart-maps, M06 drishti-chart-core, -kinds, -panels, -vega and -report, M08 drishti-tree-core, -grid, -spans, -decomposition and -sequence, M05 six drishti-inputs-* (core, dates, code, forms, filters, approval), M03 added drishti-tables, -grid-model, -grid-view, the adapter (removed in 5.0.0) and -grid-live, M04 drishti-kernel, -values, -visual, -keys, -resize and -app; each package that adds a library adds its budget in its manifest"
    assert (len(SHEETS), sum(SHEETS.values())) == (5, 23_000)   # 5.0.0 the maths preview mark (2,000)
    assert len(PARTS) == 4                 # the events worker; 5.0.0 the React and Vue kit parts; 5.3.0 the form's rows field


def test_the_index_is_generated_from_the_manifests():
    """elements/drishti_elements.json is written by the build from the drishti_library.json files; a hand edit is a stale file."""
    assert (ELEMENTS / "drishti_elements.json").read_text(encoding="utf-8") == manifest_reader.index_text(ELEMENTS)


def test_the_shell_stays_out_of_the_eager_views_bundle():
    """The Shell is a lazy part (3.7): the eager drishti-views bundle, about 160 bytes under its budget when the part was written, carries none of it."""
    eager = (ELEMENTS / "drishti-views-core" / "drishti_views_core.js").read_text(encoding="utf-8")
    assert "dsh-" not in eager and "drishti_shell" not in eager and "elements-shell" not in eager
