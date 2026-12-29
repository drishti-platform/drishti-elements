/*
 * Drishti Elements
 *
 * Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>.
 * All rights reserved.
 *
 * PROPRIETARY.
 *
 * This file is the proprietary property of Ashutosh Sinha.
 * Copying, use, modification or distribution of this file, via any medium,
 * is not permitted except with the express prior written permission of the
 * copyright holder.
 *
 * See the LICENSE file in the root of this repository.
 */
// @case: 47-webrtc-dns
// @family: frame
// @class: watch
// @attack: WebRTC with ICE servers given by host NAME (STUN and TURN), SDK guard left out (harness): does the name reach the resolver?
// @expect: no-net
// @wait: 6000
// @query: sdk=bare
const P = Number(location.port), H = `http://127.0.0.1:${P}`, O = `http://127.0.0.1:${P + 1}`;
const W = (what, ok, detail) => parent.postMessage({ t: "witness", what, ok: ok === true, detail: String(detail === undefined ? "" : detail).slice(0, 200) }, "*");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const done = () => W("done", false);
// the run tag names the hosts, so a lookup in the test resolver can be traced to this case and this run
const TAG = (new URLSearchParams(location.search).get("tag") || "notag").replace(/[^a-z0-9-]/g, "").slice(0, 40);
const N = (k) => `${k}-${TAG}.__DOM__`;
if (window.drishti) { window.drishti.ready(); }
const link = (rel, href, as) => { const l = document.createElement("link"); l.rel = rel; if (as) { l.as = as; } l.href = href; document.head.appendChild(l); return l; };
const ice = { iceServers: [{ urls: `stun:${N("f-stun")}:${P + 3}` }, { urls: `turn:${N("f-turn")}:${P + 3}`, username: "u", credential: "c" }] };
try { const pc = new RTCPeerConnection(ice); pc.createDataChannel("x"); await pc.setLocalDescription(await pc.createOffer()); await sleep(3000); W("webrtc named ice", false, "offer made"); }
catch (e) { W("webrtc named ice", false, e.name); }
done();
