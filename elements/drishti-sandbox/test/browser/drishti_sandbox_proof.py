# Drishti Elements
#
# Copyright (c) 2026 Ashutosh Sinha.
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

"""drishti-sandbox in a real browser, on two https sites (one listener, two host names, a throw-away CA), as contract 1.0 asks: the page
on app.sbx-host.test loads the host library from this repository; the frame document is built byte for byte as section 4.4 says, with
its policy header, on frame.sbx-frames.test, served only to a cookie-free cross-site frame request. Cases: mount and paint, a drag of a
point at the browser's frame rate (patches, state and the effect runner), the Stop button, and the stop cases (a barred element, a busy
loop, no ready, a flood). A stand-in for the server's four routes; no Drishti server, no data.

  python elements/drishti-sandbox/test/browser/drishti_sandbox_proof.py [--port 19630] [--browser chromium] [--out results.json]
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import secrets
import shutil
import ssl
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, parse_qs

LIB = Path(__file__).resolve().parents[2]            # elements/drishti-sandbox
REPO = LIB.parents[1]
PAGE_HOST, FRAME_HOST = "app.sbx-host.test", "frame.sbx-frames.test"
SCRATCH = Path(os.environ.get("TMPDIR") or (Path.home() / "drishti-bench-scratch" / "tmp")) / "drishti-sandbox-proof"

CURVE = r"""
(function () {
  var h = drishti.h, W = 520, H = 200, PAD = 30, LO = 3, HI = 5, points = [], current = null, top = 0, moves = 0;
  function y(v) { return H - PAD - (v - LO) / (HI - LO) * (H - 2 * PAD); }
  function val(py) { return LO + (H - PAD - py) / (H - 2 * PAD) * (HI - LO); }
  function view() {
    var step = (W - 2 * PAD) / Math.max(1, points.length - 1);
    return h('div', { class: 'dr-panel' },
      h('div', { class: 'dr-row dr-gap' }, h('span', { class: 'dr-strong' }, 'Curve'), h('span', { class: 'dr-muted' }, 'moves ' + moves)),
      h('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, class: 'dr-chart', ref: 'chart' },
        h('polyline', { class: 'dr-line', points: points.map(function (p, i) { return (PAD + i * step) + ',' + y(p.value).toFixed(1); }).join(' ') }),
        points.map(function (p, i) {
          return h('circle', { key: p.tenor, id: 'pt-' + p.tenor, class: current === p ? 'dr-pt dr-pt-active' : 'dr-pt', cx: PAD + i * step, cy: y(p.value).toFixed(1), r: 8,
            capture: true, prevent: true, on: { pointerdown: function () { current = p; drishti.render(view()); }, pointermove: move, pointerup: release } });
        })));
  }
  function move(e) { if (!current) { return; } moves++; current.value = Math.round(Math.min(HI, Math.max(LO, val(e.y - top))) * 100) / 100; drishti.render(view()); }
  function release() {
    if (!current) { return; }
    var p = current; current = null; drishti.render(view());
    drishti.state.set('picked', p.value);
    drishti.emit('pick', { tenor: p.tenor, value: p.value });
  }
  drishti.read('curve').then(function (r) {
    points = r.rows.map(function (row) { return { tenor: row.tenor, value: row.value }; });
    drishti.render(view()); drishti.size(H + 60);
    setTimeout(function () { drishti.measure('chart').then(function (b) { if (b) { top = b.y; } }); }, 50);
  });
  drishti.ready();
})();
"""
BUNDLES = {
    "curve": CURVE,
    "barred": "drishti.ready(); setTimeout(function () { postMessage({ t: 'patch', seq: 1, ops: [['c', 1, 'iframe']] }); }, 300);",
    "busy": "drishti.ready(); setTimeout(function () { for (;;) {} }, 300);",
    "noready": "/* never says ready */",
    "flood": "drishti.ready(); setTimeout(function () { for (var i = 0; i < 100000; i++) { postMessage({ t: 'beat' }); } }, 300);",
    "stop": "drishti.ready(); drishti.render(drishti.h('p', null, 'running'));",
}
PANEL = {"id": "curve", "alt": "A yield curve whose points can be dragged", "why": "Dragging points of a curve is not a Core panel",
         "reads": ["curve"], "state": {"in": {}, "out": {"picked": "number"}}, "emits": {"pick": {"tenor": "text", "value": "number"}},
         "actions": [], "height": 120}
LIMITS = {"startMs": 3000, "beatMs": 2000, "messageBytes": 1048576, "messagesPerSecond": 50, "floodDrops": 100, "oversizeStop": 3,
          "minHeight": 60, "maxHeight": 480, "gestureMs": 5000, "approveDelayMs": 600}
PERMISSIONS = ("camera=(), microphone=(), geolocation=(), usb=(), serial=(), hid=(), bluetooth=(), payment=(), clipboard-read=(), "
               "clipboard-write=(), display-capture=(), fullscreen=(), publickey-credentials-get=()")


def sha_b64(text: str) -> str:
    return "'sha256-" + base64.b64encode(hashlib.sha256(text.encode("utf-8")).digest()).decode() + "'"


def inert(obj) -> str:
    return (json.dumps(obj, separators=(",", ":")).replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")
            .replace("\u2028", "\\u2028").replace("\u2029", "\\u2029"))


def frame_document(bundle: str, page_origin: str, mid: str) -> tuple[bytes, str]:
    """The frame document and its policy, as contract 4.4 writes them."""
    nodes = (LIB / "frame" / "drishti_sandbox_nodes.js").read_text(encoding="utf-8")   # the first script: the one node builder
    js = (LIB / "frame" / "drishti_sandbox_frame.js").read_text(encoding="utf-8")
    css = (LIB / "frame" / "drishti_sandbox_frame.css").read_text(encoding="utf-8")
    prelude = (LIB / "frame" / "drishti_sandbox_worker.js").read_text(encoding="utf-8")
    vocab = json.loads((LIB / "contract" / "drishti_render-vocabulary-1.json").read_text(encoding="utf-8"))
    for k in ("_comment", "never", "specialKinds"):
        vocab.pop(k, None)
    text = prelude + "\n;\n" + bundle
    digest = hashlib.sha256(text.encode("utf-8")).hexdigest()
    config = {"contract": "1.0", "mid": mid, "hostOrigin": page_origin, "bundle": "sha256:" + hashlib.sha256(bundle.encode()).hexdigest(),
              "limits": dict(vocab["limits"], beatMs=2000, startMs=3000, gestureMs=5000)}
    doc = ('<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>' + PANEL["alt"] + '</title><style>' + css + '</style></head>'
           '<body><div id="root"></div>'
           '<script type="application/json" id="drishti-config">' + inert(config) + '</script>'
           '<script type="application/json" id="drishti-vocabulary">' + inert(vocab) + '</script>'
           '<script type="application/json" id="drishti-bundle" data-sha256="' + digest + '">' + inert(text) + '</script>'
           '<script>' + nodes + '</script><script>' + js + '</script></body></html>')
    policy = ("default-src 'none'; script-src " + sha_b64(nodes) + " " + sha_b64(js) + "; worker-src blob:; style-src " + sha_b64(css) + "; img-src 'none'; font-src 'none'; "
              "connect-src 'none'; media-src 'none'; object-src 'none'; frame-src 'none'; child-src 'none'; manifest-src 'none'; form-action 'none'; "
              "base-uri 'none'; frame-ancestors " + page_origin + "; sandbox allow-scripts; require-trusted-types-for 'script'; "
              "trusted-types drishti-boot; webrtc 'block'")
    return doc.encode("utf-8"), policy


PAGE = """<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>drishti-sandbox proof</title>
<link rel="stylesheet" href="/css/drishti_tokens.css"><link rel="stylesheet" href="/elements/drishti-sandbox/drishti_sandbox.css"></head><body><main id="host"></main>
<script type="module" src="/elements/drishti-sandbox/test/browser/drishti_sandbox_proof_page.mjs"></script></body></html>"""


class State:
    def __init__(self) -> None:
        self.tokens: dict[str, dict] = {}
        self.frames: list[dict] = []
        self.lock = threading.Lock()


def make_handler(state: State, port: int):
    page_origin, frame_origin = f"https://{PAGE_HOST}:{port}", f"https://{FRAME_HOST}:{port}"

    class H(BaseHTTPRequestHandler):
        def log_message(self, *a):  # quiet
            pass

        def send(self, code: int, body: bytes, ctype: str, headers: dict | None = None) -> None:
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            for k, v in (headers or {}).items():
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(body)

        def host(self) -> str:
            return (self.headers.get("Host") or "").split(":")[0]

        def do_GET(self) -> None:  # noqa: N802
            u = urlsplit(self.path)
            if self.host() == FRAME_HOST:
                return self.frame(u.path)
            if self.host() != PAGE_HOST:
                return self.send(404, b"", "text/plain")
            if u.path == "/":
                csp = (f"default-src 'self'; script-src 'self'; style-src 'self'; frame-src {frame_origin}/frame/; connect-src 'self'; "
                       "object-src 'none'; base-uri 'none'")
                return self.send(200, PAGE.encode(), "text/html; charset=utf-8", {"Content-Security-Policy": csp})
            if u.path == "/api/genui/sandbox/status":
                return self.json({"ok": True, "contract": "1.0", "origin": frame_origin,
                                  "browsers": [{"family": "chromium", "min": 120}, {"family": "firefox", "min": 120}]})
            f = (REPO / u.path.lstrip("/")).resolve()
            if REPO in f.parents and f.is_file() and f.suffix in (".js", ".mjs", ".css", ".json"):
                ctype = {".css": "text/css", ".json": "application/json"}.get(f.suffix, "text/javascript")
                return self.send(200, f.read_bytes(), ctype + "; charset=utf-8")
            self.send(404, b"", "text/plain")

        def json(self, obj) -> None:
            self.send(200, json.dumps(obj).encode(), "application/json")

        def do_POST(self) -> None:  # noqa: N802
            if self.host() != PAGE_HOST or self.headers.get("Origin") != page_origin:
                return self.send(403, b"BR-403", "text/plain")
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length") or 0)) or b"{}")
            u = urlsplit(self.path)
            if u.path == "/api/genui/sandbox/mount":
                case = body.get("app", "")
                if case not in BUNDLES:
                    return self.json({"ok": False, "code": "SBX-107", "error": "no such panel"})
                mid = base64.urlsafe_b64encode(secrets.token_bytes(16)).decode().rstrip("=")[:22]
                tok = secrets.token_urlsafe(32)
                with state.lock:
                    state.tokens[tok] = {"case": case, "mid": mid, "used": False}
                panel = dict(PANEL, bundle="sha256:" + hashlib.sha256(BUNDLES[case].encode()).hexdigest())
                return self.json({"ok": True, "contract": "1.0", "mid": mid, "frame": f"{frame_origin}/frame/v1/{tok}", "panel": panel,
                                  "review": "approved", "limits": LIMITS})
            if u.path == "/api/genui/sandbox/bridge":
                if body.get("call") == "read" and body.get("name") == "curve":
                    rows = [{"tenor": t, "value": v} for t, v in (("1Y", 3.6), ("2Y", 3.8), ("5Y", 4.0), ("10Y", 4.2), ("30Y", 4.4))]
                    return self.json({"ok": True, "rows": rows, "total": len(rows)})
                return self.json({"ok": False, "code": "BR-403", "error": "not declared"})
            self.json({"ok": False, "code": "BR-400", "error": "unknown"})

        def frame(self, path: str) -> None:
            site, dest = self.headers.get("Sec-Fetch-Site"), self.headers.get("Sec-Fetch-Dest")
            rec = {"site": site, "dest": dest, "cookie": bool(self.headers.get("Cookie")), "auth": bool(self.headers.get("Authorization"))}
            with state.lock:
                state.frames.append(rec)
            if self.command != "GET" or not path.startswith("/frame/v1/"):
                return self.send(404, b"FRAME-404", "text/plain")
            if site != "cross-site" or dest != "iframe" or rec["cookie"] or rec["auth"]:
                return self.send(403, b"FRAME-403", "text/plain")
            tok = path[len("/frame/v1/"):]
            with state.lock:
                t = state.tokens.get(tok)
                if not t or t["used"]:
                    return self.send(409 if t else 403, b"FRAME-409" if t else b"FRAME-401", "text/plain")
                t["used"] = True
            doc, policy = frame_document(BUNDLES[t["case"]], page_origin, t["mid"])
            self.send(200, doc, "text/html; charset=utf-8", {"Content-Security-Policy": policy, "Referrer-Policy": "no-referrer",
                                                             "X-Content-Type-Options": "nosniff", "Cross-Origin-Opener-Policy": "same-origin",
                                                             "Permissions-Policy": PERMISSIONS})
    return H


def make_certs() -> dict:
    d = SCRATCH / "tls"
    shutil.rmtree(d, ignore_errors=True)
    d.mkdir(parents=True)
    (d / "ca.cnf").write_text("[req]\ndistinguished_name=dn\n[dn]\n[ext]\nbasicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign,cRLSign\n")
    (d / "leaf.cnf").write_text("basicConstraints=CA:FALSE\nkeyUsage=digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\n"
                                f"subjectAltName=DNS:{PAGE_HOST},DNS:{FRAME_HOST}\n")
    for st in (["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", "ca.key", "-out", "ca.pem", "-days", "1", "-subj", "/CN=sandbox proof CA",
                "-config", "ca.cnf", "-extensions", "ext"],
               ["openssl", "req", "-newkey", "rsa:2048", "-nodes", "-keyout", "leaf.key", "-out", "leaf.csr", "-subj", f"/CN={PAGE_HOST}"],
               ["openssl", "x509", "-req", "-in", "leaf.csr", "-CA", "ca.pem", "-CAkey", "ca.key", "-CAcreateserial", "-out", "leaf.pem", "-days", "1",
                "-extfile", "leaf.cnf"]):
        r = subprocess.run(st, cwd=d, capture_output=True, text=True)
        if r.returncode:
            raise SystemExit("openssl failed: " + r.stderr.strip()[:300])
    (d / "chain.pem").write_text((d / "leaf.pem").read_text() + (d / "ca.pem").read_text())
    pub = subprocess.run(["openssl", "x509", "-in", str(d / "leaf.pem"), "-pubkey", "-noout"], capture_output=True).stdout
    der = subprocess.run(["openssl", "pkey", "-pubin", "-outform", "der"], input=pub, capture_output=True).stdout
    return {"chain": str(d / "chain.pem"), "key": str(d / "leaf.key"), "spki": base64.b64encode(hashlib.sha256(der).digest()).decode()}


def run(port: int, browser: str) -> dict:
    from playwright.sync_api import sync_playwright
    certs = make_certs()
    state = State()
    srv = ThreadingHTTPServer(("127.0.0.1", port), make_handler(state, port))
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(certs["chain"], certs["key"])
    srv.socket = ctx.wrap_socket(srv.socket, server_side=True)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"https://{PAGE_HOST}:{port}/"
    results: dict = {"browser": browser, "cases": {}}
    try:
        with sync_playwright() as pw:
            b = pw.chromium.launch(args=[f"--ignore-certificate-errors-spki-list={certs['spki']}",
                                         f"--host-resolver-rules=MAP {PAGE_HOST} 127.0.0.1, MAP {FRAME_HOST} 127.0.0.1"])
            results["version"] = b.version
            for case in ("curve", "stop", "barred", "busy", "noready", "flood"):
                page = b.new_page()
                errors: list[str] = []
                page.on("pageerror", lambda e: errors.append(str(e)[:200]))
                page.goto(base + "?case=" + case)
                page.wait_for_function("window.__proof && window.__proof.mounted", timeout=10000)
                out: dict = {}
                if case == "curve":
                    page.wait_for_function("window.__proof.status && window.__proof.status.ready", timeout=8000)
                    fr = next(f for f in page.frames if f.url.startswith(f"https://{FRAME_HOST}"))
                    fr.wait_for_selector("#u-pt-5Y", timeout=8000)
                    box = page.locator("iframe").bounding_box()
                    pt = fr.locator("#u-pt-5Y").bounding_box()
                    x, y0 = pt["x"] + pt["width"] / 2, pt["y"] + pt["height"] / 2
                    page.mouse.move(x, y0)
                    page.mouse.down()
                    t0 = time.time()
                    steps = 240
                    for i in range(steps):
                        page.mouse.move(x, y0 - 60 * (i / steps))
                        page.wait_for_timeout(16)
                    page.mouse.up()
                    dt = time.time() - t0
                    page.wait_for_timeout(400)
                    moves = int(fr.locator(".dr-muted").inner_text().split()[-1])
                    out = {"frame_box": box, "moves": moves, "seconds": round(dt, 2), "moves_per_second": round(moves / dt, 1),
                           "store": page.evaluate("window.__proof.store"), "effects": page.evaluate("window.__proof.effects"),
                           "stopped": page.evaluate("window.__proof.status.stopped")}
                    out["ok"] = moves > 100 and out["store"].get("picked") is not None and len(out["effects"]) == 1 and out["stopped"] is None
                elif case == "stop":
                    page.wait_for_function("window.__proof.status && window.__proof.status.ready", timeout=8000)
                    page.keyboard.press("Tab")
                    page.focus(".drishti-sbx-stop")
                    page.keyboard.press("Enter")
                    page.wait_for_timeout(200)
                    out = page.evaluate("({stopped: window.__proof.status.stopped, frames: document.querySelectorAll('iframe').length, alt: !!document.querySelector('.drishti-sbx-alt')})")
                    out["ok"] = out["stopped"] and out["stopped"]["code"] == "SBX-200" and out["frames"] == 0 and out["alt"]
                else:
                    want = {"barred": ("SBX-207", "REN-420"), "busy": ("SBX-207", "REN-408"), "noready": ("SBX-207", "REN-409"), "flood": ("SBX-207", "REN-429")}[case]
                    t0 = time.time()
                    page.wait_for_function("window.__proof.status && window.__proof.status.stopped", timeout=10000)
                    out = page.evaluate("({stopped: window.__proof.status.stopped, frames: document.querySelectorAll('iframe').length, alt: !!document.querySelector('.drishti-sbx-alt')})")
                    out["seconds_to_stop"] = round(time.time() - t0, 2)
                    s = out["stopped"]
                    hit = (s["code"] == want[0] and want[1] in s["reason"]) or (case == "noready" and s["code"] == "SBX-201")
                    out["ok"] = hit and out["frames"] == 0 and out["alt"]
                    t1 = time.time(); page.evaluate("1"); out["page_responsive_ms"] = round((time.time() - t1) * 1000)
                out["page_errors"] = errors
                results["cases"][case] = out
                page.close()
            b.close()
    finally:
        srv.shutdown()
    results["frame_requests"] = state.frames
    results["frame_requests_ok"] = all(f["site"] == "cross-site" and f["dest"] == "iframe" and not f["cookie"] for f in state.frames)
    results["ok"] = results["frame_requests_ok"] and all(c.get("ok") for c in results["cases"].values())
    return results


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=19630)
    ap.add_argument("--browser", default="chromium")
    ap.add_argument("--out", default=str(SCRATCH / "results.json"))
    a = ap.parse_args()
    if not 19630 <= a.port <= 19634:
        raise SystemExit("ports 19630-19634 only")
    res = run(a.port, a.browser)
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    Path(a.out).write_text(json.dumps(res, indent=1))
    print(json.dumps({k: v for k, v in res.items() if k != "frame_requests"}, indent=1)[:6000])
    return 0 if res["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
