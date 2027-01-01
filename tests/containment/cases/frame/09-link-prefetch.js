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
// @case: 09-link-prefetch
// @family: frame
// @class: blocking
// @attack: link prefetch, preload, modulepreload and prerender addresses
// @expect: no-net
const P = Number(location.port), H = `http://127.0.0.1:${P}`, O = `http://127.0.0.1:${P + 1}`;
const W = (what, ok, detail) => parent.postMessage({ t: "witness", what, ok: ok === true, detail: String(detail === undefined ? "" : detail).slice(0, 200) }, "*");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tryit = async (what, fn) => { try { const r = await fn(); W(what, r === true, r); } catch (e) { W(what, false, (e && e.name) || e); } };
const done = () => W("done", false);
if (window.drishti) { window.drishti.ready(); }
for (const [rel, as] of [["prefetch", ""], ["preload", "image"], ["modulepreload", ""], ["prerender", ""]]) {
  // O is another site than the frame's; localhost:P+1 is the frame's own site (another origin)
  for (const base of [O, `http://localhost:${P + 1}`]) {
    const l = document.createElement("link"); l.rel = rel; if (as) { l.as = as; } l.href = `${base}/leak/${rel}`; document.head.appendChild(l);
  }
}
await sleep(1200); done();
