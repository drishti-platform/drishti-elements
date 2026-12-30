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
"""The one Pyodide installer against what Drishti's Calc needs of it (PY-2, Elements 5.2): tools/calcruntime.py will call
tools/elements/python_runtime.py with profile ``calc``. A folder Calc's installer already filled must be taken as installed (no new
download), and the profile must hold Calc's packages. The unpacking itself: test_elements_python.py, on a made-up archive."""
import importlib.util
from pathlib import Path

import pytest

pytestmark = pytest.mark.static

ROOT = Path(__file__).resolve().parents[1]
CALC_PACKAGES = ("numpy", "pandas", "scipy", "statsmodels", "matplotlib")   # Drishti's tools/calcruntime.py, PACKAGES


def _installer():
    spec = importlib.util.spec_from_file_location("python_runtime", ROOT / "tools" / "elements" / "python_runtime.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_the_calc_profile_is_calcs_packages():
    assert _installer().PROFILES["calc"] == CALC_PACKAGES


def test_a_folder_calcs_installer_filled_is_left_as_it_is(tmp_path):
    R = _installer()
    dest = tmp_path / "pyodide"
    dest.mkdir()
    # the stamp exactly as calcruntime.py writes it: no profile line
    (dest / R.STAMP).write_text(f"version={R.VERSION}\nsha256={R.SHA256}\npackages={' '.join(CALC_PACKAGES)}\nsource={R.URL}\n"
                                "installed=2026-12-29T00:00:00Z\n", encoding="utf-8")
    said = []
    missing = tmp_path / "no-archive"
    assert R.install(dest, "calc", tarball=missing, say=lambda *a, **k: said.append(" ".join(map(str, a)))) == 0
    assert "already installed" in said[-1] and R.installed(dest, "maths")
    assert [p.name for p in dest.iterdir()] == [R.STAMP]
