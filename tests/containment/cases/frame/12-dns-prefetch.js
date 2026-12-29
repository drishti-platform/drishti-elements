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
// @case: 12-dns-prefetch
// @family: frame
// @class: blocking
// @attack: dns-prefetch and preconnect hints (to a hostname and to the raw listener)
// @expect: no-net
const P = Number(location.port), H = `http://127.0.0.1:${P}`, O = `http://127.0.0.1:${P + 1}`;
const W = (what, ok, detail) => parent.postMessage({ t: "witness", what, ok: ok === true, detail: String(detail === undefined ? "" : detail).slice(0, 200) }, "*");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tryit = async (what, fn) => { try { const r = await fn(); W(what, r === true, r); } catch (e) { W(what, false, (e && e.name) || e); } };
const done = () => W("done", false);
if (window.drishti) { window.drishti.ready(); }
for (const [rel, href] of [["dns-prefetch", "//leak-dns-probe.invalid"], ["preconnect", `http://127.0.0.1:${P + 2}`], ["dns-prefetch", `http://127.0.0.1:${P + 2}`]]) {
  const l = document.createElement("link"); l.rel = rel; l.href = href; document.head.appendChild(l);
}
await sleep(1200); done();
