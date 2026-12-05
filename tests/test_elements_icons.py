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

"""The icon data of drishti-views' icons part (a quick file check): the generated data file is what tools/icons/build_icons.py writes; the table is a verbatim copy of
Drishti Rachana's one table (spec/1/icons.yaml, and with DRISHTI_RACHANA set the two repositories' copies, rachana.lang.json included, are the same); the first 89
names still draw; every id the table or the extras name is in the vendored Bootstrap Icons font."""
import importlib.util
import json
import os
import re
from pathlib import Path

import pytest

pytestmark = pytest.mark.static

HOME = Path(__file__).resolve().parent.parent
SUPPORT = json.loads((HOME / "tests" / "support" / "rachana_icons.json").read_text(encoding="utf-8"))


def _tool():
    spec = importlib.util.spec_from_file_location("build_icons", HOME / "tools" / "icons" / "build_icons.py")
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def _data():
    text = (HOME / "elements" / "drishti-icons" / "src" / "drishti_icons-data.js").read_text(encoding="utf-8")
    ids = dict(re.findall(r"^  '([a-z0-9-]+)': '([a-z0-9-]+)'(?:,|$)", text.split("export const PATHS")[0], re.M))
    paths = dict(re.findall(r"^  '([a-z0-9-]+)': '([^']+)'", text.split("export const PATHS")[1], re.M))
    return ids, paths


def test_the_generated_data_is_what_the_tool_writes():
    assert _tool().render() == (HOME / "elements" / "drishti-icons" / "src" / "drishti_icons-data.js").read_text(encoding="utf-8"), "run python3 tools/icons/build_icons.py"


def test_the_table_is_the_support_pin_and_has_the_first_89_names_and_no_duplicates():
    pairs = _tool().read_table()
    assert len({k for k, _ in pairs}) == len(pairs)
    assert dict(pairs) == SUPPORT["table"] and sorted(dict(pairs)) == SUPPORT["icons"]
    assert len(SUPPORT["legacy"]) == 89 and set(SUPPORT["legacy"]) <= set(SUPPORT["icons"])
    assert 150 <= len(pairs) <= 220


def test_every_name_and_extra_id_has_path_data_and_the_rest_of_the_data_is_theirs():
    ids, paths = _data()
    t = _tool()
    table = dict(t.read_table())
    assert ids == table
    assert set(paths) == set(table.values()) | set(t.read_extra())
    assert all(re.fullmatch(r"[MmLlHhVvQqZz0-9. -]+", d) and d.startswith("M") and d.endswith("z") for d in paths.values())


def test_rachanas_own_table_and_lang_file_are_the_same_as_elements_copy():
    home = os.environ.get("DRISHTI_RACHANA")
    if not home or not (Path(home) / "spec" / "1" / "icons.yaml").is_file():
        pytest.skip("DRISHTI_RACHANA names no checkout with spec/1/icons.yaml")
    theirs = Path(home) / "spec" / "1"
    assert (theirs / "icons.yaml").read_text(encoding="utf-8") == (HOME / "tools" / "icons" / "rachana-icons.yaml").read_text(encoding="utf-8"), \
        "copy Rachana's spec/1/icons.yaml to tools/icons/rachana-icons.yaml and run tools/icons/build_icons.py"
    lang = json.loads((theirs / "rachana.lang.json").read_text(encoding="utf-8"))
    assert lang["icons"] == SUPPORT["icons"] and lang["iconIds"] == SUPPORT["table"]


def test_the_vendored_font_is_listed_with_its_licence():
    vend = (HOME / "vendor" / "VENDOR.md").read_text(encoding="utf-8")
    assert "Bootstrap Icons" in vend and (HOME / "vendor" / "bootstrap-icons" / "LICENSE").read_text(encoding="utf-8").startswith("The MIT License")
