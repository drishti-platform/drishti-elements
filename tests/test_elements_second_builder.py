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
"""The second chart builder only shrinks: the chart types not drawn through the one option builder never grow past the known list
(tools/check_second_builder_retired.py; its --pre-drill mode is the i10b drill's check and refuses a non-empty list)."""
import subprocess
import sys

import pytest

from conftest import ROOT

pytestmark = pytest.mark.static


def test_the_list_of_chart_types_outside_the_one_builder_only_shrinks():
    r = subprocess.run([sys.executable, str(ROOT / "tools/check_second_builder_retired.py")], capture_output=True, text=True)
    assert r.returncode == 0, r.stdout + r.stderr
