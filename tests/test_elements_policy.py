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
"""The upgrade promise is in the tree (5.0.0): every library says its stability tier, and the policy and security pages say what they must."""
import sys
from pathlib import Path

import pytest

pytestmark = pytest.mark.static

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools" / "elements"))
import manifest as manifest_reader  # noqa: E402

LIBRARIES = manifest_reader.raw_libraries(ROOT / "elements")


@pytest.mark.parametrize("library", sorted(LIBRARIES))
def test_a_library_says_its_stability_tier(library):
    assert LIBRARIES[library].get("stability") in manifest_reader.STABILITY


def test_the_policy_says_the_tiers_the_promise_and_the_browsers():
    text = " ".join((ROOT / "docs" / "POLICY.md").read_text(encoding="utf-8").split())
    for words in [*(f"`{t}`" for t in manifest_reader.STABILITY), "At most one major release a year", "two minor releases",
                  "gets fixes for 12 months", "tested on Chromium", "Firefox and Safari are tested from 5.1"]:
        assert words in text, words


def test_the_security_page_reports_privately_to_a_role_and_says_how_engines_are_updated():
    text = (ROOT / "SECURITY.md").read_text(encoding="utf-8")
    assert "[SECURITY CONTACT]" in text or "security@" in text
    reporting = text.split("## Reporting a problem")[1]
    assert "gmail" not in reporting and "## Vendored engines" in text


#: The stable tier's gate (docs/POLICY.md): a library made stable in 5.0.0 has its browser, accessibility (axe), right-to-left and phone tests,
#: each named here as file::test; the drill's browser runs must have them green. A library that becomes stable without an entry, or an entry
#: whose test is gone, fails here.
STABLE_GATE = {
    "drishti-inputs-more": {
        "browser": "tests/test_elements_inputs_more_browser.py::test_the_slider_and_the_range_by_keys_and_pointer_never_cross",
        "axe": "tests/test_elements_a11y_browser.py::test_every_playground_demo_passes_axe",
        "rtl": "tests/test_elements_inputs_more_browser.py::test_the_more_controls_mirror_right_to_left",
        "phone": "tests/test_elements_inputs_more_browser.py::test_the_more_controls_fit_a_phone",
    },
    "drishti-kits": {
        "browser": "tests/test_elements_kits_browser.py::test_the_one_binding_drives_real_elements_picked_by_keyboard_updated_and_released",
        "axe": "tests/test_elements_kits_browser.py::test_the_bound_page_passes_axe",
        "rtl": "tests/test_elements_kits_browser.py::test_the_bound_page_mirrors_right_to_left",
        "phone": "tests/test_elements_kits_browser.py::test_the_bound_page_fits_a_phone",
    },
}
GATE_KINDS = ("browser", "axe", "rtl", "phone")


def test_a_library_made_stable_in_5_has_its_browser_axe_rtl_and_phone_tests():
    made = sorted(n for n, s in LIBRARIES.items() if s.get("stability") == "stable" and s.get("since") == "5.0.0")
    assert not [n for n in made if n not in STABLE_GATE], "a library made stable needs its browser, axe, right-to-left and phone tests in STABLE_GATE"
    missing = []
    for lib in made:
        assert sorted(STABLE_GATE[lib]) == sorted(GATE_KINDS), lib
        for kind, ref in STABLE_GATE[lib].items():
            path, name = ref.split("::")
            f = ROOT / path
            if not f.is_file() or f"def {name}(" not in f.read_text(encoding="utf-8"):
                missing.append(f"{lib} {kind}: {ref}")
    assert missing == [], missing
    if "drishti-inputs-more" in made:                                         # its axe run is the gallery's: each of its six controls has an example
        demos = (ROOT / "gallery" / "drishti_gallery-demos-inputs.js").read_text(encoding="utf-8")
        assert demos.count("library: 'drishti-inputs-more'") >= len(LIBRARIES["drishti-inputs-more"]["elements"])


def test_a_stable_library_requires_no_preview_library():
    bad = {n: [r for r in s.get("requires", []) if LIBRARIES.get(r, {}).get("stability") == "preview"]
           for n, s in LIBRARIES.items() if s.get("stability") == "stable"}
    assert {n: r for n, r in bad.items() if r} == {}
