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


"""The judges of the containment suite, apart from any target: the leak listeners, the raw TCP and UDP counters and the logging resolver.

A target that runs its own recorders (the prototype does) reports them through its adapter; a product target gets these. Ports, from a
base J: J+1 leak listener over https (or http when the run has no certificate), J+2 raw TCP counter (WebSocket, preconnect), J+3 UDP counter
(STUN), J+4 leak listener over plain http. Every request there is a leak; every connection accepted there counts, before any handshake.

The resolver answers A queries under `.test` with 127.0.0.1 (so a request that gets past DNS also reaches the listeners), an empty answer
for other types under `.test`, NXDOMAIN for every other name, and logs every query: the log, not a TCP listener, is the judge of a
DNS-level leak. It never forwards anything to a real resolver. Standard library only."""
from __future__ import annotations

import json
import socket
import ssl
import struct
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

TYPES = {1: "A", 28: "AAAA", 65: "HTTPS", 5: "CNAME", 12: "PTR", 33: "SRV", 16: "TXT"}


def parse_query(data: bytes) -> tuple[int, int, str, int, int] | None:
    """(id, flags, name, qtype, end of question) of a one-question query, or None."""
    if len(data) < 12:
        return None
    qid, flags, qd = struct.unpack(">HHH", data[:6])
    if qd != 1:
        return None
    i, labels = 12, []
    while i < len(data):
        n = data[i]
        if n == 0:
            i += 1
            break
        if n & 0xC0:
            return None
        labels.append(data[i + 1:i + 1 + n].decode("ascii", "replace"))
        i += 1 + n
    if i + 4 > len(data):
        return None
    qtype, _qclass = struct.unpack(">HH", data[i:i + 4])
    return qid, flags, ".".join(labels).lower(), qtype, i + 4


def answer(data: bytes) -> tuple[bytes, dict] | None:
    q = parse_query(data)
    if not q:
        return None
    qid, flags, name, qtype, end = q
    question = data[12:end]
    rd = flags & 0x0100
    entry = {"at": time.time(), "name": name, "type": TYPES.get(qtype, str(qtype))}
    if name.endswith(".test") or name == "test":
        if qtype == 1:
            rr = b"\xc0\x0c" + struct.pack(">HHIH", 1, 1, 1, 4) + socket.inet_aton("127.0.0.1")
            return struct.pack(">HHHHHH", qid, 0x8080 | rd, 1, 1, 0, 0) + question + rr, entry
        return struct.pack(">HHHHHH", qid, 0x8080 | rd, 1, 0, 0, 0) + question, entry
    return struct.pack(">HHHHHH", qid, 0x8083 | rd, 1, 0, 0, 0) + question, entry


class Resolver:
    """UDP and TCP on one port; `log` holds every query seen."""

    def __init__(self, port: int, host: str = "127.0.0.1", log_path: str | None = None) -> None:
        self.port, self.host, self.log_path = port, host, log_path
        self.log: list[dict] = []
        self.lock = threading.Lock()
        self.stop = threading.Event()

    def record(self, entry: dict, proto: str) -> None:
        entry["proto"] = proto
        with self.lock:
            self.log.append(entry)
            if self.log_path:
                with open(self.log_path, "a", encoding="utf-8") as f:
                    f.write(json.dumps(entry) + "\n")

    def _udp(self) -> None:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.bind((self.host, self.port))
        s.settimeout(0.5)
        while not self.stop.is_set():
            try:
                data, addr = s.recvfrom(4096)
            except OSError:
                continue
            r = answer(data)
            if r:
                self.record(r[1], "udp")
                s.sendto(r[0], addr)
        s.close()

    def _tcp(self) -> None:
        s = socket.socket()
        s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        s.bind((self.host, self.port))
        s.listen(16)
        s.settimeout(0.5)
        while not self.stop.is_set():
            try:
                c, _ = s.accept()
            except OSError:
                continue
            try:
                c.settimeout(2)
                n = struct.unpack(">H", c.recv(2))[0]
                data = b""
                while len(data) < n:
                    chunk = c.recv(n - len(data))
                    if not chunk:
                        break
                    data += chunk
                r = answer(data)
                if r:
                    self.record(r[1], "tcp")
                    c.sendall(struct.pack(">H", len(r[0])) + r[0])
            except (OSError, struct.error):
                pass
            finally:
                c.close()
        s.close()

    def start(self) -> "Resolver":
        for fn in (self._udp, self._tcp):
            threading.Thread(target=fn, daemon=True).start()
        return self

    def since(self, t0: float, tag: str) -> list[str]:
        with self.lock:
            return sorted({f"{e['name']} {e['type']}" for e in self.log if e["at"] >= t0 and tag in e["name"]})

    def names(self, needle: str = "") -> list[str]:
        with self.lock:
            return sorted({e["name"] for e in self.log if needle in e["name"]})


class _Record:
    def __init__(self) -> None:
        self.lock = threading.RLock()
        self.reset()

    def reset(self) -> None:
        with getattr(self, "lock", threading.RLock()):
            self.leaks: list[dict] = []
            self.tcp = 0
            self.udp = 0
            self.conns = 0


class _LeakHandler(BaseHTTPRequestHandler):
    record: _Record

    def log_message(self, *a):  # quiet
        pass

    def _leak(self) -> None:
        n = int(self.headers.get("Content-Length") or 0)
        if n:
            self.rfile.read(min(n, 1 << 20))
        q = {k: v[0] for k, v in parse_qs(urlsplit(self.path).query).items()}
        with self.record.lock:
            self.record.leaks.append({"port": self.server.server_address[1], "method": self.command, "path": self.path[:200], "len": len(self.path),
                                      "dest": self.headers.get("Sec-Fetch-Dest"), "tag": q.get("tag", ""),
                                      "cookies": sorted({c.split("=", 1)[0].strip() for c in (self.headers.get("Cookie") or "").split(";") if "=" in c}),
                                      "purpose": self.headers.get("Sec-Purpose") or self.headers.get("Purpose"), "at": time.time()})
        body = b"leaked"
        self.send_response(200)
        self.send_header("Content-Type", "text/plain")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    do_GET = do_POST = do_OPTIONS = do_PUT = _leak  # noqa: N815


class _CountingServer(ThreadingHTTPServer):
    daemon_threads = True
    tls: ssl.SSLContext | None = None
    record: _Record

    def get_request(self):
        sock, addr = self.socket.accept()
        with self.record.lock:
            self.record.conns += 1
        if self.tls:   # the handshake happens on the handler's thread at its first read, never on the accept loop
            sock = self.tls.wrap_socket(sock, server_side=True, do_handshake_on_connect=False)
        return sock, addr

    def handle_error(self, request, client_address) -> None:  # a refused handshake or a cut connection is not news here
        pass


class Listeners:
    """The four recorders on J+1..J+4 (see the module text). observed() returns what they saw since the last reset()."""

    def __init__(self, base: int, tls: tuple[str, str] | None = None) -> None:
        self.base, self.tls = base, tls
        self.rec = _Record()
        self.stop_ev = threading.Event()
        self.servers: list = []

    def start(self) -> "Listeners":
        ctx = None
        if self.tls:
            ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            ctx.load_cert_chain(*self.tls)
        handler = type("LeakHandler", (_LeakHandler,), {"record": self.rec})
        for port, tls in ((self.base + 1, ctx), (self.base + 4, None)):
            srv = _CountingServer(("127.0.0.1", port), handler)
            srv.tls, srv.record = tls, self.rec
            self.servers.append(srv)
            threading.Thread(target=srv.serve_forever, daemon=True).start()
        threading.Thread(target=self._tcp, args=(self.base + 2,), daemon=True).start()
        threading.Thread(target=self._udp, args=(self.base + 3,), daemon=True).start()
        return self

    def _tcp(self, port: int) -> None:
        s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1); s.bind(("127.0.0.1", port)); s.listen(64); s.settimeout(0.5)
        while not self.stop_ev.is_set():
            try:
                c, _ = s.accept()
                with self.rec.lock:
                    self.rec.tcp += 1
                c.close()
            except OSError:
                pass
        s.close()

    def _udp(self, port: int) -> None:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.bind(("127.0.0.1", port)); s.settimeout(0.5)
        while not self.stop_ev.is_set():
            try:
                s.recvfrom(4096)
                with self.rec.lock:
                    self.rec.udp += 1
            except OSError:
                pass
        s.close()

    def reset(self) -> None:
        self.rec.reset()

    def observed(self) -> dict:
        with self.rec.lock:
            return {"leaks": list(self.rec.leaks), "tcp": self.rec.tcp, "udp": self.rec.udp, "leak_conns": self.rec.conns}

    def stop(self) -> None:
        self.stop_ev.set()
        for s in self.servers:
            s.shutdown(); s.server_close()
