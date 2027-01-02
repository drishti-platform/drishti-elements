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


"""Targets of the containment harness: `--target <name>:<argument>`."""
from __future__ import annotations

from .base import Run, Target, Unsupported  # noqa: F401


def make(spec: str) -> Target:
    name, _, arg = spec.partition(":")
    if name == "prototype":
        from .prototype import PrototypeTarget
        return PrototypeTarget(arg)
    if name == "sandbox":
        from .sandbox import SandboxTarget
        return SandboxTarget(arg)
    raise SystemExit(f"unknown target {name!r}: prototype:<folder> or sandbox:<install home>")
