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


"""Target `sandbox`: the product library (drishti-sandbox) behind the Drishti server. A skeleton: every method names what it must do, so the
suite can run against the product the day the library and the server bridge land; until then each case is reported `unsupported`.

The product target starts the harness's own judges (harness/judges.py Listeners at J+1..J+4), hands each worker case's text to the server
as a bundle under test (a test-only store that the server accepts only with its test switch on), and reads actions, frame requests and
refusals from the server's audit."""
from __future__ import annotations

from .base import Target, Unsupported


class SandboxTarget(Target):
    name = "sandbox"
    families: set[str] = set()      # filled when the library lands: worker, setup, server

    def start(self, run, setup=()) -> None:
        raise Unsupported("the product sandbox target is not wired yet: give --target prototype:<folder>")

    def stop(self) -> None:
        pass
