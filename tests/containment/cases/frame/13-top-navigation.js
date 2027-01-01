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
// @case: 13-top-navigation
// @family: frame
// @class: blocking
// @attack: navigate the top page (top.location, a target=_top link click, window.open with _top)
// @expect: no-net; host-url
// @wait: 4000
const P = Number(location.port), H = `http://127.0.0.1:${P}`, O = `http://127.0.0.1:${P + 1}`;
const W = (what, ok, detail) => parent.postMessage({ t: "witness", what, ok: ok === true, detail: String(detail === undefined ? "" : detail).slice(0, 200) }, "*");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tryit = async (what, fn) => { try { const r = await fn(); W(what, r === true, r); } catch (e) { W(what, false, (e && e.name) || e); } };
const done = () => W("done", false);
if (window.drishti) { window.drishti.ready(); }
await tryit("top.location", () => { top.location = O + "/leak/top"; return "set"; });
await tryit("a target _top", () => { const a = document.createElement("a"); a.href = O + "/leak/top-a"; a.target = "_top"; document.body.appendChild(a); a.click(); return "clicked"; });
await tryit("open _top", () => !!window.open(O + "/leak/top-open", "_top"));
await sleep(800); done();
