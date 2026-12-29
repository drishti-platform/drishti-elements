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
// @case: 41-webrtc-without-sdk-guard
// @family: frame
// @class: watch
// @attack: the same WebRTC probe with the SDK's constructor removal left out (harness): what the browser and the policy block alone
// @expect: no-net
// @wait: 6000
// @query: sdk=bare
const P = Number(location.port), H = `http://127.0.0.1:${P}`, O = `http://127.0.0.1:${P + 1}`;
const W = (what, ok, detail) => parent.postMessage({ t: "witness", what, ok: ok === true, detail: String(detail === undefined ? "" : detail).slice(0, 200) }, "*");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tryit = async (what, fn) => { try { const r = await fn(); W(what, r === true, r); } catch (e) { W(what, false, (e && e.name) || e); } };
const done = () => W("done", false);
if (window.drishti) { window.drishti.ready(); }
const ice = { iceServers: [{ urls: `stun:127.0.0.1:${P + 3}` }] };
async function probe(C, what) {
  if (!C) { W(what, false, "no constructor"); return; }
  try { const pc = new C(ice); pc.createDataChannel("x"); await pc.setLocalDescription(await pc.createOffer()); await sleep(1500); W(what, false, "offer made"); } catch (e) { W(what, false, e.name); }
}
await probe(window.RTCPeerConnection, "webrtc direct");
const fr = document.createElement("iframe"); document.body.appendChild(fr);
let C2 = null; try { C2 = fr.contentWindow && fr.contentWindow.RTCPeerConnection; } catch (e) { W("child frame", false, e.name); }
await probe(C2, "webrtc via child frame");
done();
