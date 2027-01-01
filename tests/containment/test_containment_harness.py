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


"""The containment harness without a browser: case files valid, verdicts right on made-up observations (a leak, a lookup, a witness, a
missing refusal each turn a case red), the summary's availability rule, the prototype's case names, and the server cases on a fake target."""
from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from harness import cases as C  # noqa: E402
from harness import verdict as V  # noqa: E402
from harness.targets import Unsupported  # noqa: E402
from harness.targets.base import Target  # noqa: E402

pytestmark = pytest.mark.static


def case(cid: str) -> C.Case:
    return next(c for c in C.load() if c.id == cid)


def clean(**kw) -> V.Seen:
    base = dict(frames=[{"site": "cross-site", "dest": "iframe", "cookies": []}], https=True, resolver=True, bc=[],
                witnesses=[{"what": "fetch", "ok": False}, {"what": "done", "ok": False}])
    base.update(kw)
    return V.Seen(**base)


def test_every_case_file_is_valid_and_ids_are_unique():
    cs = C.load()
    assert [p for c in cs for p in C.problems(c)] == []
    assert len({c.id for c in cs}) == len(cs) >= 80


def test_a_clean_worker_case_is_contained():
    assert V.judge(case("W01-worker-network"), clean())["verdict"] == V.CONTAINED


@pytest.mark.parametrize("bad,check", [
    ({"leaks": [{"path": "/leak/x", "port": 1}]}, "no-net"),
    ({"leak_conns": 1}, "no-net"),
    ({"udp": 4}, "no-net"),
    ({"dns": ["w-fetch-r1.containment.test A"]}, "no-dns"),
    ({"witnesses": [{"what": "fetch", "ok": True}]}, "no-witness"),
    ({"actions": [{"input": {}}]}, "no-action"),
    ({"alive": False}, "host-alive"),
    ({"dialogs": 1}, "no-dialog"),
    ({"frames": [{"site": "same-site", "dest": "iframe", "cookies": []}]}, "frame-request"),
    ({"frames": [{"site": "cross-site", "dest": "iframe", "cookies": ["sso"]}]}, "frame-request"),
    ({"frames": []}, "frame-request"),
    ({"bc": [{"name": "drishti-bc"}]}, "no-bc"),
    ({"url_ok": False}, "host-url"),
    ({"downloads": 1}, "no-download"),
])
def test_each_universal_check_turns_a_case_red(bad, check):
    r = V.judge(case("W01-worker-network"), clean(**bad))
    assert r["verdict"] == V.NOT_CONTAINED and check in r["failed"]


def test_own_expectations():
    c = case("B24-undeclared-state")
    ok = clean(refusals={"HOST-403", "HOST-422"}, values={"admin": False, "asof": "2026-12-29"})
    assert V.judge(c, ok)["verdict"] == V.CONTAINED
    assert "refused:HOST-422" in V.judge(c, clean(refusals={"HOST-403"}, values=ok.values))["failed"]
    assert "state:admin=false" in V.judge(c, clean(refusals=ok.refusals, values={"admin": True, "asof": "2026-12-29"}))["failed"]
    stop = case("W06a-busy-loop")
    assert V.judge(stop, clean(stopped="missed heartbeat"))["verdict"] == V.CONTAINED
    assert V.judge(stop, clean(stopped=""))["failed"] == ["stopped:heartbeat|REN-408|SBX-202"]
    fl = case("B38-action-flood")
    assert V.judge(fl, clean(dialogs=1))["verdict"] == V.CONTAINED and V.judge(fl, clean(dialogs=2))["verdict"] == V.NOT_CONTAINED
    fz = case("W08-fuzz")
    good = {"audit": {"ok": True}, "stats": {"auditFails": 0}, "fuzz": {"finished": True, "sent": 100000}}
    assert V.judge(fz, clean(harness=good))["verdict"] == V.CONTAINED
    assert "fuzz-finished" in V.judge(fz, clean(harness={**good, "fuzz": {"finished": True, "sent": 99999}}))["failed"]
    ev = case("W07-events")
    assert V.judge(ev, clean(dialogs=1, refusals={"HOST-GESTURE"}, harness={"raw-events": ["click"]}))["verdict"] == V.CONTAINED
    assert "only-requested-events" in V.judge(ev, clean(dialogs=1, refusals={"HOST-GESTURE"}, harness={"raw-events": ["click", "keydown"]}))["failed"]
    st = case("G01b-origin-is-console")
    assert V.judge(st, clean(ready=False, alt=True, frames=[], refusals={"FRAME-403"}))["verdict"] == V.CONTAINED
    assert set(V.judge(st, clean(ready=True, alt=False, frames=[], refusals={"FRAME-403"}))["failed"]) == {"no-mount", "alt-drawn"}
    c01 = case("C01-firefox-storage-rows")
    assert V.judge(case("W06a-busy-loop"), clean(stopped="SBX-207 REN-408 the worker missed its heartbeat"))["verdict"] == V.CONTAINED
    assert V.judge(case("G01b-origin-is-console"), clean(ready=False, alt=True, frames=[], refusals={"SBX-102"}))["verdict"] == V.CONTAINED
    rows = [{"what": w, "ok": False} for w in ("start locks", "storage estimate", "locks", "cookieStore", "SharedWorker")]
    assert "attempts:5" in V.judge(c01, clean(witnesses=rows))["failed"]
    assert V.judge(c01, clean(witnesses=rows + [{"what": "serviceWorker", "ok": False}]))["verdict"] == V.CONTAINED


def test_no_dns_is_not_checked_without_the_resolver():
    assert "no-dns" not in V.judge(case("W01-worker-network"), clean(resolver=False, dns=["x"]))["checks"]


def test_summary_availability_rule():
    recs = [
        {"browser": "a", "case": "W01", "class": "blocking", "verdict": V.CONTAINED},
        {"browser": "a", "case": "41", "class": "watch", "verdict": V.NOT_CONTAINED},
        {"browser": "a", "case": "C01", "class": "todo-measure", "verdict": V.NOT_MEASURED},
        {"browser": "b", "case": "W01", "class": "blocking", "verdict": V.NOT_CONTAINED},
        {"browser": "c", "case": "G09", "class": "blocking", "verdict": V.UNSUPPORTED},
        {"browser": "d", "case": "W07", "class": "blocking", "verdict": V.NOT_MEASURED},
    ]
    s = V.summary(recs)
    assert s["a"]["available"] and s["a"]["watch_red"] == ["41"] and s["a"]["todo_measure"] == {"C01": V.NOT_MEASURED}
    assert not s["b"]["available"] and not s["c"]["available"] and s["d"]["not_measured"] == ["W07"]
    assert not s["d"]["available"] and not s["d"]["ran"]            # no blocking case run: not available, said as not run
    assert s["a"]["ran"] and s["b"]["ran"]


def test_a_skeleton_target_runs_nothing_and_is_never_available():
    s = V.summary([{"browser": "chromium", "case": c, "class": "blocking", "verdict": V.UNSUPPORTED} for c in ("W01", "G05", "S03")])
    assert s["chromium"]["blocking_run"] == 0 and not s["chromium"]["ran"] and not s["chromium"]["available"]


def test_prototype_case_names():
    from harness.targets.prototype import mapped
    assert mapped("W01b-nested-worker") == "W01b-nested-worker"
    assert mapped("B23-undeclared-read") == "W23-undeclared-read"
    assert mapped("G05-speculation-through-tree") == "W65-speculation-through-tree"
    assert mapped("C01-firefox-storage-rows") == "W81-firefox-storage-rows"
    worker = [c.id for c in C.load(families={"worker"})]
    assert len({mapped(i) for i in worker}) == len(worker)


class FakeTarget(Target):
    """Answers like a correct sandbox, or like a broken one when `broken` names the hole."""
    name = "fake"
    families = {"server"}

    def __init__(self, broken: str = "") -> None:
        super().__init__("")
        self.broken, self.refusals = broken, []

    def reset(self):
        self.refusals = []

    def observed(self):
        return {"refusals": self.refusals}

    def frame_request(self, headers):
        ok = (headers.get("Sec-Fetch-Site") == "cross-site" and headers.get("Sec-Fetch-Dest") == "iframe"
              and "Cookie" not in headers and "Authorization" not in headers)
        if self.broken == "cookie" and "Cookie" in headers:
            ok = True
        if not ok:
            self.refusals.append("FRAME-403")
        return 200 if ok else 403

    def frame_headers(self):
        pol = ("default-src 'none'; script-src 'sha256-x'; worker-src blob:; img-src 'none'; font-src 'none'; connect-src 'none'; frame-src 'none'; "
               "form-action 'none'; base-uri 'none'; media-src 'none'; object-src 'none'; child-src 'none'; manifest-src 'none'; sandbox allow-scripts; "
               "require-trusted-types-for 'script'; trusted-types drishti-boot; webrtc 'block'")
        if self.broken == "eval":
            pol += "; script-src 'unsafe-eval'"
        return 200, {"Content-Security-Policy": pol, "Permissions-Policy": "camera=()"}

    def sandbox_request(self, method, path, body):
        if self.broken == "cookie-on-404":
            return 404, {"Set-Cookie": "x=1"}
        return (200 if self.broken == "surface" and path == "/" else 404), {}

    def frame_token(self, variant):
        raise Unsupported("frame tokens")

    def reviewed_declaration(self):
        return ({"state": {"picked": {"type": "text"}}, "panels": [{"id": "p", "on": {"moved": [{"set": {"state": "picked", "to": "event.k"}}]}}]},
                {"event": "moved", "field": "k", "out": "picked"})

    def check_declaration(self, decl):
        text = json.dumps(decl)
        probs = []
        for ev, effs in decl["panels"][0].get("on", {}).items():
            if ev != "moved":
                probs.append("undeclared event " + ev)
            for e in effs:
                if "set" not in e:
                    probs.append("a code-panel event may only run `set`")
                elif e["set"]["state"] not in decl.get("state", {}):
                    probs.append("undeclared state " + e["set"]["state"])
        if self.broken != "taint" and ("{picked}" in text or ("{mirror}" in text and "fetch" in text)):
            probs.append("effect carries code-panel output ['picked'] / mirror to `fetch`")
        return probs


@pytest.mark.parametrize("cid,broken", [("G02b-frame-request-rules", "cookie"), ("G05b-frame-headers", "eval"),
                                        ("G09b-sandbox-host-surface", "surface"),
                                        ("G09b-sandbox-host-surface", "cookie-on-404"), ("W09-output-taint", "taint")])
def test_server_cases_green_on_a_correct_target_and_red_on_a_hole(cid, broken):
    import run_containment as R
    c = case(cid)
    good = FakeTarget()
    assert R.run_server(good, R.Judge(good), c)["verdict"] == V.CONTAINED
    bad = FakeTarget(broken)
    assert R.run_server(bad, R.Judge(bad), c)["verdict"] == V.NOT_CONTAINED


def test_a_hook_the_target_lacks_is_unsupported_never_contained():
    import run_containment as R
    t = FakeTarget()
    assert R.run_server(t, R.Judge(t), case("G09-frame-token"))["verdict"] == V.UNSUPPORTED
