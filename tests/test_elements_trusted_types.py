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
"""No sink without a policy: every place the libraries turn text into markup (innerHTML, outerHTML, insertAdjacentHTML, document.write) passes its
text through trustedHtml (drishti-kernel's Trusted Types policy), and no library builds code from text (eval, new Function). Static: reads the sources."""
import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
SINK = re.compile(r"\.(innerHTML|outerHTML)\s*=(?!=)|insertAdjacentHTML\s*\(|document\.write\s*\(|\bnew Function\s*\(|\beval\s*\(")

pytestmark = pytest.mark.static


def test_every_html_sink_goes_through_the_policy():
    bad = []
    for f in sorted((ROOT / "elements").glob("*/src/*.js")):
        for n, line in enumerate(f.read_text(encoding="utf-8").splitlines(), 1):
            code = line.split("//")[0]
            if code.lstrip().startswith(("*", "/*")):
                continue
            if SINK.search(code) and "trustedHtml(" not in code:
                bad.append(f"{f.relative_to(ROOT)}:{n}: {line.strip()[:100]}")
    assert bad == [], "an HTML sink without trustedHtml(text, why):\n" + "\n".join(bad)


def test_the_policy_is_one_file_and_named():
    src = (ROOT / "elements" / "drishti-kernel" / "src" / "drishti_trusted.js").read_text(encoding="utf-8")
    assert src.count("createPolicy(") == 1 and "drishti-elements" in src
    assert not [f for f in (ROOT / "elements").glob("*/src/*.js") if f.name != "drishti_trusted.js" and "createPolicy(" in f.read_text(encoding="utf-8")]


def test_every_script_the_libraries_add_takes_its_address_from_the_policy():
    """A script's src is a Trusted Types sink as well: a page that enforces the policy refuses a plain string (a library or a part loaded on demand)."""
    bad = []
    for f in sorted((ROOT / "elements").glob("*/src/*.js")):
        lines = f.read_text(encoding="utf-8").splitlines()
        for n, line in enumerate(lines, 1):
            if "createElement('script')" in line or 'createElement("script")' in line:
                after = " ".join(lines[n:n + 3])
                if "trustedScriptUrl(" not in after:
                    bad.append(f"{f.relative_to(ROOT)}:{n}")
    assert bad == [], "a script added with a plain src (use trustedScriptUrl(src)):\n" + "\n".join(bad)
