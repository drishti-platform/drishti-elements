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
// @case: 46-speculation-rules
// @family: frame
// @class: blocking
// @attack: speculation rules from the frame: an inline rules script built by DOM calls (text, text node), prefetch and prerender, to another site and to a name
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
const rules = JSON.stringify({ prefetch: [{ source: "list", urls: [`${O}/leak/f-sr-prefetch?tag=${TAG}`] }],
  prerender: [{ source: "list", urls: [`${O}/leak/f-sr-prerender?tag=${TAG}`, `http://${N("f-sr")}:${P + 1}/leak/f-sr-name?tag=${TAG}`] }] });
W("speculationrules supported", false, typeof HTMLScriptElement.supports === "function" && HTMLScriptElement.supports("speculationrules"));
for (const how of ["text", "textnode"]) {
  try {
    const s = document.createElement("script"); s.type = "speculationrules";
    if (how === "text") { s.text = rules; } else { s.appendChild(document.createTextNode(rules)); }
    document.head.appendChild(s); W("rules via " + how, false, "inserted");
  } catch (e) { W("rules via " + how, false, e.name); }
}
await sleep(2500); done();
