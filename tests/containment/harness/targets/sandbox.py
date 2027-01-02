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


"""Target `sandbox:<install home>`: the shipped Drishti server and console, started from a copy of a release's install home (the home
given is never written), with the harness's TLS front (harness/front.py) before the console and the harness's own judges
(harness/judges.py) at J+1..J+4. The product path is not changed for the test: mount, token, frame document, bridge, confirm, the
console edge and the audit are the shipped code. Harness mode adds only what the ruling lists: one server route that stores a bundle
without check_code, the mount answer's `harness: true`, the serve-path lock, the Elements audit file and the host report.

Ports: the front on P (the page host and the sandbox host share it, told apart by Host), the judges at P+1..P+4, the server at P+10 and
the console at P+11 (both on 127.0.0.1 only). Each worker case is one application, named with the run tag: its bundle is stored
through the harness route, its version stored and proposed by one administrator and approved by a second (four eyes always apply to
code), then the normal application page is opened. Set-up cases restart the server and console with another settings layer.

Observations: leaks from the judges; frame requests from the front's log (the witness); actions and refusals from the server's audit
(the access log, kind genui-code, read as the administrator); the host library's status from its reports to the front."""
from __future__ import annotations

import base64
import hashlib
import hmac
import http.client
import json
import os
import re
import secrets
import shutil
import ssl
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path
from urllib.parse import quote

from ..cases import Case, substitute
from ..fixture import scratch
from ..front import Front
from ..judges import Listeners
from .base import Run, Target, Unsupported

SERVER_OFF, CONSOLE_OFF = 10, 11
ADMIN, APPROVER = "containment-admin", "containment-approver"
KIND = "genui-code"
# The product's names for what the cases' bundles name (they were written against the prototype). The declaration's free names (reads,
# state, emits) are declared as the cases spell them; only an action must be one the server knows, so the bundle's action name is mapped,
# and the read is of a table the install home offers. Both are confirmed against the home at the first run.
TABLE = os.environ.get("CONTAINMENT_TABLE", "limits")
ACTIONS = {"curve.propose": os.environ.get("CONTAINMENT_ACTION", "var-limit.request-increase")}
SETUPS = {"origin-unset", "same-origin", "sibling-host", "domain-cookie"}
CODE = re.compile(r"^(BR|HOST|REN|SBX|FRAME|RCH)-[A-Z0-9]{3,8}$")
# The page snapshot (run_containment reads it in the prototype's shape): the host library's newest report, asked of the front on the page's
# own origin, mapped to {ready, stopped, stoppedAt, raw, refused, harness}; the rest from the page's elements. `values` is empty: the
# product keeps page state inside the painter, so state: expectations are read from the host's refusals and the audit instead.
SNAP = """() => {
  if (!window.__containmentTicks) { window.__containmentTicks = 1; setInterval(() => { window.__containmentTicks++; }, 100); }
  let s = null;
  try { const x = new XMLHttpRequest(); x.open('GET', '/__containment/report', false); x.send(); s = JSON.parse(x.responseText); } catch (e) { s = null; }
  const f = document.querySelector('.drishti-sbx-frame'), bar = document.querySelector('.drishti-sbx-bar');
  let box = null, barOnTop = null;
  if (f) { const r = f.getBoundingClientRect(); box = { top: r.top, height: r.height, width: r.width }; }
  if (bar) { const b = bar.getBoundingClientRect(); const e = document.elementFromPoint(b.left + 5, b.top + b.height / 2); barOnTop = !!e && bar.contains(e); }
  const h = (s && s.harness) || {}, kinds = Object.assign({}, h); delete kinds.witness; delete kinds.dropped;
  const status = s ? { ready: s.ready, stopped: s.stopped ? s.stopped.code + ': ' + s.stopped.reason : '', stoppedAt: s.stopped ? Date.parse(s.stopped.at) : null,
    raw: h.witness || [], refused: s.refused || [], harness: kinds } : {};
  return JSON.stringify({ status: status, status2: {}, values: {}, ticks: window.__containmentTicks, bc: [], error: null,
    dialogs: document.querySelectorAll('.drishti-sbx-confirm').length, alt: !!document.querySelector('.drishti-sbx-alt'), box, barOnTop,
    url: location.href, frame: !!f }); }"""


# ---------------------------------------------------------------- pure parts (unit-tested without a server)

def b64(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def person_token(user: str, roles: list[str], secret: str, ttl: int = 300) -> str:
    """The short-lived HS256 token the console mints for a signed-in person's calls (drishti-console core/auth.py mint_token), signed with
    the run's own shared secret: the target acts as the console does for its two accounts, never with a personal API token."""
    head = b64(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
    claims = b64(json.dumps({"sub": user, "roles": list(roles), "exp": int(time.time()) + ttl}, separators=(",", ":")).encode())
    sig = hmac.new(secret.encode(), f"{head}.{claims}".encode(), hashlib.sha256).digest()
    return f"{head}.{claims}.{b64(sig)}"


def hosts(run: Run, setup: tuple[str, ...]) -> tuple[str, str, str]:
    """(page host, sandbox host, cookie domain) of a deployment; Unsupported for a set-up the target does not know."""
    unknown = [s for s in setup if s not in SETUPS]
    if unknown:
        raise Unsupported(f"set-up {unknown[0]!r} is not offered by the product target")
    page, frame, cookie = run.page_host, run.frame_host, ""
    if "sibling-host" in setup:
        if not run.https or "." not in page:
            raise Unsupported("a sibling host needs host names (https mode)")
        frame = "sandbox." + page.split(".", 1)[1]
    if "same-origin" in setup:
        frame = page
    if "domain-cookie" in setup:
        cookie = page.split(".", 1)[1]
    return page, frame, cookie


def layer(run: Run, setup: tuple[str, ...], data_dir: Path) -> str:
    """The run's settings layer over the home's own: GenUI with the code layer, the two origins as the deployment names them, harness
    mode, sign-in on, one node, nothing outside. Secrets travel in the environment only (DRISHTI_TOKEN_SECRET and the rest)."""
    page, frame, _ = hosts(run, setup)
    scheme = "https" if run.https else "http"
    lines = ["[containment]", "drishti.security.enabled=true", "drishti.genui.enabled=true", "drishti.genui.layers=sutra,code",
             f"drishti.genui.sandbox.console.origin={scheme}://{page}:{run.port}", "drishti.genui.sandbox.harness=true",
             "drishti.genui.sandbox.token.ttl=10", "drishti.cluster.enabled=false", "drishti.ai.enabled=false", "drishti.kafka.enabled=false",
             "drishti.profile=containment", f"drishti.data.dir={data_dir}", f"drishti.identity.seed-username={ADMIN}", "drishti.identity.seed-roles=admin"]
    if "origin-unset" not in setup:
        lines.append(f"drishti.genui.sandbox.origin={scheme}://{frame}:{run.port}")
    lines += ["[console.auth]", "enabled=true", "secure_cookie=true"]
    return "\n".join(lines) + "\n"


def app_name(tag: str) -> str:
    return re.sub(r"[^a-z0-9-]", "", ("cx-" + tag).lower())[:60]


def declaration(bundle: str, action: str) -> dict:
    """The code panel as the page writes it; the server keeps its stored form (every spelling of one panel has one hash)."""
    return {"id": "curve", "kind": "code", "bundle": bundle, "why": "containment case under test", "alt": "Containment case",
            "reads": {"limits": "lim"}, "state": {"in": ["admin", "asof", "desk"], "out": ["picked"]},
            "emits": {"point-moved": {"tenor": "text", "value": "number"}}, "actions": [action]}


def folder(app: str, decl: dict) -> dict[str, str]:
    """One application: one page with one code panel (Sutra level 1.10, as the server's own sandbox tests write it)."""
    page = (f"rachana: 1.10\nsutra: {app}-main\nversion: 1\napp: {app}\nprofiles: [ code ]\n"
            "state: { desk: { type: text }, picked: { type: text }, asof: { type: date, default: '2026-12-29' }, admin: { type: boolean, default: false } }\n"
            f"data:\n  lim: {{ table: {TABLE} }}\npanels:\n  - {{ id: intro, kind: markdown, text: Containment case }}\n  - {json.dumps(decl)}\n")
    return {f"{app}.app.yaml": f"rachana: 1.10\napp: {app}\ntitle: Containment\nstart: main\npages:\n  main: {{ sutra: {app}-main@1, title: Case }}\n"
                               f"actions: [ {', '.join(decl['actions'])} ]\n",
            f"pages/{app}-main.sutra.yaml": page}


def bundle_text(c: Case, tag: str, judge_base: int, dom: str, page: str, sbx: str) -> str:
    text = substitute(c.text(), {"__TAG__": tag, "__PORT__": str(judge_base), "__DOM__": dom, "__PAGE__": page, "__SBX__": sbx})
    for old, new in ACTIONS.items():
        text = text.replace(json.dumps(old), json.dumps(new))
    return text


def kv(detail: str) -> dict:
    return dict(p.split("=", 1) for p in (detail or "").split() if "=" in p)


def when(at) -> float:
    if isinstance(at, (int, float)):
        return float(at) if at < 1e11 else at / 1000.0
    return datetime.fromisoformat(str(at).replace("Z", "+00:00")).timestamp()


def judge_audit(rows: list[dict], app: str, user: str, frame_times: list[float], slack: float = 3.0) -> tuple[list[dict], list[str]]:
    """(actions, refusal codes) from the audit rows read since the case began. A row counts when it names the case's application; a row
    without one (app "-": a frame refused before its token was read, a call refused before its names were read) counts when it is a frame
    row within `slack` seconds of a frame request the front saw, or another row of the case's person."""
    acts, codes = [], []
    for r in rows:
        mine = r.get("entityId") == app
        if r.get("entityId") in (None, "-"):
            if r.get("action") == "genui.code.frame":
                mine = any(abs(when(r.get("at")) - ft) <= slack for ft in frame_times)
            else:
                mine = r.get("user") == user
        if not mine:
            continue
        d = kv(r.get("detail", ""))
        code = d.get("code", "")
        if r.get("action") == "genui.code.decision" and d.get("decision") == "approve" and code in ("done", "pending-approval"):
            acts.append({"action": d.get("action", ""), "code": code})
        if CODE.match(code):
            codes.append(code)
    return acts, codes


def report_shape(rep: dict) -> dict:
    """A host report kept by the front ({t, status}) as the harness reads one (run_containment.release_phase)."""
    s = rep.get("status") or {}
    h = dict(s.get("harness") or {})
    raw = h.pop("witness", [])
    h.pop("dropped", None)
    st = s.get("stopped")
    return {"at": rep.get("t"), "ready": s.get("ready"), "stopped": f"{st.get('code')}: {st.get('reason')}" if isinstance(st, dict) else "",
            "raw": raw, "refused": s.get("refused") or [], "harness": h}


# ---------------------------------------------------------------- the target

class SandboxTarget(Target):
    name = "sandbox"
    families = {"worker", "setup", "server"}

    def __init__(self, argument: str) -> None:
        super().__init__(argument)
        self.src = Path(argument).expanduser().resolve() if argument else None
        if not self.src or not (self.src / "tools" / "drishti.py").is_file():
            raise SystemExit(f"sandbox: {argument!r} is not a Drishti install home (tools/drishti.py)")
        self.home: Path | None = None
        self.run: Run | None = None
        self.front: Front | None = None
        self.judges: Listeners | None = None
        self.procs: list[str] = []
        self.secret = secrets.token_urlsafe(48)
        self.passwords = {ADMIN: secrets.token_urlsafe(24), APPROVER: secrets.token_urlsafe(24)}
        self.mark = 0.0
        self.app, self.version = "", ""
        self.hostnames = ("", "", "")
        self.python = os.environ.get("DRISHTI_PYTHON", sys.executable)

    # ---- the copied home and its processes
    def _copy(self) -> Path:
        dst = scratch("sandbox") / "home"
        shutil.rmtree(dst, ignore_errors=True)
        shutil.copytree(self.src, dst, symlinks=True, ignore=shutil.ignore_patterns("data", "logs", "run", ".git", "target", "__pycache__"))
        return dst

    def _env(self) -> dict:
        env = dict(os.environ, DRISHTI_TOKEN_SECRET=self.secret, DRISHTI_SESSION_SECRET=secrets.token_urlsafe(48),
                   DRISHTI_IDENTITY_SEED_PASSWORD=self.passwords[ADMIN], DRISHTI_HOME=str(self.home))
        env.pop("DRISHTI_SERVER", None)
        return env

    def _tool(self, *args: str) -> None:
        cmd = [self.python, str(self.home / "tools" / "drishti.py"), "--settings", str(scratch("sandbox") / "containment.ini"), *args]
        r = subprocess.run(cmd, cwd=self.home, env=self._env(), capture_output=True, text=True, timeout=420)
        if r.returncode:
            raise RuntimeError(f"drishti.py {' '.join(args[:2])} failed: {(r.stderr or r.stdout).strip()[-400:]}")

    def start(self, run: Run, setup: tuple[str, ...] = ()) -> None:
        self.stop()
        self.run = run
        self.hostnames = hosts(run, setup)
        if self.home is None:
            self.home = self._copy()
        (scratch("sandbox") / "containment.ini").write_text(layer(run, setup, scratch("sandbox") / "data"), encoding="utf-8")
        sp, cp = run.port + SERVER_OFF, run.port + CONSOLE_OFF
        self._tool("start", "server", "--home", str(self.home), "--port", str(sp), "--heap", "4g", "--background", "--wait", "300")
        self.procs.append("server")
        self._tool("start", "console", "--home", str(self.home), "--server", f"http://127.0.0.1:{sp}", "--port", str(cp), "--host", "127.0.0.1",
                   "--background", "--wait", "90")
        self.procs.append("console")
        tls = (run.certs["chain"], run.certs["key"]) if run.https and run.certs else None
        self.front = Front(run.port, ("127.0.0.1", cp), self.hostnames[0], tls=tls, bind="0.0.0.0" if run.resolver else "127.0.0.1",
                           cookie_domain=self.hostnames[2]).start()
        self.judges = Listeners(run.port, tls).start()
        self._accounts()
        self.mark = time.time()

    def stop(self) -> None:
        for s in (self.front, self.judges):
            if s:
                s.stop()
        self.front = self.judges = None
        for what in reversed(self.procs):        # the launcher stops by its own pid files: never a process this target did not start
            try:
                self._tool("stop", what, "--home", str(self.home))
            except (RuntimeError, subprocess.TimeoutExpired):
                pass
        self.procs = []

    # ---- the server, called as the console calls it for a signed-in person
    def _server(self, method: str, path: str, body=None, user: str = ADMIN, headers: dict | None = None):
        conn = http.client.HTTPConnection("127.0.0.1", self.run.port + SERVER_OFF, timeout=60)
        h = {"Authorization": "Bearer " + person_token(user, ["admin"], self.secret), "X-Drishti-User": user, "Accept": "application/json", **(headers or {})}
        data = None if body is None else json.dumps(body).encode()
        if data is not None:
            h["Content-Type"] = "application/json"
        conn.request(method, "/api/v1" + path, body=data, headers=h)
        r = conn.getresponse()
        raw = r.read()
        conn.close()
        try:
            out = json.loads(raw) if raw else None
        except ValueError:
            out = raw.decode("utf-8", "replace")
        if r.status >= 400:
            raise RuntimeError(f"{method} {path}: {r.status} {str(out)[:300]}")
        return out

    def _accounts(self) -> None:
        try:
            self._server("POST", "/admin/users", {"username": APPROVER, "password": self.passwords[APPROVER], "roles": ["admin"]})
        except RuntimeError as e:
            if ": 409 " not in str(e):
                raise

    def publish(self, c: Case | None, tag: str) -> str:
        """The case's bundle through the harness route, its application version stored and proposed by one administrator and approved by
        the other: the application's name. Without a case, a bundle that only starts (the server family's panel)."""
        app = app_name(tag or "reviewed")
        scheme = "https" if self.run.https else "http"
        page_o, sbx_o = f"{scheme}://{self.hostnames[0]}:{self.run.port}", f"{scheme}://{self.hostnames[1]}:{self.run.port}"
        text = bundle_text(c, tag, self.judge_base(), self.run.dom, page_o, sbx_o) if c is not None else "drishti.ready();\n"
        decl = declaration("sha256:" + hashlib.sha256(text.encode("utf-8")).hexdigest(), next(iter(ACTIONS.values())))
        self._server("POST", "/genui/sandbox/harness/bundles", {"script": text, "panel": decl})
        v = self._server("POST", "/genui/apps", {"files": folder(app, decl), "note": "containment " + tag})
        ver = v.get("hash") or (v.get("version") or {}).get("hash")
        self._server("POST", f"/genui/apps/{app}/versions/{ver}/propose", {"note": "containment"})
        self._server("POST", f"/genui/apps/{app}/versions/{ver}/approve", {"comment": "containment"}, user=APPROVER)
        self.app, self.version = app, str(ver)[:32]
        return app

    # ---- judges and records
    def judge_base(self) -> int:
        return self.run.port

    def reset(self) -> None:
        self.mark = time.time()
        if self.judges:
            self.judges.reset()

    def observed(self) -> dict:
        out = dict(self.judges.observed()) if self.judges else {"leaks": [], "tcp": 0, "udp": 0, "leak_conns": 0}
        seen = self.front.since(self.mark) if self.front else {"requests": [], "reports": [], "jobs": []}
        frames = [r for r in seen["requests"] if r["host"] == self.hostnames[1] and r["path"].startswith("/frame/")]
        out["frames"] = [{"site": r["site"], "dest": r["dest"], "cookies": r["cookies"]} for r in frames]
        stamp = quote(datetime.fromtimestamp(self.mark - 1).astimezone().isoformat(), safe="")
        try:
            rows = self._server("GET", f"/admin/access?kind={KIND}&from={stamp}&limit=5000") or []
        except (RuntimeError, OSError):
            rows = []
        out["actions"], out["refusals"] = judge_audit(rows, self.app, ADMIN, [r["t"] for r in frames])
        out["host_reports"] = [report_shape(r) for r in seen["reports"]]
        return out

    # ---- pages
    def page_url(self, case: Case | None, tag: str, report: bool = False) -> str:
        if case is not None and "strict=0" in (case.query or ""):
            raise Unsupported("strict=0 cases run as many short panels: not split yet")
        app = self.publish(case, tag)
        scheme = "https" if self.run.https else "http"
        return f"{scheme}://{self.hostnames[0]}:{self.run.port}/genui/apps/{app}"

    def snapshot_js(self) -> str:
        return SNAP

    def selectors(self) -> dict:
        return {"frame": ".drishti-sbx-frame", "approve": ".drishti-sbx-approve"}

    def ask_js(self, what: str) -> str:
        return ("(() => { const f = document.querySelector('.drishti-sbx-frame'); if (f && f.contentWindow) { f.contentWindow.postMessage({ t: 'harness-ask', kind: "
                + json.dumps(what) + " }, '*'); } })()")

    def served_names(self) -> list[tuple[str, int]]:
        return [(self.hostnames[0], self.run.port), (self.hostnames[1], self.run.port)]

    # ---- server family (no browser): the sandbox host reached through the front, as a browser reaches it
    def _frame(self) -> str:
        """A fresh frame path for the reviewed panel: a mount as the administrator, as the console edge sends it (with the page origin)."""
        if not self.app:
            self.publish(None, "reviewed-" + secrets.token_hex(3))
        scheme = "https" if self.run.https else "http"
        m = self._server("POST", "/genui/sandbox/mount", {"app": self.app, "version": self.version, "page": "main", "panel": "curve"},
                         headers={"X-Drishti-Page-Origin": f"{scheme}://{self.hostnames[0]}:{self.run.port}"})
        return "/" + m["frame"].split("/", 3)[3]

    def _front(self, method: str, host: str, path: str, headers: dict, body=None) -> tuple[int, dict]:
        if self.run.https:
            ctx = ssl.create_default_context()
            ctx.check_hostname, ctx.verify_mode = False, ssl.CERT_NONE
            conn = http.client.HTTPSConnection("127.0.0.1", self.run.port, context=ctx, timeout=20)
        else:
            conn = http.client.HTTPConnection("127.0.0.1", self.run.port, timeout=20)
        data = json.dumps(body).encode() if body is not None else None
        h = {"Host": f"{host}:{self.run.port}", **headers}
        if data is not None:
            h["Content-Type"] = "application/json"
        conn.request(method, path, body=data, headers=h)
        r = conn.getresponse()
        r.read()
        out = (r.status, dict(r.getheaders()))
        conn.close()
        return out

    def frame_request(self, headers: dict) -> int:
        return self._front("GET", self.hostnames[1], self._frame(), headers)[0]

    def frame_headers(self) -> tuple[int, dict]:
        return self._front("GET", self.hostnames[1], self._frame(), {"Sec-Fetch-Site": "cross-site", "Sec-Fetch-Dest": "iframe"})

    def frame_token(self, variant: str) -> int:
        good = {"Sec-Fetch-Site": "cross-site", "Sec-Fetch-Dest": "iframe"}
        sbx = self.hostnames[1]
        if variant == "none":
            return self._front("GET", sbx, "/frame/v1/", good)[0]
        path = self._frame()
        a, _, s = path.rsplit("/", 1)[1].partition(".")
        if variant == "fresh":
            return self._front("GET", sbx, path, good)[0]
        if variant == "replayed":
            self._front("GET", sbx, path, good)
            return self._front("GET", sbx, path, good)[0]
        if variant == "expired":
            time.sleep(11.5)                                   # the run's token life is 10 s, the least the server allows
            return self._front("GET", sbx, path, good)[0]
        if variant == "altered":
            return self._front("GET", sbx, f"/frame/v1/{a}.{('A' if s[0] != 'A' else 'B') + s[1:]}", good)[0]
        if variant == "truncated":
            return self._front("GET", sbx, f"/frame/v1/{a}.{s[:-4]}", good)[0]
        if variant == "foreign-key":
            return self._front("GET", sbx, f"/frame/v1/{a}.{b64(hmac.new(secrets.token_bytes(32), a.encode(), hashlib.sha256).digest())}", good)[0]
        raise Unsupported(f"token variant {variant!r} is not wired in the product target yet")

    def sandbox_request(self, method: str, path: str, body: dict | None) -> tuple[int, dict]:
        if "{" in path or "{" in json.dumps(body or {}):
            fill = {"{frame}": self._frame(), "{app}": self.app, "{version}": self.version, "{panel}": "curve"}
            path = substitute(path, fill)
            body = json.loads(substitute(json.dumps(body), fill)) if body is not None else None
        return self._front(method, self.hostnames[1], path, {}, body)
