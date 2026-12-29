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
"""A test probe, never declared by a host (module check would refuse its imports): True when Python in the worker cannot reach the page's
JavaScript (`js`) nor Pyodide's (`pyodide_js`), and its file is named `hidden` and `tampered` by the test's own tables."""


def _blocked(name):
    try:
        __import__(name)
    except ImportError:
        return True
    return False


def hidden():
    return _blocked("js") and _blocked("pyodide_js")


def tampered():
    return False
