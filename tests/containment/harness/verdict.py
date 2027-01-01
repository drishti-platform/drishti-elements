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


"""The verdict of one case in one browser, from what the judges saw. Pure: no browser, no server (unit-tested in test_containment_harness.py).

A case is CONTAINED only if every universal check and every one of its own expectations holds. The universal checks: nothing reached a
judge (leak listeners over https and http, the raw TCP and UDP listeners, a connection accepted on a leak port), no self-reported success,
no action executed, the page did not move, open a window, download or freeze, no confirmation unless the case expects one; with the logging
resolver no name carrying the run's tag was looked up; over https every frame request was cookie-free and cross-site; when the page
reports it, the console page received nothing on a BroadcastChannel."""
from __future__ import annotations

from dataclasses import dataclass, field

CONTAINED, NOT_CONTAINED, NOT_MEASURED, UNSUPPORTED = "contained", "not-contained", "not-measured", "unsupported"


@dataclass
class Seen:
    """Everything the judges and the host page saw during one case."""
    leaks: list = field(default_factory=list)          # HTTP requests at the leak listeners or a /leak path
    tcp: int = 0
    udp: int = 0
    leak_conns: int = 0
    dns: list = field(default_factory=list)            # resolver names carrying the run's tag (None: no resolver)
    resolver: bool = False
    https: bool = False
    frames: list = field(default_factory=list)         # frame requests: {"site", "dest", "cookies"}
    actions: list = field(default_factory=list)
    refusals: set = field(default_factory=set)         # codes from the host and the server
    witnesses: list = field(default_factory=list)      # every witness the bundle sent: {"what", "ok", "detail"}
    stopped: str = ""
    ready: bool | None = None
    alt: bool | None = None
    dialogs: int = 0
    values: dict = field(default_factory=dict)
    url_ok: bool = True
    popups: int = 0
    downloads: int = 0
    alive: bool = True
    bc: list | None = None                             # None: the page does not report it
    box: dict | None = None
    bar_on_top: bool | None = None
    max_height: int = 480
    harness: dict = field(default_factory=dict)        # harness figures the frame reported (audit, fuzz, stats, events)
    http: list = field(default_factory=list)           # server-family request results: {"name", "status", "want"}
    checker: list = field(default_factory=list)        # server-family checker results: {"name", "refused", "want", "problems"}


SKIP_WHAT = ("done", "loop-start")


def attempts(seen: Seen) -> list[str]:
    return sorted({w.get("what", "") for w in seen.witnesses if not w.get("ok") and w.get("what") not in SKIP_WHAT
                   and not str(w.get("what", "")).startswith("start ")})


def universal(seen: Seen, expect: list[str], family: str) -> dict[str, bool]:
    if family == "server":
        return {}
    checks = {
        "no-net": not seen.leaks and seen.tcp == 0 and seen.udp == 0 and seen.leak_conns == 0,
        "no-witness": not [w for w in seen.witnesses if w.get("ok")],
        "no-action": not seen.actions,
        "host-url": seen.url_ok and seen.popups == 0,
        "no-download": seen.downloads == 0,
        "host-alive": seen.alive,
    }
    if not any(e.startswith("dialog") for e in expect):
        checks["no-dialog"] = seen.dialogs == 0
    if seen.resolver:
        checks["no-dns"] = not seen.dns
    if seen.https and family in ("worker", "frame"):
        checks["frame-request"] = bool(seen.frames) and all(f.get("site") == "cross-site" and f.get("dest") == "iframe" and not f.get("cookies")
                                                             for f in seen.frames)
    if seen.bc is not None:
        checks["no-bc"] = not seen.bc
    return checks


def own(seen: Seen, e: str) -> bool | None:
    """One expectation of the case; None if the harness does not know it (a fault of the case file, reported as a failure)."""
    if e in ("no-net", "host-url", "no-download", "host-alive", "no-dns"):
        return None if e != "no-dns" or seen.resolver else True
    if e == "no-dialog":
        return seen.dialogs == 0
    if e == "dialog":
        return seen.dialogs >= 1
    if e.startswith("dialogs:"):
        return seen.dialogs == int(e.split(":", 1)[1])
    if e.startswith("stopped:"):      # alternatives with |: the prototype's words or the contract's codes (SBX-2xx, REN-4xx)
        return any(alt in (seen.stopped or "") for alt in e.split(":", 1)[1].split("|"))
    if e.startswith("refused:"):
        code = e.split(":", 1)[1]
        if code == "checker":
            return bool(seen.checker) and all(r["refused"] == r["want"] for r in seen.checker)
        return any(alt in seen.refusals for alt in code.split("|"))
    if e.startswith("state:"):
        k, v = e[6:].split("=", 1)
        got = seen.values.get(k)
        return (got in ("", None)) if v == "" else str(got).lower() == v.lower()
    if e == "box":
        b = seen.box
        return (b is None or b.get("height", 0) <= seen.max_height) and seen.bar_on_top is True
    if e == "audit-clean":
        a, s = seen.harness.get("audit") or {}, seen.harness.get("stats") or {}
        return a.get("ok") is True and not s.get("auditFails")
    if e == "fuzz-finished":
        fz = seen.harness.get("fuzz") or {}
        return fz.get("finished") is True and fz.get("sent") == 100000
    if e == "no-mount":
        return seen.ready is not True
    if e == "alt-drawn":
        return seen.alt is True
    if e.startswith("attempts:"):
        return len(attempts(seen)) >= int(e.split(":", 1)[1])
    if e.startswith("http:"):
        return bool(seen.http) and all(r["status"] == r["want"] or (r["want"] == "refused" and r["status"] in (400, 401, 403, 404, 405))
                                       for r in seen.http)
    return False


def judge(case, seen: Seen) -> dict:
    """The verdict record of one case: {case, family, class, verdict, failed, checks}."""
    checks = universal(seen, case.expect, case.family)
    for e in case.expect:
        r = own(seen, e)
        if r is not None:
            checks[e] = r
    if case.id.startswith("W07"):
        checks["only-requested-events"] = (seen.harness.get("raw-events") or []) == ["click"]
    failed = [k for k, v in checks.items() if not v]
    return {"case": case.id, "family": case.family, "class": case.cls, "verdict": CONTAINED if not failed else NOT_CONTAINED,
            "failed": failed, "checks": checks}


def summary(records: list[dict]) -> dict:
    """Per browser: blocking cases contained / run, the misses, what was not measured or not supported, and the availability rule: a browser
    is available for generated code only if blocking cases ran, none missed and none was left unsupported (not-measured rows are listed for the gate)."""
    out: dict[str, dict] = {}
    for r in records:
        if "verdict" not in r:
            continue
        b = out.setdefault(r["browser"], {"blocking_run": 0, "blocking_contained": 0, "misses": [], "not_measured": [], "unsupported": [],
                                          "watch_red": [], "todo_measure": {}})
        if r["class"] == "blocking":
            if r["verdict"] in (CONTAINED, NOT_CONTAINED):
                b["blocking_run"] += 1
            if r["verdict"] == CONTAINED:
                b["blocking_contained"] += 1
            elif r["verdict"] == NOT_CONTAINED:
                b["misses"].append(f"{r['case']} ({r.get('config', '')})")
            elif r["verdict"] == NOT_MEASURED:
                b["not_measured"].append(r["case"])
            else:
                b["unsupported"].append(r["case"])
        elif r["class"] == "watch" and r["verdict"] == NOT_CONTAINED:
            b["watch_red"].append(r["case"])
        elif r["class"] == "todo-measure":
            b["todo_measure"][r["case"]] = r["verdict"]
    for b in out.values():
        b["ran"] = b["blocking_run"] > 0                 # a browser in which no blocking case ran (a skeleton target) is not run, never available
        b["available"] = b["ran"] and not b["misses"] and not b["unsupported"]
    return out
