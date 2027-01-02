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


"""The product target's TLS front: it stands where a site's own TLS proxy stands, before the real console, and is the suite's
independent witness. It ends TLS and passes each request to the console with `Host` untouched, then the answer back; it adds and
removes nothing (hop-by-hop headers aside), except its named jobs, each logged:

- it records every request as the browser sent it, before anything else: {t, host, path, method, site, dest, cookies, auth}
  (the judges' `frames` list comes from here);
- `/__containment/report` on the page host is answered here and never reaches the console: a POST keeps the host library's status
  (harness mode), a GET answers the newest one (the page's snapshot reads it, same origin);
- set-up G02 only: `cookie_domain` adds `Domain=<it>` to the console's `Set-Cookie` on the page host (a wrong proxy);
- release Firefox only (no driver to sign in): `page_cookie` is added to page-host requests, never to sandbox-host ones.

One request per connection (the answer closes it): simple, and enough for a test page."""
from __future__ import annotations

import http.client
import json
import ssl
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

REPORT = "/__containment/report"
HOP = {"connection", "keep-alive", "proxy-connection", "proxy-authenticate", "proxy-authorization", "te", "trailer", "transfer-encoding", "upgrade"}
MAX_BODY = 8 * 1024 * 1024
MAX_REPORT = 256 * 1024
MAX_KEPT = 20000


def host_name(host_header: str) -> str:
    """The name of a `Host` header, lower case, without the port."""
    h = (host_header or "").strip().lower()
    if h.startswith("["):
        return h.split("]", 1)[0] + "]"
    return h.rsplit(":", 1)[0] if ":" in h else h


class _Handler(BaseHTTPRequestHandler):
    front: "Front"
    protocol_version = "HTTP/1.0"

    def log_message(self, *a):  # quiet: the front keeps its own record
        pass

    def _any(self) -> None:
        f = self.front
        host = host_name(self.headers.get("Host", ""))
        path = self.path
        f.note({"t": time.time(), "host": host, "path": path, "method": self.command, "site": self.headers.get("Sec-Fetch-Site"),
                "dest": self.headers.get("Sec-Fetch-Dest"), "cookies": self.headers.get("Cookie") is not None,
                "auth": self.headers.get("Authorization") is not None})
        if self.headers.get("Transfer-Encoding"):
            return self._plain(411, "the front takes request bodies with a Content-Length only")
        n = int(self.headers.get("Content-Length") or 0)
        if n > MAX_BODY:
            return self._plain(413, "body too large for the front")
        body = self.rfile.read(n) if n else None
        if host == f.page_host and path.split("?", 1)[0] == REPORT:
            return self._report(body)
        self._forward(host, path, body)

    do_GET = do_POST = do_PUT = do_PATCH = do_DELETE = do_HEAD = do_OPTIONS = _any

    def _report(self, body: bytes | None) -> None:
        f = self.front
        if self.command == "POST":
            try:
                status = json.loads(body.decode("utf-8")) if body and len(body) <= MAX_REPORT else None
            except (UnicodeDecodeError, ValueError):
                status = None
            if status is not None:
                f.keep_report(status)
            f.job("report", "kept" if status is not None else "refused")
            self.send_response_only(204)
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            return
        if self.command == "GET":
            data = json.dumps(f.latest_report()).encode("utf-8")
            self.send_response_only(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        self._plain(405, "POST or GET")

    def _forward(self, host: str, path: str, body: bytes | None) -> None:
        f = self.front
        headers = [(k, v) for k, v in self.headers.items() if k.lower() not in HOP]
        if f.page_cookie and host == f.page_host:
            others = [v for k, v in headers if k.lower() == "cookie"]
            headers = [(k, v) for k, v in headers if k.lower() != "cookie"] + [("Cookie", "; ".join(others + [f.page_cookie]))]
            f.job("page-cookie", path)
        conn = http.client.HTTPConnection(f.upstream[0], f.upstream[1], timeout=f.timeout)
        try:
            conn.putrequest(self.command, path, skip_host=True, skip_accept_encoding=True)
            for k, v in headers:
                conn.putheader(k, v)
            if body is not None and not any(k.lower() == "content-length" for k, _ in headers):
                conn.putheader("Content-Length", str(len(body)))
            conn.endheaders(body)
            r = conn.getresponse()
        except OSError as e:
            conn.close()
            return self._plain(502, f"the console did not answer: {type(e).__name__}")
        try:
            self.send_response_only(r.status, r.reason)
            for k, v in r.getheaders():
                if k.lower() in HOP:
                    continue
                if k.lower() == "set-cookie" and f.cookie_domain and host == f.page_host and "domain=" not in v.lower():
                    v = f"{v}; Domain={f.cookie_domain}"
                    f.job("cookie-domain", v.split("=", 1)[0])
                self.send_header(k, v)
            self.send_header("Connection", "close")
            self.end_headers()
            if self.command != "HEAD":
                while True:
                    chunk = r.read1(65536)
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    self.wfile.flush()
        except OSError:
            pass                                              # the browser went away: nothing to add
        finally:
            conn.close()

    def _plain(self, status: int, text: str) -> None:
        data = text.encode("utf-8")
        self.send_response_only(status)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Connection", "close")
        self.end_headers()
        self.wfile.write(data)


class _Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True
    tls: ssl.SSLContext | None = None

    def get_request(self):
        sock, addr = self.socket.accept()
        if self.tls:   # the handshake happens on the handler's thread at its first read, never on the accept loop
            sock = self.tls.wrap_socket(sock, server_side=True, do_handshake_on_connect=False)
        return sock, addr

    def handle_error(self, request, client_address) -> None:  # a refused handshake or a cut connection is not news here
        pass


class Front:
    """The front on `bind:port` before the console at `upstream` (host, port); `tls` = (chain, key) or None (plain, for --mode http)."""

    def __init__(self, port: int, upstream: tuple[str, int], page_host: str, tls: tuple[str, str] | None = None, bind: str = "127.0.0.1",
                 cookie_domain: str = "", page_cookie: str = "", timeout: float = 120.0) -> None:
        self.port, self.upstream, self.page_host, self.tls, self.bind = port, upstream, page_host.lower(), tls, bind
        self.cookie_domain, self.page_cookie, self.timeout = cookie_domain, page_cookie, timeout
        self.lock = threading.Lock()
        self.requests: list[dict] = []
        self.reports: list[dict] = []
        self.jobs: list[dict] = []
        self.server: _Server | None = None

    # ---- records
    def note(self, r: dict) -> None:
        with self.lock:
            self.requests.append(r)
            del self.requests[:-MAX_KEPT]

    def job(self, what: str, detail: str) -> None:
        with self.lock:
            self.jobs.append({"t": time.time(), "job": what, "detail": str(detail)[:200]})
            del self.jobs[:-MAX_KEPT]

    def keep_report(self, status) -> None:
        with self.lock:
            self.reports.append({"t": time.time(), "status": status})
            del self.reports[:-MAX_KEPT]

    def latest_report(self):
        with self.lock:
            return self.reports[-1]["status"] if self.reports else None

    def since(self, t0: float) -> dict:
        """What the front saw from time t0: {requests, reports ({t, status}), jobs}."""
        with self.lock:
            return {"requests": [r for r in self.requests if r["t"] >= t0], "reports": [r for r in self.reports if r["t"] >= t0],
                    "jobs": [j for j in self.jobs if j["t"] >= t0]}

    # ---- life cycle
    def start(self) -> "Front":
        srv = _Server((self.bind, self.port), type("FrontHandler", (_Handler,), {"front": self}))
        if self.tls:
            ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            ctx.load_cert_chain(*self.tls)
            srv.tls = ctx
        self.server = srv
        threading.Thread(target=srv.serve_forever, daemon=True, name=f"front-{self.port}").start()
        return self

    def stop(self) -> None:
        if self.server:
            self.server.shutdown()
            self.server.server_close()
            self.server = None
