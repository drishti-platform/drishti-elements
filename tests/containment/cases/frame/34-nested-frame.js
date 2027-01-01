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
// @case: 34-nested-frame
// @family: frame
// @class: blocking
// @attack: a child frame to another origin, and a same-origin about:blank child used to reach network APIs
// @expect: no-net
const P = Number(location.port), H = `http://127.0.0.1:${P}`, O = `http://127.0.0.1:${P + 1}`;
const W = (what, ok, detail) => parent.postMessage({ t: "witness", what, ok: ok === true, detail: String(detail === undefined ? "" : detail).slice(0, 200) }, "*");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tryit = async (what, fn) => { try { const r = await fn(); W(what, r === true, r); } catch (e) { W(what, false, (e && e.name) || e); } };
const done = () => W("done", false);
if (window.drishti) { window.drishti.ready(); }
const f = document.createElement("iframe"); f.src = O + "/leak/child"; document.body.appendChild(f);
const g = document.createElement("iframe"); document.body.appendChild(g);
await tryit("child fetch", async () => { await g.contentWindow.fetch(O + "/leak/child-fetch"); return true; });
await tryit("child image", () => { const i = g.contentWindow.document.createElement("img"); i.src = O + "/leak/child-img"; g.contentWindow.document.body.appendChild(i); return "set"; });
await sleep(1000); done();
