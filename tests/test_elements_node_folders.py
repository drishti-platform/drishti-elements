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
"""The guards of Drishti Elements: the generic libraries hold no domain vocabulary in their code, nothing is loaded from a CDN, and the
hand-written sources of the libraries keep one implementation of each thing (no second ECharts call, no second number formatter)."""
"""Every Node test runs in a gate (S15 review 5.2): a library's own tests (``elements/<library>/test/*.test.mjs``, the sandbox's builder,
vocabulary hash, host and renderer tests) are named by every command that runs the Node tests, beside ``tests/elements``."""
from pathlib import Path

import pytest
import yaml

from conftest import ROOT

pytestmark = pytest.mark.static   # a quick file check: the gate runs it

LIB_TESTS = "elements/*/test"


def test_some_library_has_node_tests_of_its_own():
    assert sorted(Path(ROOT).glob("elements/*/test/*.test.mjs")), "no library has tests of its own: drop this guard with the pattern"


def test_every_node_test_command_names_the_library_tests():
    gates = yaml.safe_load((ROOT / "tools" / "gates.yaml").read_text(encoding="utf-8"))
    cmds = [step["run"] for leg in gates.values() if isinstance(leg, list) for step in leg
            if isinstance(step, dict) and "node_tests.mjs" in str(step.get("run", ""))]
    assert len(cmds) >= 2, cmds
    for c in cmds:
        assert LIB_TESTS in c.split(), f"tools/gates.yaml: '{c}' does not run {LIB_TESTS}"
    assert f'"{LIB_TESTS}"' in (ROOT / "tools" / "run_tests.py").read_text(encoding="utf-8"), "tools/run_tests.py"
    assert f"<argument>{LIB_TESTS}</argument>" in (ROOT / "pom.xml").read_text(encoding="utf-8"), "pom.xml"
