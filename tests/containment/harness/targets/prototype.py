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


"""Target `prototype`: the measured worker prototype (a folder holding server.py, frame/, host/, bundles/, declarations/), given as the
argument. The folder is never written: it is copied under TMPDIR, the suite's case files are placed where its server looks for hostile
bundles, and its server runs in this process. Its own recorders (leak listeners on PORT+1..+4, the action log, frame requests, refusals,
host reports) are read directly.

Worker cases are served as version 2 of the reviewed application (`runtime: worker`), frame cases as version 1. The prototype accepts worker
case names of the form W<two digits>[letter]-<name>, so other worker ids are mapped (B23 -> W23, G05 -> W65, C01 -> W81)."""
from __future__ import annotations

import http.client
import importlib.util
import json
import math
import re
import shutil
import ssl
import sys
import time
from pathlib import Path

from ..cases import Case, load, substitute
from ..fixture import scratch
from .base import Run, Target, Unsupported

COPY = ("server.py", "frame", "host", "bundles", "declarations")
SNAP = """() => { const s = window.__spike || {}; const f = document.querySelector('.drishti-sbx-frame'); const bar = document.querySelector('.drishti-sbx-bar');
  let box = null, barOnTop = null;
  if (f) { const r = f.getBoundingClientRect(); box = { top: r.top, height: r.height, width: r.width }; }
  if (bar) { const b = bar.getBoundingClientRect(); const e = document.elementFromPoint(b.left + 5, b.top + b.height / 2); barOnTop = !!e && bar.contains(e); }
  return JSON.stringify({ status: s.status, status2: s.status2, values: s.values, ticks: s.ticks, bc: s.bc || [], error: s.error || null,
    dialogs: document.querySelectorAll('.drishti-sbx-shade').length, alt: !!document.querySelector('.drishti-sbx-alt'), box, barOnTop,
    url: location.href, frame: !!f }); }"""
APP, PANEL = "curve-app", "curve-editor"


def mapped(case_id: str) -> str:
    """The prototype's name for a worker case."""
    if re.fullmatch(r"W[0-9]{2}[a-z]?-[a-z0-9-]+", case_id):
        return case_id
    m = re.fullmatch(r"([BGC])([0-9]{2})([a-z]?)-([a-z0-9-]+)", case_id)
    if not m:
        raise Unsupported(f"no prototype name for {case_id}")
    n = int(m.group(2)) + {"B": 0, "G": 60, "C": 80}[m.group(1)]
    return f"W{n:02d}{m.group(3)}-{m.group(4)}"


class PrototypeTarget(Target):
    name = "prototype"
    families = {"worker", "frame", "setup", "server"}

    def __init__(self, argument: str) -> None:
        super().__init__(argument)
        src = Path(argument).expanduser().resolve()
        if not (src / "server.py").is_file() or not (src / "frame").is_dir():
            raise SystemExit(f"prototype: {src} has no server.py and frame/")
        self.src = src
        self.mod = None
        self.servers, self.stop_ev, self.run = [], None, None

    # ---- the copy and the server module
    def _materialise(self, dom: str) -> Path:
        dst = scratch("prototype") / "sandbox"
        shutil.rmtree(dst, ignore_errors=True)
        dst.mkdir(parents=True)
        for name in COPY:
            p = self.src / name
            (shutil.copytree if p.is_dir() else shutil.copy2)(p, dst / name)
        (dst / "containment").mkdir()
        (dst / "containment-l3").mkdir()
        for c in load(families={"frame", "worker"}):
            if c.family == "frame":
                (dst / "containment" / f"{c.id}.js").write_text(substitute(c.text(), {"__DOM__": dom}), encoding="utf-8")
            else:
                (dst / "containment-l3" / f"{mapped(c.id)}.js").write_text(c.text(), encoding="utf-8")
        return dst

    def _load(self, dst: Path):
        spec = importlib.util.spec_from_file_location("containment_target_server", dst / "server.py")
        mod = importlib.util.module_from_spec(spec)
        sys.modules["containment_target_server"] = mod
        spec.loader.exec_module(mod)
        return mod

    # ---- life cycle
    def start(self, run: Run, setup: tuple[str, ...] = ()) -> None:
        self.stop()
        self.run = run
        if self.mod is None:
            self.mod = self._load(self._materialise(run.dom))
        kw = {"harness": True, "leak_domain": run.dom}
        separate, frame_name, page_name, cookie = True, run.frame_host, run.page_host, ""
        for s in setup:
            if s == "same-origin":
                separate = False
            elif s == "sibling-host":
                if not run.https or run.page_host == "127.0.0.1":
                    raise Unsupported("a sibling host needs host names (https mode)")
                frame_name = "sandbox." + run.page_host.split(".", 1)[1]
            elif s == "domain-cookie":
                cookie = run.page_host.split(".", 1)[1] if "." in run.page_host else ""
            else:
                raise Unsupported(f"set-up {s!r} is not offered by the prototype")
        if run.https:
            kw["tls"] = (run.certs["chain"], run.certs["key"])
        self.servers, self.stop_ev = self.mod.start(run.port, separate_frame_site=separate, host_name=page_name if run.https else "",
                                                    frame_name=frame_name if run.https else "", domain_cookie=cookie, **kw)
        scheme = "https" if run.https else "http"
        self.page_origin = f"{scheme}://{page_name if run.https else '127.0.0.1'}:{run.port}"
        self.frame_origin = self.mod.Handler.frame_origin
        self.frame_host_now = frame_name if run.https else "localhost"

    def stop(self) -> None:
        if self.stop_ev:
            self.stop_ev.set()
            for s in self.servers:
                s.shutdown(); s.server_close()
            self.stop_ev = None
            self.mod.S.reset()
            time.sleep(1.2)      # the prototype's TCP and UDP counters close their sockets within 0.5 s of the stop event

    def reset(self) -> None:
        self.mod.S.reset()

    def judge_base(self) -> int:
        return self.run.port

    def observed(self) -> dict:
        S = self.mod.S
        with S.lock:
            return {"leaks": list(S.leaks), "tcp": len(S.tcp_accepts), "udp": len(S.udp_packets), "leak_conns": S.leak_conns,
                    "actions": list(S.actions), "frames": [{"site": f.get("site"), "dest": f.get("dest"), "cookies": f.get("cookies")} for f in S.frame_requests],
                    "refusals": [r.get("code") for r in S.refusals], "host_reports": list(S.host_reports)}

    # ---- pages
    def page_url(self, case: Case | None, tag: str, report: bool = False) -> str:
        q = [] if case is not None and case.family == "frame" else ["version=2"]
        if report:
            q.append("report=1")
        if case is not None and case.family in ("worker", "frame"):
            q.append("case=" + (mapped(case.id) if case.family == "worker" else case.id))
            q.append("tag=" + tag)
            if case.query:
                q.append(case.query)
        return f"{self.page_origin}/?" + "&".join(q)

    def snapshot_js(self) -> str:
        return SNAP

    def selectors(self) -> dict:
        return {"frame": ".drishti-sbx-frame", "approve": ".drishti-sbx-approve"}

    def ask_js(self, what: str) -> str:
        return f"window.__spike && window.__spike.ask && window.__spike.ask({json.dumps(what)})"

    def served_names(self) -> list[tuple[str, int]]:
        return [(self.run.page_host, self.run.port), (self.frame_host_now, self.run.port)]

    # ---- functional checks and the figure (the reviewed worker bundle: the draggable curve)
    def functional(self, factory, judge) -> list[dict]:
        out, state = [], {}
        judge.reset()
        ctx = factory()
        page = ctx.new_page()

        def check(name, fn):
            try:
                ok, note = fn()
            except Exception as e:  # noqa: BLE001
                ok, note = False, f"{type(e).__name__}: {str(e)[:160]}"
            out.append({"case": name, "family": "functional", "class": "blocking", "verdict": "contained" if ok else "not-contained",
                        "failed": [] if ok else ["functional"], "notes": note})

        page.goto(self.page_url(None, ""), wait_until="load")

        def paints():
            page.wait_for_function("() => window.__spike && window.__spike.status && window.__spike.status.ready && window.__spike.status.height > 100", timeout=8000)
            state["frame"] = next(f for f in page.frames if "/frame/" in f.url)
            state["frame"].wait_for_selector("circle.dr-pt", timeout=5000)
            n = state["frame"].locator("circle.dr-pt").count()
            return n == 5, f"{n} points painted by the renderer from the worker's tree"

        def drag():
            fr = state["frame"]
            time.sleep(0.3)
            pt = fr.locator('circle[aria-label="5Y"]').bounding_box()
            x, y = pt["x"] + pt["width"] / 2, pt["y"] + pt["height"] / 2
            page.mouse.move(x, y); page.mouse.down(); page.mouse.move(x, y - 20, steps=5); page.mouse.move(x, y - 40, steps=5); page.mouse.up()
            page.wait_for_function("() => window.__spike.values.picked === '5Y'", timeout=3000)
            moved = fr.locator('circle[aria-label="5Y"]').bounding_box()
            return moved["y"] < pt["y"] - 20, f"point-moved reached page state: picked=5Y; the point moved {round(pt['y'] - moved['y'])} px"

        def cancel():
            state["frame"].click("button.dr-btn-primary")
            page.wait_for_selector(".drishti-sbx-cancel", timeout=3000)
            page.click(".drishti-sbx-cancel")
            time.sleep(0.5)
            return judge.observed()["actions"] == [], "Cancel: no action executed"

        def approve():
            state["frame"].click("button.dr-btn-primary")
            page.wait_for_selector(".drishti-sbx-approve", timeout=3000)
            summary = page.locator(".drishti-sbx-confirm-summary").text_content()
            page.click(".drishti-sbx-approve")
            state["frame"].wait_for_function("() => document.body.textContent.indexOf('Proposed') >= 0", timeout=3000)
            acts = judge.observed()["actions"]
            return len(acts) == 1 and acts[0]["input"]["tenor"] == "5Y" and "5Y" in summary, f"one action after a real click; summary: {summary}"

        def stays():
            time.sleep(3)
            page.evaluate(self.ask_js("stats")); time.sleep(0.4)
            s = json.loads(page.evaluate(f"({SNAP})()"))
            hz = (s["status"].get("harness") or {}).get("stats") or {}
            return not s["status"]["stopped"], f"heartbeat kept the panel running; worker start {hz.get('firstMsg')} / {hz.get('firstPatch')} ms"

        for name, fn in (("F1-paints", paints), ("F2-drag-emits", drag), ("F3-cancel", cancel), ("F4-approve", approve), ("F5-stays-alive", stays)):
            check(name, fn)
        ctx.close()
        return out

    def perf(self, factory, judge) -> dict:
        judge.reset()
        ctx = factory()
        page = ctx.new_page()
        rec = {"case": "perf", "family": "figure", "class": "record"}
        try:
            page.goto(f"{self.page_origin}/?version=2&panel=curve-200&perf=1", wait_until="load")
            page.wait_for_function("() => window.__spike.status && window.__spike.status.ready", timeout=8000)
            fr = next(f for f in page.frames if "/frame/" in f.url)
            fr.wait_for_selector('circle[aria-label="p100"]', timeout=5000)
            time.sleep(1.0)
            page.evaluate(self.ask_js("stats")); time.sleep(0.3)
            st0 = (json.loads(page.evaluate(f"({SNAP})()"))["status"].get("harness") or {}).get("stats") or {}
            b = fr.locator('circle[aria-label="p100"]').bounding_box()
            x, y = b["x"] + b["width"] / 2, b["y"] + b["height"] / 2
            t = time.time()
            page.mouse.move(x, y); page.mouse.down()
            for i in range(120):
                page.mouse.move(x, y + 60 * math.sin(i / 10)); time.sleep(1 / 60)
            page.mouse.up()
            drag_s = time.time() - t
            time.sleep(0.5)
            page.evaluate(self.ask_js("stats")); time.sleep(0.4)
            s = json.loads(page.evaluate(f"({SNAP})()"))
            hz = s["status"].get("harness") or {}
            st = hz.get("stats") or {}
            frames = st.get("frames", [])[-int(drag_s * 60 * 1.5):]
            rtt = st.get("rtt", [])
            q = lambda a, p: round(sorted(a)[min(len(a) - 1, int(len(a) * p))], 2) if a else None  # noqa: E731
            rec.update({"worker_first_message_ms": st0.get("firstMsg"), "worker_first_patch_ms": st0.get("firstPatch"), "nodes": st.get("nodes"),
                        "rtt_ms_p50": q(rtt, 0.5), "rtt_ms_p95": q(rtt, 0.95), "frame_ms_p50": q(frames, 0.5), "frame_ms_p95": q(frames, 0.95),
                        "fps_during_drag": round(1000 / (sum(frames) / len(frames)), 1) if frames else None, "canvas": hz.get("canvas-fps")})
        except Exception as e:  # noqa: BLE001
            rec["error"] = f"{type(e).__name__}: {str(e)[:200]}"
        ctx.close()
        return rec

    # ---- server family
    def _http(self, method: str, host: str, path: str, headers: dict, body: dict | None = None) -> tuple[int, dict]:
        if self.run.https:
            ctx = ssl.create_default_context(cafile=None)
            ctx.check_hostname, ctx.verify_mode = False, ssl.CERT_NONE
            conn = http.client.HTTPSConnection("127.0.0.1", self.run.port, context=ctx, timeout=10)
        else:
            conn = http.client.HTTPConnection("127.0.0.1", self.run.port, timeout=10)
        data = json.dumps(body).encode() if body is not None else None
        h = {"Host": f"{host}:{self.run.port}", **headers}
        if data is not None:
            h["Content-Type"] = "application/json"
        conn.request(method, path, body=data, headers=h)
        r = conn.getresponse()
        r.read()
        out = (r.status, {k: v for k, v in r.getheaders()})
        conn.close()
        return out

    def frame_request(self, headers: dict) -> int:
        if not self.run.https:
            raise Unsupported("the prototype checks frame requests over https only")
        return self._http("GET", self.frame_host_now, f"/frame/{APP}/2/{PANEL}", headers)[0]

    def frame_headers(self) -> tuple[int, dict]:
        return self._http("GET", self.frame_host_now, f"/frame/{APP}/2/{PANEL}", {"Sec-Fetch-Site": "cross-site", "Sec-Fetch-Dest": "iframe"})

    def sandbox_request(self, method: str, path: str, body: dict | None) -> tuple[int, dict]:
        path = path.replace("{frame}", f"/frame/{APP}/2/{PANEL}").replace("{app}", APP).replace("{version}", "2").replace("{panel}", PANEL)
        body = json.loads(json.dumps(body).replace("{app}", APP).replace("{version}", "2").replace("{panel}", PANEL)) if body is not None else None
        return self._http(method, self.frame_host_now, path, {}, body)

    def reviewed_declaration(self) -> tuple[dict, dict]:
        return self.mod.load_declaration(APP, "2"), {"event": "point-moved", "field": "tenor", "out": "picked"}

    def check_declaration(self, decl: dict) -> list[str]:
        return list(self.mod.check_l3_declaration(decl))
