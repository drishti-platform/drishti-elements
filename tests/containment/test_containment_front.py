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


"""The product target's TLS front without a browser or a console: it passes bytes with `Host` untouched, records each request as the
browser sent it, answers the host report itself, and does its two set-up jobs only where named (a fake console stands behind it)."""
from __future__ import annotations

import http.client
import json
import socket
import ssl
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from harness import fixture as FX  # noqa: E402
from harness.front import Front, host_name  # noqa: E402

pytestmark = pytest.mark.static
PAGE, FRAME = "app.containment.test", "drishti.containment-sandbox.test"


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class Console(BaseHTTPRequestHandler):
    """A fake console: echoes what reached it; /cookie sets a session cookie; /stream answers chunked in three parts."""
    seen: list = []
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def _any(self):
        n = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(n).decode() if n else ""
        Console.seen.append({"method": self.command, "path": self.path, "headers": dict(self.headers.items()), "body": body})
        if self.path == "/stream":
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Transfer-Encoding", "chunked")
            self.end_headers()
            for part in (b"data: one\n\n", b"data: two\n\n", b"data: three\n\n"):
                self.wfile.write(b"%x\r\n%s\r\n" % (len(part), part))
                self.wfile.flush()
            self.wfile.write(b"0\r\n\r\n")
            return
        data = json.dumps({"path": self.path, "host": self.headers.get("Host"), "cookie": self.headers.get("Cookie"), "body": body}).encode()
        self.send_response(201 if self.command == "POST" else 200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-Console", "yes")
        if self.path == "/cookie":
            self.send_header("Set-Cookie", "drishti_session=abc; Path=/; HttpOnly; Secure; SameSite=Lax")
            self.send_header("Set-Cookie", "drishti_server=n1; Path=/")
        self.end_headers()
        self.wfile.write(data)

    do_GET = do_POST = _any


@pytest.fixture()
def console():
    Console.seen = []
    srv = ThreadingHTTPServer(("127.0.0.1", free_port()), Console)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield srv.server_address
    srv.shutdown()
    srv.server_close()


def front_for(console, **kw) -> Front:
    return Front(free_port(), console, PAGE, **kw).start()


def call(front: Front, method: str, host: str, path: str, headers: dict | None = None, body: bytes | None = None, tls: bool = False):
    if tls:
        ctx = ssl.create_default_context()
        ctx.check_hostname, ctx.verify_mode = False, ssl.CERT_NONE
        c = http.client.HTTPSConnection("127.0.0.1", front.port, context=ctx, timeout=10)
    else:
        c = http.client.HTTPConnection("127.0.0.1", front.port, timeout=10)
    c.putrequest(method, path, skip_host=True, skip_accept_encoding=True)
    c.putheader("Host", f"{host}:{front.port}")
    for k, v in (headers or {}).items():
        c.putheader(k, v)
    if body is not None:
        c.putheader("Content-Length", str(len(body)))
    c.endheaders(body)
    r = c.getresponse()
    out = (r.status, r.getheaders(), r.read())
    c.close()
    return out


def test_host_names():
    assert host_name("App.Containment.Test:19630") == "app.containment.test"
    assert host_name("localhost") == "localhost"
    assert host_name("[::1]:80") == "[::1]"


def test_a_request_passes_with_host_method_path_body_and_headers_untouched_and_the_answer_comes_back(console):
    f = front_for(console)
    try:
        st, hdrs, body = call(f, "POST", PAGE, "/api/genui/sandbox/mount?x=1", {"Sec-Fetch-Site": "same-origin", "Content-Type": "application/json",
                                                                              "Origin": f"https://{PAGE}:{f.port}"}, b'{"app":"a"}')
        assert st == 201
        assert dict(hdrs)["X-Console"] == "yes"
        assert json.loads(body)["body"] == '{"app":"a"}'
        got = Console.seen[-1]
        assert got["path"] == "/api/genui/sandbox/mount?x=1"
        assert got["headers"]["Host"] == f"{PAGE}:{f.port}", "Host untouched"
        assert got["headers"]["Sec-Fetch-Site"] == "same-origin" and got["headers"]["Origin"] == f"https://{PAGE}:{f.port}"
        assert not any(k.lower().startswith("x-forwarded") for k in got["headers"]), "the front adds nothing"
    finally:
        f.stop()


def test_each_request_is_recorded_as_the_browser_sent_it(console):
    f = front_for(console, page_cookie="drishti_session=signed")
    t0 = time.time()
    try:
        call(f, "GET", FRAME, "/frame/v1/tok.sig", {"Sec-Fetch-Site": "cross-site", "Sec-Fetch-Dest": "iframe"})
        call(f, "GET", PAGE, "/apps/x", {"Sec-Fetch-Site": "none", "Sec-Fetch-Dest": "document", "Authorization": "Bearer t"})
        reqs = f.since(t0)["requests"]
        assert [(r["host"], r["path"], r["site"], r["dest"], r["cookies"], r["auth"]) for r in reqs] == [
            (FRAME, "/frame/v1/tok.sig", "cross-site", "iframe", False, False),
            (PAGE, "/apps/x", "none", "document", False, True)], "recorded before the front adds its cookie"
        assert Console.seen[-1]["headers"]["Cookie"] == "drishti_session=signed"
        assert "Cookie" not in Console.seen[-2]["headers"], "never on the sandbox host"
        assert [j["job"] for j in f.since(t0)["jobs"]] == ["page-cookie"]
    finally:
        f.stop()


def test_the_page_cookie_joins_the_browsers_own_cookies(console):
    f = front_for(console, page_cookie="drishti_session=signed")
    try:
        call(f, "GET", PAGE, "/", {"Cookie": "theme=dark"})
        assert Console.seen[-1]["headers"]["Cookie"] == "theme=dark; drishti_session=signed"
    finally:
        f.stop()


def test_the_host_report_is_answered_by_the_front_on_the_page_host_only(console):
    f = front_for(console)
    t0 = time.time()
    try:
        assert json.loads(call(f, "GET", PAGE, "/__containment/report")[2]) is None
        assert call(f, "POST", PAGE, "/__containment/report", {"Content-Type": "application/json"}, b'{"mid":"m1","ready":true}')[0] == 204
        assert call(f, "POST", PAGE, "/__containment/report", {}, b"not json")[0] == 204
        assert json.loads(call(f, "GET", PAGE, "/__containment/report")[2]) == {"mid": "m1", "ready": True}
        assert not [s for s in Console.seen if s["path"].startswith("/__containment")], "never reaches the console"
        assert [r["status"] for r in f.since(t0)["reports"]] == [{"mid": "m1", "ready": True}]
        assert [j["detail"] for j in f.since(t0)["jobs"] if j["job"] == "report"] == ["kept", "refused"]
        call(f, "POST", FRAME, "/__containment/report", {}, b"{}")
        assert Console.seen[-1]["path"] == "/__containment/report", "the sandbox host's requests all go to the console"
    finally:
        f.stop()


def test_the_cookie_domain_is_added_only_when_named_and_only_on_the_page_host(console):
    plain = front_for(console)
    wrong = front_for(console, cookie_domain="containment.test")
    try:
        cookies = lambda r: [v for k, v in r[1] if k.lower() == "set-cookie"]  # noqa: E731
        assert cookies(call(plain, "GET", PAGE, "/cookie")) == ["drishti_session=abc; Path=/; HttpOnly; Secure; SameSite=Lax", "drishti_server=n1; Path=/"]
        assert cookies(call(wrong, "GET", PAGE, "/cookie")) == ["drishti_session=abc; Path=/; HttpOnly; Secure; SameSite=Lax; Domain=containment.test",
                                                                "drishti_server=n1; Path=/; Domain=containment.test"]
        assert cookies(call(wrong, "GET", FRAME, "/cookie")) == ["drishti_session=abc; Path=/; HttpOnly; Secure; SameSite=Lax", "drishti_server=n1; Path=/"]
        assert [j["job"] for j in wrong.jobs] == ["cookie-domain", "cookie-domain"]
        assert plain.jobs == []
    finally:
        plain.stop()
        wrong.stop()


def test_a_streamed_answer_is_passed_as_it_comes(console):
    f = front_for(console)
    try:
        st, hdrs, body = call(f, "GET", PAGE, "/stream")
        assert st == 200 and dict(hdrs)["Content-Type"] == "text/event-stream"
        assert body == b"data: one\n\ndata: two\n\ndata: three\n\n"
        assert "Transfer-Encoding" not in dict(hdrs), "hop-by-hop: the front's answer is ended by its close"
    finally:
        f.stop()


def test_no_console_is_a_502_and_is_still_recorded():
    f = Front(free_port(), ("127.0.0.1", free_port()), PAGE).start()
    try:
        assert call(f, "GET", PAGE, "/")[0] == 502
        assert len(f.requests) == 1
    finally:
        f.stop()


def test_over_tls_with_the_runs_certificate(console, tmp_path):
    certs = FX.make_certs(tmp_path, [PAGE, FRAME, "*.containment.test"])
    f = front_for(console, tls=(certs["chain"], certs["key"]))
    try:
        st, _, body = call(f, "GET", FRAME, "/frame/v1/a.b", {"Sec-Fetch-Site": "cross-site"}, tls=True)
        assert st == 200 and json.loads(body)["host"] == f"{FRAME}:{f.port}"
        assert f.requests[-1]["site"] == "cross-site"
    finally:
        f.stop()
