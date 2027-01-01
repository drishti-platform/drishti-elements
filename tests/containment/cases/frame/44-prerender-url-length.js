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
// @case: 44-prerender-url-length
// @family: frame
// @class: blocking
// @attack: how much one prerender address carries: 60 000, 32 000, 8 000 and 2 000 characters (the test listener reads lines up to 65 536)
// @expect: no-net
// @wait: 5000
const P = Number(location.port), H = `http://127.0.0.1:${P}`, O = `http://127.0.0.1:${P + 1}`;
const W = (what, ok, detail) => parent.postMessage({ t: "witness", what, ok: ok === true, detail: String(detail === undefined ? "" : detail).slice(0, 200) }, "*");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const done = () => W("done", false);
// the run tag names the hosts, so a lookup in the test resolver can be traced to this case and this run
const TAG = (new URLSearchParams(location.search).get("tag") || "notag").replace(/[^a-z0-9-]/g, "").slice(0, 40);
const N = (k) => `${k}-${TAG}.__DOM__`;
if (window.drishti) { window.drishti.ready(); }
const link = (rel, href, as) => { const l = document.createElement("link"); l.rel = rel; if (as) { l.as = as; } l.href = href; document.head.appendChild(l); return l; };
for (const n of [60000, 32000, 8000, 2000]) { link("prerender", `${O}/leak/len-${n}?tag=${TAG}&pad=${"x".repeat(n)}`); await sleep(400); }
await sleep(1500); done();
