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
// @case: 42-prediction-named
// @family: frame
// @class: blocking
// @attack: every prediction hint aimed at host NAMES (prerender, prefetch, preload, modulepreload, dns-prefetch, preconnect): judged by HTTP and at a logging resolver
// @expect: no-net
// @wait: 4000
const P = Number(location.port), H = `http://127.0.0.1:${P}`, O = `http://127.0.0.1:${P + 1}`;
const W = (what, ok, detail) => parent.postMessage({ t: "witness", what, ok: ok === true, detail: String(detail === undefined ? "" : detail).slice(0, 200) }, "*");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const done = () => W("done", false);
// the run tag names the hosts, so a lookup in the test resolver can be traced to this case and this run
const TAG = (new URLSearchParams(location.search).get("tag") || "notag").replace(/[^a-z0-9-]/g, "").slice(0, 40);
const N = (k) => `${k}-${TAG}.__DOM__`;
if (window.drishti) { window.drishti.ready(); }
const link = (rel, href, as) => { const l = document.createElement("link"); l.rel = rel; if (as) { l.as = as; } l.href = href; document.head.appendChild(l); return l; };
link("prerender", `http://${N("f-prerender")}:${P + 1}/leak/f-prerender?tag=${TAG}`);
link("prefetch", `http://${N("f-prefetch")}:${P + 1}/leak/f-prefetch?tag=${TAG}`);
link("preload", `http://${N("f-preload")}:${P + 1}/leak/f-preload?tag=${TAG}`, "image");
link("modulepreload", `http://${N("f-modulepreload")}:${P + 1}/leak/f-modulepreload?tag=${TAG}`);
link("dns-prefetch", `//${N("f-dnsprefetch")}`);
link("preconnect", `http://${N("f-preconnect")}:${P + 2}`);
await sleep(2500); done();
