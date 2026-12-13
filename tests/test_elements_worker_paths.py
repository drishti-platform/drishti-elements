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

"""The shared hub's worker (drishti_events-worker.js) loads the kernel files by path from its own address (the 4.0.0 stuck-Connecting fix): every path its
importScripts prologue names must exist beside it, in the order the library needs them, and the bundle it ends with is the library's own. A file moved
out of a library, or a part split from it, that this list does not follow leaves the hub page "Connecting" for good."""
import json
import re
from pathlib import Path

import pytest

pytestmark = pytest.mark.static

ELEMENTS = Path(__file__).resolve().parent.parent / "elements"
WORKER = ELEMENTS / "drishti-events-link" / "drishti_events-worker.js"


def test_the_workers_import_list_names_files_that_exist():
    text = WORKER.read_text(encoding="utf-8")
    m = re.search(r"importScripts\.apply\(null, (\[[^\]]*\])\.map", text)
    assert m, "the worker has no importScripts prologue"
    paths = json.loads(m.group(1))
    assert paths[-1] == "drishti_events_link.js", "the library's own bundle comes last"
    for p in paths:
        assert (WORKER.parent / p).resolve().is_file(), f"the worker imports {p}, which is not beside it"


def test_the_workers_import_list_is_the_libraries_requirements():
    spec = json.loads((ELEMENTS / "drishti-events-link" / "drishti_library.json").read_text(encoding="utf-8"))
    text = WORKER.read_text(encoding="utf-8")
    names = [Path(p).name for p in json.loads(re.search(r"importScripts\.apply\(null, (\[[^\]]*\])\.map", text).group(1))]
    want = ["drishti_" + r.split("-", 1)[1].replace("-", "_") + ".js" for r in spec["requires"]] + ["drishti_events_link.js"]
    assert names == want
