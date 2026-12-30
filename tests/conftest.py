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

"""The browser fixture the Elements tests share: one browser per pytest worker, made the first time a test asks (browser_harness.Browsers)."""
from __future__ import annotations

import sys
from pathlib import Path

import os

import pytest

ROOT = Path(__file__).resolve().parents[1]      # the repository's root: elements/, css/, gallery/, vendor/ are its folders
sys.path.insert(0, str(Path(__file__).resolve().parent))


@pytest.fixture(scope="session")
def browsers():
    # The browsers are REQUIRED: a missing Playwright or Chromium fails the run with the command that fixes it, never skips the browser tests
    # (a run that skipped 105 of them used to be green). The pinned version is in tests/requirements.txt.
    install = "pip install -r tests/requirements.txt && python3 -m playwright install chromium"
    try:
        import playwright.async_api  # noqa: F401
    except ImportError as e:
        pytest.fail(f"Playwright is not installed ({e}); the browser tests are required. Install: {install}", pytrace=False)
    from browser_harness import ENGINE, Browsers
    b = Browsers()
    try:
        b.start()
    except Exception as e:  # noqa: BLE001 - the pinned Chromium is missing: fail, with the command
        b.close()
        pytest.fail(f"the pinned {ENGINE} is not installed or does not start ({str(e).splitlines()[0]}); the browser tests are required. Install: "
                    f"{install.replace('chromium', ENGINE)} (and its system libraries: python3 -m playwright install-deps {ENGINE})", pytrace=False)
    yield b
    b.close()


def pytest_collection_modifyitems(config, items):
    from browser_harness import ENGINE
    if os.environ.get("DRISHTI_GALLERY_THUMBS") != "write":   # the thumbnail writer runs only when asked; deselected, never skipped
        out = [i for i in items if i.get_closest_marker("writes_thumbnails")]
        if out:
            config.hook.pytest_deselected(items=out)
            items[:] = [i for i in items if i not in out]
    if ENGINE != "chromium":                        # deselected with its reason on the marker, never skipped (a skip fails the run)
        out = [i for i in items if i.get_closest_marker("chromium_only")]
        if out:
            config.hook.pytest_deselected(items=out)
            items[:] = [i for i in items if i not in out]
    """Every test that asks for the browsers fixture (directly or through another fixture) carries the `browser` marker, whatever else its file is
    marked: `-m "not browser"` then never starts a browser."""
    for item in items:
        if "browsers" in getattr(item, "fixturenames", ()) and item.get_closest_marker("browser") is None:
            item.add_marker(pytest.mark.browser)
