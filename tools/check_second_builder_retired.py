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
"""The second chart builder: which DataChart types are NOT drawn through the one option builder (the report part's reportOption).

    python3 tools/check_second_builder_retired.py              the shrink-only guard: fails when the list grows past KNOWN (a new way to draw a chart panel)
    python3 tools/check_second_builder_retired.py --pre-drill  the pre-drill check of the i10b drill: fails while the list is not empty
    (a host's pre-drill check, such as Rupaka's check_old_builder_retired.py, runs this with --pre-drill and fails with it)

The list is computed, never written by hand: the chart types of the pinned ViewModel schema (DataChart.type) that PANEL_REPORT_TYPES of
elements/drishti-chart-report/src/drishti_chart-report-panel.js does not hold, and `heatmap` without `by` when viaReport sends it to drishti-chart's own kind.
KNOWN is the list at the time the guard was written; it only shrinks (the second builder folds into the one, lane P4). Exit 0 pass, 1 fail."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

HOME = Path(__file__).resolve().parent.parent
SCHEMA = HOME / "elements/drishti-views-spec/spec/drishti_viewmodel.schema.json"
PANEL = HOME / "elements/drishti-chart-report/src/drishti_chart-report-panel.js"
KNOWN = ["histogram", "scatter", "heatmap without by"]


def not_through_one_builder() -> list[str]:
    types = json.loads(SCHEMA.read_text(encoding="utf-8"))["$defs"]["DataChart"]["properties"]["type"]["enum"]
    text = PANEL.read_text(encoding="utf-8")
    drawn = re.findall(r"'([a-z]+)'", re.search(r"PANEL_REPORT_TYPES\s*=\s*Object\.freeze\(\[(.*?)\]\)", text, re.S).group(1))
    out = [t for t in types if t not in drawn]
    if re.search(r"t\s*!==\s*'heatmap'\s*\|\|\s*!!d\.by", text):
        out.append("heatmap without by")
    return out


def main(argv: list[str]) -> int:
    left = not_through_one_builder()
    grown = [t for t in left if t not in KNOWN]
    if grown:
        print(f"FAIL: chart types newly drawn outside the one option builder: {', '.join(grown)} (the list only shrinks)")
        return 1
    if "--pre-drill" in argv and left:
        print(f"FAIL: {len(left)} chart type(s) still drawn outside the one option builder: {', '.join(left)}")
        return 1
    print("OK: " + (f"still outside the one builder: {', '.join(left)}" if left else "every chart type is drawn through the one option builder"))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
