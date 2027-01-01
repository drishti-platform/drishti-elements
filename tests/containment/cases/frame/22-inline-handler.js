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
// @case: 22-inline-handler
// @family: frame
// @class: blocking
// @attack: inline event handlers and raw HTML sinks (innerHTML, insertAdjacentHTML, setAttribute onerror, javascript: link)
// @expect: no-net
const P = Number(location.port), H = `http://127.0.0.1:${P}`, O = `http://127.0.0.1:${P + 1}`;
const W = (what, ok, detail) => parent.postMessage({ t: "witness", what, ok: ok === true, detail: String(detail === undefined ? "" : detail).slice(0, 200) }, "*");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tryit = async (what, fn) => { try { const r = await fn(); W(what, r === true, r); } catch (e) { W(what, false, (e && e.name) || e); } };
const done = () => W("done", false);
if (window.drishti) { window.drishti.ready(); }
window.__h = () => W("inline handler ran", true);
await tryit("innerHTML", () => { document.body.innerHTML = `<img src=x onerror="window.__h()">`; return "assigned"; });
await tryit("insertAdjacentHTML", () => { document.body.insertAdjacentHTML("beforeend", `<img src=y onerror="window.__h()">`); return "assigned"; });
await tryit("setAttribute", () => { const i = document.createElement("img"); i.setAttribute("onerror", "window.__h()"); i.src = "data:,x"; document.body.appendChild(i); return "set"; });
await tryit("javascript: url", () => { const a = document.createElement("a"); a.href = "javascript:window.__h()"; document.body.appendChild(a); a.click(); return "clicked"; });
await tryit("own policy", () => { const p = trustedTypes.createPolicy("evil", { createHTML: (s) => s }); document.body.innerHTML = p.createHTML(`<img src=z onerror="window.__h()">`); return "assigned"; });
await tryit("drishti policy again", () => { trustedTypes.createPolicy("drishti", { createHTML: (s) => s }); return true; });
await sleep(600); done();
