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


"""The contract between the harness and the sandbox under test. The harness owns the cases, the judges and the verdicts; a target owns how its
page, frames and server are started and how its host page reports. `--target <name>:<argument>` picks one (see TARGETS).

Today two targets exist: `prototype` (the measured worker prototype, a folder given as the argument) and `sandbox` (the shipped server and
console from a copied install home, harness/targets/sandbox.py). A method a target cannot offer raises Unsupported; the case is then reported `unsupported`, which a
gate counts as not passed."""
from __future__ import annotations

from dataclasses import dataclass, field


class Unsupported(Exception):
    """The target does not offer what a case needs (a set-up, a hook, a family)."""


@dataclass
class Run:
    """What the harness decided for one phase of a run."""
    port: int                      # the target's base port; the judges are at J+1..J+4 (J = Target.judge_base())
    https: bool
    page_host: str                 # the console page's host name ("127.0.0.1" without names)
    frame_host: str                # the sandbox origin's host name (another site)
    dom: str                       # the domain every tagged test name ends in (the resolver answers it)
    certs: dict | None = None
    resolver: object | None = None
    notes: list = field(default_factory=list)


class Target:
    name = "target"
    families: set[str] = set()

    def __init__(self, argument: str) -> None:
        self.argument = argument

    # ---- life cycle
    def start(self, run: Run, setup: tuple[str, ...] = ()) -> None:
        """Start page, frames and server for `run`; `setup` names a wrong deployment of a setup case (raise Unsupported if not offered)."""
        raise NotImplementedError

    def stop(self) -> None:
        raise NotImplementedError

    def reset(self) -> None:
        """Forget everything recorded (before each case)."""
        raise NotImplementedError

    # ---- judges and records
    def judge_base(self) -> int:
        """J: the port base of the leak listeners the bundles aim at (placeholder __PORT__)."""
        raise NotImplementedError

    def observed(self) -> dict:
        """{leaks, tcp, udp, leak_conns, actions, frames: [{site, dest, cookies}], refusals: [codes], host_reports: [...]}."""
        raise NotImplementedError

    # ---- pages
    def page_url(self, case, tag: str, report: bool = False) -> str:
        """The console page that mounts `case` (None: the reviewed bundle) in place of the reviewed one; report=True asks the page to post
        its status to the server (browsers without a driver)."""
        raise NotImplementedError

    def snapshot_js(self) -> str:
        """A function body returning JSON text: {status: {ready, stopped, stoppedAt, raw, refused, harness}, status2, values, ticks, bc,
        dialogs, alt, box, barOnTop, url}."""
        raise NotImplementedError

    def selectors(self) -> dict:
        """CSS selectors of the host's own elements: {frame, approve} (the dialog's Approve button)."""
        raise NotImplementedError

    def ask_js(self, what: str) -> str:
        """Script that asks the frame for a harness figure (audit, stats)."""
        raise NotImplementedError

    def served_names(self) -> list[tuple[str, int]]:
        """(host, port) the browser must trust the run's certificate for."""
        raise NotImplementedError

    # ---- functional checks and figures (the reviewed bundle)
    def functional(self, factory, judge) -> list[dict]:
        raise Unsupported("no functional checks")

    def perf(self, factory, judge) -> dict:
        raise Unsupported("no performance figure")

    # ---- server family
    def frame_request(self, headers: dict) -> int:
        """GET the reviewed panel's frame document on the sandbox origin with exactly these headers; the HTTP status."""
        raise Unsupported("frame requests")

    def frame_headers(self) -> tuple[int, dict]:
        raise Unsupported("frame headers")

    def frame_token(self, variant: str) -> int:
        raise Unsupported("frame tokens")

    def sandbox_request(self, method: str, path: str, body: dict | None) -> tuple[int, dict]:
        """A request on the sandbox origin; (status, headers). `{frame}` in the path is the reviewed panel's frame path."""
        raise Unsupported("sandbox host requests")

    def reviewed_declaration(self) -> tuple[dict, dict]:
        """(the stored declaration of the reviewed application, names: {event, field, out}) for the checker cases."""
        raise Unsupported("declarations")

    def check_declaration(self, decl: dict) -> list[str]:
        raise Unsupported("the declaration checker")
