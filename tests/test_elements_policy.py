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
                  "gets fixes for 12 months", "The browser tests run on Chromium (Chrome and Edge) and on Firefox", "Safari (WebKit) is not tested"]:
        assert words in text, words


def test_the_browsers_are_stated_once_without_a_version_promise():
    """One statement (POLICY.md, Browsers); the README, the design and the accessibility page link to it and promise no release."""
    policy = (ROOT / "docs" / "POLICY.md").read_text(encoding="utf-8")
    browsers = policy.split("## Browsers")[1].split("\n## ")[0]
    assert "tested from" not in browsers and "ACCESSIBILITY.md#results" in browsers
    for rel, link in (("README.md", "docs/POLICY.md#browsers"), ("docs/DESIGN.md", "POLICY.md#browsers"), ("docs/ACCESSIBILITY.md", "POLICY.md#browsers")):
        text = (ROOT / rel).read_text(encoding="utf-8")
        assert link in text, rel
        assert "tested from 5." not in text and "not yet all green" not in text and "As last run" not in text, rel


def test_the_security_page_reports_privately_to_a_role_and_says_how_engines_are_updated():
    text = (ROOT / "SECURITY.md").read_text(encoding="utf-8")
    assert "[SECURITY CONTACT]" in text or "security@" in text or "private vulnerability reporting" in text     # a role or the forge's private channel, never a person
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
#: the libraries made stable from preview, and the one test of each kind that the gate over their gallery pages gives each of them
PROMOTED = ("drishti-data-rdp", "drishti-events-mock", "drishti-locale-hi", "drishti-math", "drishti-math-finance", "drishti-tree-compare")
STABLE_GATE.update({lib: {kind: f"tests/test_elements_promoted_browser.py::{name}" for kind, name in (
    ("browser", "test_every_example_runs"), ("axe", "test_passes_axe"), ("rtl", "test_mirrors_right_to_left"), ("phone", "test_fits_a_phone"))}
    for lib in PROMOTED})
GATE_KINDS = ("browser", "axe", "rtl", "phone")


def test_a_library_made_stable_in_5_has_its_browser_axe_rtl_and_phone_tests():
    made = sorted(n for n, s in LIBRARIES.items() if s.get("stability") == "stable" and s.get("since") == "5.0.0")
    assert not [n for n in made if n not in STABLE_GATE], "a library made stable needs its browser, axe, right-to-left and phone tests in STABLE_GATE"
    assert [n for n in PROMOTED if LIBRARIES[n]["stability"] != "stable"] == []
    covered = (ROOT / "tests" / "test_elements_promoted_browser.py").read_text(encoding="utf-8").split("LIBS = [")[1].split("]")[0]
    assert [n for n in PROMOTED if f'"{n}"' not in covered] == []                                      # the gate's tests really run for it
    missing = []
    for lib in made + sorted(PROMOTED):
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
