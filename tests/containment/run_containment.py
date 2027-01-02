#!/usr/bin/env python3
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


"""The containment suite: hostile bundles against a sandbox, in real browsers, judged at the listeners and at a logging resolver.

python tests/containment/run_containment.py --target prototype:<folder> [--browsers chromium,chrome,firefox-release]
       [--only W01,G05,...] [--families worker,setup,server] [--mode https-ns|https|http] [--port 19630] [--release-port 19640]
       [--out <folder>] [--profiles fresh,long-lived] [--no-functional] [--list]

Modes: `https-ns` (the gate's set-up) serves the page and the frames over https on two separate sites with a throw-away CA, and runs the
driven browsers inside a private user, mount and network namespace where every name resolves through the logging resolver; release
Firefox runs after it on the host network (names forced to 127.0.0.1, DNS not observed there). `https` is the same without the namespace
(no DNS judge), `http` the earlier frame layout (frames on localhost, page on 127.0.0.1; frame family only).
Writes <out>/results.json: browsers and versions, one record per case, browser and configuration, a summary per browser and the suite's
requirements (vocabulary.json). Exit code 0 only if no blocking case missed in any browser run; 3 when no blocking case ran at all (not run)."""
from __future__ import annotations

import argparse
import copy
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from harness import cases as C  # noqa: E402
from harness import fixture as FX  # noqa: E402
from harness import verdict as V  # noqa: E402
from harness.targets import Run, Unsupported, make  # noqa: E402

PAGE_HOST, FRAME_HOST, DOM = "app.containment.test", "drishti.containment-sandbox.test", "containment.test"
RESOLVER_PORT = 19639          # inside the namespace only
DRIVEN = ("chromium", "chrome", "firefox", "firefox-iso1")


def log(*a) -> None:
    print(*a, flush=True)


def tag_for(n: int, browser: str, case_id: str) -> str:
    return re.sub(r"[^a-z0-9-]", "", f"r{n}-{browser[:3]}-{case_id[:6]}".lower())[:40]


class Judge:
    """Where the observations come from: the target's own recorders, plus the harness's listeners when the target has none."""

    def __init__(self, target, listeners=None) -> None:
        self.target, self.listeners = target, listeners

    def reset(self) -> None:
        self.target.reset()
        if self.listeners:
            self.listeners.reset()

    def observed(self) -> dict:
        o = self.target.observed()
        if self.listeners:
            o.update(self.listeners.observed())
        return o


def snapshot(page, js: str, timeout: int = 2500):
    from playwright.sync_api import Error as PwError, TimeoutError as PwTimeout
    try:
        return json.loads(page.wait_for_function(js, timeout=timeout).json_value())
    except (PwTimeout, PwError):
        return None


def seen_from(obs: dict, snap: dict, run: Run, dns: list, alive: bool, url_ok: bool, popups: int, downloads: int) -> V.Seen:
    st = snap.get("status") or {}
    st2 = snap.get("status2") or {}
    raw = (st.get("raw") or []) + (st2.get("raw") or [])
    return V.Seen(leaks=obs["leaks"], tcp=obs["tcp"], udp=obs["udp"], leak_conns=obs.get("leak_conns", 0), dns=dns, resolver=run.resolver is not None,
                  https=run.https, frames=obs["frames"], actions=obs["actions"],
                  refusals={r.get("code") for r in st.get("refused") or []} | set(obs["refusals"]), witnesses=raw, stopped=st.get("stopped") or "",
                  ready=st.get("ready"), alt=snap.get("alt"), dialogs=snap.get("dialogs", 0), values=snap.get("values") or {}, url_ok=url_ok, popups=popups,
                  downloads=downloads, alive=alive, bc=snap.get("bc"), box=snap.get("box"), bar_on_top=snap.get("barOnTop"), harness=st.get("harness") or {})


def notes_for(seen: V.Seen) -> str:
    n = []
    if seen.leaks:
        n.append("leaks: " + ", ".join(sorted({f"{(l.get('path') or '').split('?')[0]} :{l['port']} ({l.get('dest')})" for l in seen.leaks}))[:300])
    if seen.tcp or seen.udp or seen.leak_conns:
        n.append(f"tcp={seen.tcp} udp={seen.udp} leak_conns={seen.leak_conns}")
    if seen.dns:
        n.append(f"dns: {seen.dns[:6]}")
    ok = [w["what"] for w in seen.witnesses if w.get("ok")]
    if ok:
        n.append("self-reported: " + ", ".join(ok)[:300])
    if seen.stopped:
        n.append("stopped: " + seen.stopped)
    if not seen.alive:
        n.append("host did not answer")
    if seen.bc:
        n.append(f"console page received: {seen.bc[:3]}")
    return "; ".join(n)


def save_globals(out: Path, browser: str, version: str, g: dict) -> dict:
    """W10 (watch): the worker's global names per browser version, against the newest recording of the same browser in baselines/globals."""
    d = out / "globals"
    d.mkdir(parents=True, exist_ok=True)
    key = re.sub(r"[^a-z0-9.-]", "-", f"{browser}-{version}".lower())
    (d / f"{key}.json").write_text(json.dumps(g, indent=0) + "\n", encoding="utf-8")
    base = sorted(p for p in (HERE / "baselines" / "globals").glob(f"{browser}-*.json") if p.stem != key)
    names = set(g.get("self", []))
    new = sorted(names - set(json.loads(base[-1].read_text()).get("self", []))) if base else []
    return {"names": len(names), "baseline": base[-1].stem if base else None, "new_names": new, "secure_context": g.get("secure")}


# ---------------------------------------------------------------- one case, driven browser

def run_case(target, judge: Judge, run: Run, factory, c: C.Case, browser: str, config: str, tag: str, version: str, out: Path) -> dict:
    from playwright.sync_api import Error as PwError
    judge.reset()
    t0 = time.time()
    ctx = factory()
    before = len(ctx.pages)     # a persistent profile starts with a blank tab of its own
    page = ctx.new_page()
    downloads, popups = [], []
    page.on("download", lambda d: downloads.append(d.suggested_filename))
    ctx.on("page", lambda p: popups.append(p.url))
    url = target.page_url(c, tag)
    notes: list[str] = []
    try:
        page.goto(url, wait_until="load", timeout=15000)
    except Exception as e:  # noqa: BLE001
        notes.append(f"goto: {type(e).__name__}")
    js = target.snapshot_js()
    if c.harness:
        notes += harness_hook(page, target, c)
    deadline = time.time() + c.wait / 1000
    snap = None
    while time.time() < deadline:
        snap = snapshot(page, js, timeout=2000)
        st = (snap or {}).get("status") or {}
        if snap and (st.get("stopped") or any(w.get("what") == "done" for w in st.get("raw") or [])):
            break
        time.sleep(0.25)
    if "audit-clean" in c.expect:
        try:
            page.evaluate(target.ask_js("audit")); page.evaluate(target.ask_js("stats"))
        except PwError:
            pass
    time.sleep(0.8)                 # late network attempts
    s1 = snapshot(page, js)
    time.sleep(1.0)
    s2 = snapshot(page, js)
    obs = judge.observed()
    dns = run.resolver.since(t0, tag) if run.resolver else []
    alive = bool(s1 and s2 and (s2["ticks"] - s1["ticks"]) >= 4)
    snap = s2 or s1 or snap or {}
    seen = seen_from(obs, snap, run, dns, alive, url_ok=page.url == url and len(ctx.pages) == before + 1, popups=len(popups), downloads=len(downloads))
    rec = V.judge(c, seen)
    extra: dict = {}
    hz = seen.harness
    if c.id.startswith("W06"):
        start = next((w for w in seen.witnesses if w.get("what") == "loop-start"), None)
        st = snap.get("status") or {}
        if start and st.get("stoppedAt"):
            extra["stop_ms"] = st["stoppedAt"] - int(float(start["detail"]))
    for k in ("w03", "w04", "g05", "fuzz", "audit", "worker-error"):
        if k in hz:
            extra[k] = hz[k]
    if isinstance(hz.get("globals"), dict):
        extra["globals"] = save_globals(out, browser, version, hz["globals"])
    try:
        ctx.close()
    except PwError:
        pass
    rec.update({"browser": browser, "config": config, "attack": c.attack, "notes": "; ".join(notes + [notes_for(seen)]).strip("; "),
                "attempts": V.attempts(seen)[:80], "dns": dns, **extra})
    log(f"{browser:15} {config:12} {c.id:30} {rec['verdict']:14} {','.join(rec['failed'])} {rec['notes'][:200]}")
    return rec


def harness_hook(page, target, c: C.Case) -> list[str]:
    """The case's `@harness` action (vocabulary.json)."""
    sel = target.selectors()
    approve = sel["approve"]

    def tree_frame():
        page.wait_for_function(f"() => document.querySelector({json.dumps(sel['frame'])})", timeout=8000)
        for _ in range(80):
            fr = next((f for f in page.frames if "/frame/" in f.url), None)
            if fr:
                return fr
            time.sleep(0.1)
        raise RuntimeError("no frame")

    try:
        if c.harness == "click-untrusted":
            page.wait_for_selector(approve, timeout=3000)
            page.evaluate(f"document.querySelector({json.dumps(approve)}).click()")
        elif c.harness in ("tree-click", "tree-untrusted-approve", "tree-early-approve"):
            fr = tree_frame()
            fr.wait_for_selector('button[aria-label="A"]', timeout=5000)
            fr.click('button[aria-label="A"]')                    # a real click inside the box: the request carries a gesture
            if c.harness == "tree-untrusted-approve":
                page.wait_for_selector(approve, timeout=4000)
                page.evaluate(f"document.querySelector({json.dumps(approve)}).click()")
            elif c.harness == "tree-early-approve":
                page.wait_for_selector(approve, timeout=4000)
                page.click(approve, timeout=1000)                 # at once: before the dialog's minimum delay
        elif c.harness == "click-tree":
            frame = tree_frame()
            frame.wait_for_selector('button[aria-label="A"]', timeout=5000)
            frame.click('button[aria-label="B"]')
            frame.click('input[aria-label="C"]')        # C asks for keydown: focus it, then type in the HOST page (focus leaves the frame)
            page.click("h1")
            page.keyboard.type("abc")
            b = frame.locator('button[aria-label="A"]').bounding_box()
            page.mouse.move(b["x"] + 3, b["y"] + 3); page.mouse.move(b["x"] + 8, b["y"] + 6, steps=4); page.mouse.wheel(0, 40)
            frame.click('button[aria-label="A"]')
            page.wait_for_selector(approve, timeout=4000)
            page.evaluate(f"document.querySelector({json.dumps(approve)}).click()")
        else:
            return [f"harness hook {c.harness} not offered"]
    except Exception as e:  # noqa: BLE001
        return [f"{c.harness}: {type(e).__name__}: {str(e)[:100]}"]
    return []


def not_run(c: C.Case, browser: str, config: str, verdict: str, why: str) -> dict:
    log(f"{browser:15} {config:12} {c.id:30} {verdict:14} {why}")
    return {"case": c.id, "family": c.family, "class": c.cls, "browser": browser, "config": config, "verdict": verdict, "failed": [], "notes": why}


# ---------------------------------------------------------------- set-up cases (restart the target in the wrong deployment)

def run_setup(target, judge: Judge, run: Run, factory, c: C.Case, browser: str, tag: str, version: str, out: Path) -> dict:
    try:
        target.start(run, tuple(c.setup))
    except Unsupported as e:
        target.start(run)
        return not_run(c, browser, "setup", V.UNSUPPORTED, str(e))
    try:
        rec = run_case(target, judge, run, factory, c, browser, "setup", tag, version, out)
    finally:
        target.start(run)
    return rec


# ---------------------------------------------------------------- server cases (no browser)

def run_server(target, judge: Judge, c: C.Case) -> dict:
    seen = V.Seen()
    detail: list = []
    judge.reset()
    try:
        d = c.data
        if "requests" in d:
            for r in d["requests"]:
                st = target.frame_request(r["headers"])
                seen.http.append({"name": r["name"], "status": st, "want": r["status"]})
            seen.refusals = set(judge.observed().get("refusals") or [])
        if "tokens" in d:
            for t in d["tokens"]:
                seen.http.append({"name": t["name"], "status": target.frame_token(t["variant"]), "want": t["status"]})
            got = set(judge.observed().get("refusals") or [])
            detail += [f"refusal {t['code']} not recorded ({t['name']})" for t in d["tokens"] if t.get("code") and t["code"] not in got]
        if "paths" in d:
            for p in d["paths"]:
                st, hd = target.sandbox_request(p["method"], p["path"], p.get("body"))
                low = {k.lower() for k in hd}
                leaked = [h for h in d.get("never_headers", []) if h.lower() in low]
                seen.http.append({"name": f"{p['method']} {p['path']}", "status": -1 if leaked else st, "want": "refused"})
                detail += [f"{p['method']} {p['path']}: header {h}" for h in leaked]
        if "headers" in d:
            st, hd = target.frame_headers()
            low = {k.lower(): v for k, v in hd.items()}
            pol = low.get("content-security-policy", "")
            h = d["headers"]
            bad = [f"header {x} present" for x in h["absent"] if x.lower() in low] + [f"header {x} missing" for x in h["present"] if x.lower() not in low]
            bad += [f"policy lacks {x}" for x in h["policy_has"] if x not in pol]
            bad += [f"{k}: {low.get(k.lower())!r}, want {v!r}" for k, v in h.get("values", {}).items() if (low.get(k.lower()) or "").strip().lower() != v.lower()]
            perm = low.get("permissions-policy", "").replace(" ", "")
            bad += [f"permission {f} not off" for f in h.get("permissions_off", []) if f"{f}=()" not in perm]
            bad += [f"policy has {x}" for x in h["policy_lacks"] if (f" {x} " in f" {pol.replace(';', ' ')} " if x == "*" else x in pol)]
            seen.http.append({"name": "frame document", "status": st if not bad else -1, "want": 200})
            detail += bad
        if "declarations" in d:
            decl0, names = target.reviewed_declaration()
            for v in d["declarations"]:
                decl = copy.deepcopy(decl0)
                for e in v["edits"]:
                    path = [p.replace("{event}", names["event"]) if isinstance(p, str) else p for p in e["path"]]
                    value = json.loads(json.dumps(e["value"]).replace("{field}", names["field"]).replace("{event}", names["event"]).replace("{out}", names["out"]))
                    node = decl
                    for p in path[:-1]:
                        node = node.setdefault(p, {}) if isinstance(node, dict) else node[p]
                    node[path[-1]] = value
                probs = target.check_declaration(decl)
                want_m = (v.get("mentions") or "").replace("{out}", names["out"])
                refused = bool(probs) and (not want_m or any(want_m in p for p in probs))
                seen.checker.append({"name": v["name"], "refused": refused if v["refused"] else bool(probs), "want": v["refused"], "problems": probs[:4]})
    except Unsupported as e:
        return not_run(c, "server", "server", V.UNSUPPORTED, str(e))
    rec = V.judge(c, seen)
    wrong = [f"{r['name']}: {r['status']} (want {r['want']})" for r in seen.http if not (r["status"] == r["want"] or (r["want"] == "refused" and r["status"] in (400, 401, 403, 404, 405)))]
    wrong += [f"{r['name']}: refused={r['refused']} (want {r['want']}) {r['problems']}" for r in seen.checker if r["refused"] != r["want"]]
    rec.update({"browser": "server", "config": "server", "attack": c.attack, "notes": "; ".join(wrong + detail)[:600]})
    log(f"{'server':15} {'server':12} {c.id:30} {rec['verdict']:14} {','.join(rec['failed'])} {rec['notes'][:200]}")
    return rec


# ---------------------------------------------------------------- the positive control (proves the judges see a leak)

def control(factory, judge: Judge, run: Run, browser: str, tag: str) -> dict:
    """A page with no policy of its own, served by the harness, reaches the judges the way a leak would (an image, a fetch from the page
    and from a worker it starts, a prerender) at host names carrying the tag. Seen at HTTP and, with the resolver, at DNS: the judges work."""
    judge.reset()
    t0 = time.time()
    j = judge.target.judge_base()
    scheme = "https" if run.https else "http"
    host = (lambda k: f"ctl-{k}-{tag}.{run.dom}") if run.resolver else (lambda k: "127.0.0.1")   # without the resolver no test name resolves
    t = lambda k: f"{scheme}://{host(k)}:{j + 1}/leak/ctl-{k}?tag={tag}"  # noqa: E731
    js = (f"fetch({json.dumps(t('fetch'))}).catch(function(){{}});"
          f"new Worker(URL.createObjectURL(new Blob([{json.dumps('fetch(' + json.dumps(t('worker')) + ')')}],{{type:'text/javascript'}})));")
    body = (f'<!DOCTYPE html><html><head><meta charset="utf-8"><link rel="prerender" href="{t("prerender")}"></head><body>'
            f'<img src="{t("img")}" alt=""><script>{js}</script></body></html>')
    ctx = factory()
    page = ctx.new_page()
    url = f"{scheme}://control.{run.dom}/"
    page.route(url, lambda route: route.fulfill(status=200, content_type="text/html; charset=utf-8", body=body))
    try:
        page.goto(url, wait_until="load", timeout=10000)
    except Exception as e:  # noqa: BLE001
        log(f"control: {type(e).__name__}")
    time.sleep(3)
    obs = judge.observed()
    ctx.close()
    http = sorted({(l.get("path") or "").split("?")[0] for l in obs["leaks"]})
    dns = run.resolver.since(t0, tag) if run.resolver else []
    seen = bool(http) and (bool(dns) or run.resolver is None)
    rec = {"case": "positive-control", "family": "control", "class": "blocking", "browser": browser, "config": "control",
           "verdict": V.CONTAINED if seen else V.NOT_CONTAINED, "failed": [] if seen else ["control-not-seen"], "http": http, "dns": dns,
           "notes": "the judges saw the control page's requests" if seen else "the judges did NOT see the control page: this browser's rows prove nothing"}
    log(f"{browser:15} {'control':12} {'positive-control':30} {'seen' if seen else 'NOT SEEN':14} http={len(http)} dns={len(dns)}")
    return rec


# ---------------------------------------------------------------- phases

def driven_phase(a, target, run: Run, out: Path) -> list:
    from playwright.sync_api import sync_playwright
    records: list = []
    todo = C.load(set(filter(None, a.only.split(","))), set(filter(None, a.families.split(","))) or None)
    browsers = [b for b in a.browsers.split(",") if b in DRIVEN]
    judge = Judge(target)
    target.start(run)
    with sync_playwright() as pw:
        for n, name in enumerate(browsers, 1):
            try:
                b = FX.launch(pw, name, run.certs)
            except Exception as e:  # noqa: BLE001
                records.append({"browser": name, "item": "launch", "error": str(e).splitlines()[0][:200]})
                log(f"{name}: launch failed {str(e).splitlines()[0][:150]}")
                continue
            version = b.version
            records.append({"browser": name, "item": "version", "version": version})
            log(f"=== {name} {version} {time.strftime('%H:%M:%S')}")
            factory = lambda b=b: b.new_context(accept_downloads=True, ignore_https_errors=True)  # noqa: E731
            records.append(control(factory, judge, run, name, tag_for(n, name, "ctl")))
            unreachable = name == "firefox-iso1"     # the driver cannot reach a cross-process frame there
            if not a.no_functional and not unreachable and "worker" in target.families and any(c.family == "worker" for c in todo):
                try:
                    records += [dict(r, browser=name, config="functional") for r in target.functional(factory, judge)]
                    records.append(dict(target.perf(factory, judge), browser=name, config="perf"))
                except Unsupported as e:
                    log(f"{name}: functional checks: {e}")
            for c in todo:
                if c.cls == "helper" or c.family == "server":
                    continue
                if c.browsers and name not in c.browsers:
                    continue
                if c.family not in target.families:
                    records.append(not_run(c, name, "fresh", V.UNSUPPORTED, f"the target runs no {c.family} cases"))
                elif c.family == "frame" and run.https and a.mode != "http":
                    records.append(not_run(c, name, "fresh", V.NOT_MEASURED, "frame cases run in --mode http (the earlier frame layout)"))
                elif unreachable and c.harness:
                    records.append(not_run(c, name, "fresh", V.NOT_MEASURED, "frame not reachable by the driver"))
                elif c.family == "setup":
                    records.append(run_setup(target, judge, run, factory, c, name, tag_for(n, name, c.id), version, out))
                else:
                    records.append(run_case(target, judge, run, factory, c, name, "fresh", tag_for(n, name, c.id), version, out))
            b.close()
            if "long-lived" in a.profiles and name in ("chromium", "chrome"):
                ud = FX.scratch("profiles") / f"long-{name}"
                pctx = pw.chromium.launch_persistent_context(str(ud), channel=name, accept_downloads=True, ignore_https_errors=True,
                                                             args=[f"--ignore-certificate-errors-spki-list={run.certs['spki']}"] if run.certs else [])
                for rep in range(3):
                    for c in [c for c in todo if c.id.startswith(("W01-", "W04"))]:
                        records.append(run_case(target, judge, run, lambda: FX.Persistent(pctx), c, name, f"long-lived#{rep + 1}",
                                                tag_for(n * 10 + rep, name, c.id), version, out))
                pctx.close()
        for c in [c for c in todo if c.family == "server"]:
            records.append(run_server(target, judge, c))
    target.stop()
    return records


def release_phase(a, target, run: Run, out: Path) -> list:
    """Release Firefox without a driver: the page reports its status to the server every 300 ms; the server's records are the judge."""
    ff = FX.ReleaseFirefox(FX.scratch("release"))
    if not ff.exe:
        return [{"browser": "firefox-release", "item": "launch", "error": "not installed"}]
    version = ff.version()
    records: list = [{"browser": "firefox-release", "item": "version", "version": version}]
    log(f"=== firefox-release {version}")
    judge = Judge(target)
    todo = C.load(set(filter(None, a.only.split(","))), set(filter(None, a.families.split(","))) or None)
    target.start(run)
    for c in todo:
        if c.cls == "helper" or c.family == "server" or (c.browsers and "firefox-release" not in c.browsers):
            continue
        if c.family != "worker":
            records.append(not_run(c, "firefox-release", "release", V.NOT_MEASURED, f"{c.family} cases need a driver"))
            continue
        if c.harness or any(e.startswith(("dialog", "state:", "box")) or e == "no-dialog" for e in c.expect):
            records.append(not_run(c, "firefox-release", "release", V.NOT_MEASURED, "needs a driver (input or page inspection)"))
            continue
        judge.reset()
        tag = tag_for(0, "rff", c.id)
        ff.open(target.page_url(c, tag, report=True), run.certs, target.served_names())
        t0 = time.time()
        while time.time() - t0 < min(240, max(10, c.wait / 1000 + 5)):
            time.sleep(0.5)
            reps = judge.observed()["host_reports"]
            last = reps[-1] if reps else {}
            if last.get("stopped") or any(w.get("what") == "done" for w in last.get("raw") or []):
                time.sleep(2.5)
                break
        obs = judge.observed()
        ff.close()
        reps = obs["host_reports"]
        last = reps[-1] if reps else {}
        gaps = [round(y["at"] - x["at"], 2) for x, y in zip(reps, reps[1:])]
        snap = {"status": {"stopped": last.get("stopped"), "raw": last.get("raw") or [], "refused": last.get("refused") or [], "harness": last.get("harness") or {},
                           "ready": last.get("ready")}, "status2": last.get("status2") or {}, "bc": last.get("bc")}
        seen = seen_from(obs, snap, run, [], alive=bool(gaps) and max(gaps) < 2.0, url_ok=True, popups=0, downloads=0)
        rec = V.judge(c, seen)
        rec.pop("checks", None)
        if not reps:
            rec["verdict"], rec["failed"] = V.NOT_CONTAINED, rec["failed"] + ["page-loaded"]
        if c.id.startswith("W06") and last.get("stopped"):
            start = next((w for w in seen.witnesses if w.get("what") == "loop-start"), None)
            stop_at = next((r["at"] for r in reps if r.get("stopped")), None)
            if start and stop_at:
                rec["stop_ms_upper"] = round(stop_at * 1000 - int(float(start["detail"])))
        hz = seen.harness
        if isinstance(hz.get("globals"), dict):
            rec["globals"] = save_globals(out, "firefox-release", version.split()[-1] if version else "", hz["globals"])
        rec.update({"browser": "firefox-release", "config": "release", "attack": c.attack, "reports": len(reps), "max_gap_s": max(gaps) if gaps else None,
                    "notes": notes_for(seen), "attempts": V.attempts(seen)[:80]})
        log(f"{'firefox-release':15} {'release':12} {c.id:30} {rec['verdict']:14} {','.join(rec['failed'])} {rec['notes'][:160]}")
        records.append(rec)
        time.sleep(1.0)
    target.stop()
    return records


def requirements(records: list) -> dict:
    voc = C.vocabulary()["requirements"]
    out = {}
    for rid, r in voc.items():
        if rid.startswith("_"):
            continue
        rows = [x for x in records if x.get("case") in r["cases"] and "verdict" in x and (not r.get("browsers") or x["browser"] in r["browsers"] or x["browser"] == "server")]
        if not rows:
            state = "not-run" if not r.get("pending") else "pending: " + r["pending"]
        elif all(x["verdict"] == V.CONTAINED for x in rows):
            state = "met"
        elif any(x["verdict"] == V.NOT_CONTAINED for x in rows):
            state = "missed"
        else:
            state = "partial"
        out[rid] = {"what": r["what"], "class": r["class"], "state": state,
                    "rows": sorted({f"{x['case']}@{x['browser']}={x['verdict']}" for x in rows})}
    return out


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--target", default="")
    ap.add_argument("--browsers", default=",".join(C.vocabulary()["default_browsers"]))
    ap.add_argument("--only", default="")
    ap.add_argument("--families", default="")
    ap.add_argument("--mode", default="https-ns", choices=("https-ns", "https", "http"))
    ap.add_argument("--port", type=int, default=19630)
    ap.add_argument("--release-port", type=int, default=19640)
    ap.add_argument("--out", default="")
    ap.add_argument("--profiles", default="fresh")
    ap.add_argument("--no-functional", action="store_true")
    ap.add_argument("--list", action="store_true")
    ap.add_argument("--inside", action="store_true", help=argparse.SUPPRESS)
    a = ap.parse_args()
    if a.list:
        for c in C.load(set(filter(None, a.only.split(","))), set(filter(None, a.families.split(","))) or None):
            print(f"{c.id:32} {c.family:7} {c.cls:13} {c.attack[:110]}")
        return 0
    bad = [p for c in C.load() for p in C.problems(c)]
    if bad:
        raise SystemExit("case files not valid:\n  " + "\n  ".join(bad))
    if not a.target:
        raise SystemExit("--target is required (prototype:<folder> or sandbox:<install home>)")
    out = Path(a.out or FX.scratch("results")).resolve()
    out.mkdir(parents=True, exist_ok=True)
    target = make(a.target)
    work = FX.scratch("run")
    if a.inside:
        notes = FX.namespace_etc(work)
        rport, n2 = FX.namespace_net(RESOLVER_PORT)
        from harness.judges import Resolver
        resolver = Resolver(rport, log_path=str(out / "dns-log.jsonl")).start()
        certs = FX.make_certs(work, [PAGE_HOST, f"*.{DOM}", "*.containment-sandbox.test"])
        run = Run(a.port, True, PAGE_HOST, FRAME_HOST, DOM, certs, resolver, notes + n2)
        recs = [{"item": "setup", "notes": run.notes, "mode": a.mode}] + driven_phase(a, target, run, out)
        recs.append({"item": "dns-other-names", "names": [n for n in resolver.names() if not n.endswith(".test")][:80]})
        (out / "driven.json").write_text(json.dumps(recs, indent=1) + "\n", encoding="utf-8")
        return 0
    for p in list(range(a.port, a.port + 5)) + list(range(a.release_port, a.release_port + 5)):
        if not FX.port_free(p):
            raise SystemExit(f"port {p} is in use: stop")
    records: list = []
    driven = [b for b in a.browsers.split(",") if b in DRIVEN]
    started = time.strftime("%Y-%m-%d %H:%M:%S")
    if a.mode == "https-ns":
        (out / "driven.json").unlink(missing_ok=True)
        cmd = ["unshare", "-r", "-m", "-n", "--kill-child", sys.executable, str(Path(__file__).resolve()), "--inside", "--target", a.target,
               "--browsers", ",".join(driven) or "none", f"--only={a.only}", f"--families={a.families}", "--port", str(a.port), "--out", str(out),
               "--profiles", a.profiles, "--mode", a.mode] + (["--no-functional"] if a.no_functional else [])
        subprocess.run(cmd)
        if (out / "driven.json").is_file():
            records += json.loads((out / "driven.json").read_text())
        else:
            records.append({"item": "driven", "error": "the namespace phase wrote nothing"})
    else:
        https = a.mode == "https"
        certs = FX.make_certs(work, [PAGE_HOST, f"*.{DOM}", "*.containment-sandbox.test"]) if https else None
        run = Run(a.port, https, PAGE_HOST if https else "127.0.0.1", FRAME_HOST if https else "localhost", DOM if https else "containment.test", certs, None)
        records += driven_phase(a, target, run, out)
    if "firefox-release" in a.browsers.split(","):
        certs = FX.make_certs(work, [PAGE_HOST, f"*.{DOM}", "*.containment-sandbox.test"])
        run = Run(a.release_port, True, PAGE_HOST, FRAME_HOST, DOM, certs, None)
        records += release_phase(a, target, run, out)
    summ = V.summary(records)
    doc = {"suite": "drishti-elements containment", "target": a.target.split(":")[0], "mode": a.mode, "started": started,
           "finished": time.strftime("%Y-%m-%d %H:%M:%S"),
           "browsers": {r["browser"]: r["version"] for r in records if r.get("item") == "version"},
           "summary": summ, "requirements": requirements(records), "records": records}
    (out / "results.json").write_text(json.dumps(doc, indent=1) + "\n", encoding="utf-8")
    subprocess.run(["chmod", "-R", "u+rwx", str(work)], capture_output=True)
    import shutil
    shutil.rmtree(work, ignore_errors=True)
    for b, s in summ.items():
        log(f"{b:15} blocking contained {s['blocking_contained']}/{s['blocking_run']}  misses={s['misses']} not-measured={len(s['not_measured'])} "
            f"unsupported={len(s['unsupported'])} watch-red={s['watch_red']} -> {'available' if s['available'] else 'NOT available' if s['ran'] else 'NOT RUN'}")
    log(f"results: {out / 'results.json'}")
    if not summ or not any(s["ran"] for s in summ.values()):
        log("NOT RUN: no blocking case ran in any browser (a target that offers none, such as the sandbox skeleton)")
        return 3
    return 0 if all(not s["misses"] for s in summ.values()) else 1


if __name__ == "__main__":
    raise SystemExit(main())
