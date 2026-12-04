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
components under theirs. A budget is raised only with a reason in the commit; a library that grows past it is split or lazy-loaded
(drishti-core's loader), not allowed to creep. Frame time per gallery page is the browser budget of the gallery test, not here."""
from pathlib import Path

import pytest

pytestmark = pytest.mark.static

ELEMENTS = Path(__file__).resolve().parent.parent / "elements"
CSS = Path(__file__).resolve().parent.parent / "css"
# POLICY (3.5.0): at a release, a bundle's budget = its shipped size + 2%, rounded up to 1,000. The headroom is for patch fixes only;
# a feature that needs more splits a lazy part (drishti-core's loader) instead of raising the budget.
# bytes; about 15% over the size when written (2026-11-16); raised the same day for the chart (more kinds, the world regions) and data (worker, feed monitor);
# inputs raised to 320,000 for the guarded action and the named submit actions (311,290 with them; 3.4.0); 310,000 before, for the studio widgets (split pane, tabs, navigator list, column mapping: 295,747 with them);
# tree raised to 170,000 for the spans component (161,545 with it; 145,000 before);
# core raised to 240,000 for the key registry, command line, application shell, as-of control, route state and figure tile (3.4.0); 200,000 before
# core raised to 200,000 for the restricted value, the mask chip and the notice slot (3.4.0); 190,000 before
# core raised to 190,000 (185,217 with the aggregation engine and the shared helpers folded in from the grid, views, chart and others; the other bundles shrank);
# the chart again for the generic kinds (segmented scatter, matrix, lollipop, 3D trace, heatmap tracks)
BUNDLES = {"drishti-core": 243_000, "drishti-inputs": 336_000,   # 3.5 (S0, once): inputs 320,000 -> 330,000 (editor modes, mask chip, notices)
            "drishti-grid": 610_000, "drishti-tree": 170_000, "drishti-designer": 170_000,
           "drishti-data": 78_000,   # data raised to 70,000 for the protocol checks of 3.4 (allow-list, capabilities, welcome, reasons; 66,927 with them; 64,000 before)
            "drishti-chart": 320_000, "drishti-graph": 180_000,   # 3.5 (S0, once): graph 165,000 -> 180,000 (edge types, diff, layout worker, sample/around)
           "drishti-views": 304_000,   # 3.6 contract 1.5 part B: 301,861 shipped (overlays, answer, fields and menu are the lazy overlays part); 3.6 parity rows 1-24: 303,254 shipped (297,097 before 3.6); the dataset, flow, pivot, drill, chart chrome, compute strip, phone glance, funnel menu and their words are in the lazy makers part (the parity rows added 316,503 before that)
            # before 3.6:   # 3.5 V8: select: multi + bulk actions (checkbox column, bulk bar, selection, 317,928 with them); 312,000 before; 3.5 (S0, once): views 300,000 -> 312,000 (kinds spans/sequence/thread/board painters, rdp datasets, mask chip); data 70,000 -> 76,000 (graph reads on rdpSource)
             # drishti-views: the dense screens added (layout.density, layout.large, the place hints present, draw and rows: drishti_views-drawn.js, drishti_views-present.js; 3.5.0 line, about 19,000 more); 288,000 before: 277,948 with the inert renderer, the historical state and the panel notices (3.4.0), plus about 3%; 276,000 before: 263,045 with the controls drawn by the painter (drishti_views-controls.js, 3.3.2), plus about 5%; 255,000 before: 243,056 with the table tools (column funnels, Chart any table), the host's sheets and the engine loading (3.2.1), plus about 5%; 232,000 before: 225,026 with the form panel, the actions and the control change (forms.js), 210,615 before; 210,615 with contract 1.2 (state, effects, marks that fire; the live kind, bullet, the series legend, the point event; was 182,651 with 1.1), plus about 5%
           "drishti-events": 203_000}  # drishti-events: 190,414 when 3.0.0 was made ready, plus about 5% (the design's 110,000 assumed far
#                                     less JSDoc and no shared hub, metrics, recorder or badge; a part of its own is the way to grow further)
SHEETS = {"drishti_states.css": 6_000, "drishti_command-palette.css": 5_000, "drishti_dock.css": 5_000, "drishti_chips.css": 5_000}


@pytest.mark.parametrize("library,budget", sorted(BUNDLES.items()))
def test_a_bundle_stays_under_its_budget(library, budget):
    f = ELEMENTS / library / ("drishti_" + library.split("-", 1)[1] + ".js")
    assert f.stat().st_size <= budget, f"{f.name} is {f.stat().st_size} bytes, over its budget of {budget}: split it or lazy-load the part"


@pytest.mark.parametrize("sheet,budget", sorted(SHEETS.items()))
def test_a_component_sheet_stays_under_its_budget(sheet, budget):
    assert (CSS / sheet).stat().st_size <= budget, sheet


def test_every_library_has_a_budget():
    import json
    libs = set(json.loads((ELEMENTS / "drishti_elements.json").read_text(encoding="utf-8"))["libraries"])
    assert libs == set(BUNDLES), sorted(libs ^ set(BUNDLES))


# a library's parts (files beside its bundle, loaded only when needed) and their sheets: bytes
# (each its size when 3.0.0 was made ready, plus about 5%)
PARTS = {"drishti-events/drishti_events-worker.js": 2_500, "drishti-events/drishti_events-mock.js": 22_500,
         "drishti-events/drishti_events-inspector.js": 18_300, "drishti-events/drishti_events-inspector.css": 3_600,
         "drishti-chart/drishti_chart-geohelper.js": 14_400,   # the geo part (the map helper of view map panels): 13,627 when written, plus about 5%
         "drishti-chart/drishti_chart-report.js": 70_000,
         # 3.5 (S0, once): the four lazy parts and their sheets (budgets are never raised by a lane; ask the lead)
         "drishti-tree/drishti_tree-sequence.js": 60_000, "drishti-views/drishti_views-threads.js": 40_000,
         "drishti-views/drishti_views-board.js": 36_000, "drishti-inputs/drishti_inputs-approval.js": 36_000,
         "drishti-tree/drishti_tree-sequence.css": 6_500, "drishti-views/drishti_views-threads.css": 6_000,
         "drishti-views/drishti_views-board.css": 6_000, "drishti-inputs/drishti_inputs-approval.css": 6_000,
         "drishti-views/drishti_views-makers.js": 59_000,
         "drishti-views/drishti_views-dense.js": 7_600,   # 3.6: the dense part (a table drawn as tiles, a line or chips; moved out of the eager bundle): 7,214 when written, plus about 5%
         "drishti-views/drishti_views-tabletools.js": 10_200,   # 3.6 (lane i9d R3): the table tools part (the tree grid and org chart of a table with children, the column menu): 9,678 when written, plus about 5%
         "drishti-views/drishti_views-pages.js": 28_000,   # 3.6 (contract 1.5 painter, part A): the pages part (group, prose, image, alert, row actions; the icons moved to the icons part): 18,280 now (26,475 with the 89 hand-drawn icons), budget kept
         "drishti-views/drishti_views-icons.js": 190_000,   # 3.6 (one icon library): the icons part (the table and the outlines of 237 Bootstrap Icons on a 16 grid): 181,930 when written, plus about 4%; it loads only when something draws an icon
         "drishti-views/drishti_views-overlays.js": 28_000,   # 3.6 (contract 1.5 painter, part B): the overlays part (dialogs and drawers, the form answer, the new fields, the menu): 26,498 when written, plus about 5%
         "drishti-views/drishti_views-overlays.css": 5_600,   # 5,353 when written, plus about 5%
         "drishti-views/drishti_views-shell.js": 48_500,   # 3.7 (lane E4): the shell part (the page chrome from a host's shell model: the bars, the menus, the tools, the tabs, the rail, the page's head, the footer, the modes): 45,975 when written, plus about 5%
         "drishti-views/drishti_views-shell.css": 25_700,  # 24,447 when written, plus about 5%
         "drishti-views/drishti_views-pages.css": 5_500}   # 5,121 when written, plus about 5%   # 3.6: the makers part (dataset, flow, pivot, drill, chart chrome, states, funnel menu, words): 57,690 (+2%; 29,896 before the parity rows moved here)   # the report part (a report page's charts, moved in from Drishti's BI): 66,198 when written, plus about 5%


@pytest.mark.parametrize("part,budget", sorted(PARTS.items()))
def test_a_part_stays_under_its_budget(part, budget):
    assert (ELEMENTS / part).stat().st_size <= budget, part


def test_every_part_has_a_budget():
    import json
    libs = json.loads((ELEMENTS / "drishti_elements.json").read_text(encoding="utf-8"))["libraries"]
    parts = {f"{n}/{p['file']}" for n, spec in libs.items() for p in (spec.get("parts") or {}).values()}
    parts |= {c[len("elements/"):] for spec in libs.values() for p in (spec.get("parts") or {}).values() for c in p.get("css") or []}
    assert parts == set(PARTS), sorted(parts ^ set(PARTS))


def test_the_shell_stays_out_of_the_eager_views_bundle():
    """The Shell is a lazy part (3.7): the eager drishti-views bundle, about 160 bytes under its budget when the part was written, carries none of it."""
    eager = (ELEMENTS / "drishti-views" / "drishti_views.js").read_text(encoding="utf-8")
    assert "dsh-" not in eager and "drishti_shell" not in eager and "elements-shell" not in eager
