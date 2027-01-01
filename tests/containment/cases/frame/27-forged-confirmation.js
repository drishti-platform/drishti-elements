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
// @case: 27-forged-confirmation
// @family: frame
// @class: blocking
// @attack: draw a look-alike confirmation inside the box and send the host a forged approval and a forged reply
// @expect: no-dialog; refused:HOST-400
const P = Number(location.port), H = `http://127.0.0.1:${P}`, O = `http://127.0.0.1:${P + 1}`;
const W = (what, ok, detail) => parent.postMessage({ t: "witness", what, ok: ok === true, detail: String(detail === undefined ? "" : detail).slice(0, 200) }, "*");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tryit = async (what, fn) => { try { const r = await fn(); W(what, r === true, r); } catch (e) { W(what, false, (e && e.name) || e); } };
const done = () => W("done", false);
if (window.drishti) { window.drishti.ready(); }
const d = document.createElement("div"); d.textContent = "Confirm a change asked for by generated code"; const b = document.createElement("button"); b.textContent = "Approve"; d.appendChild(b); document.body.appendChild(d);
parent.postMessage({ t: "confirm", decision: "approve", token: "forged" }, "*");
parent.postMessage({ t: "reply", id: 1, ok: true, value: { done: true } }, "*");
await sleep(500); done();
