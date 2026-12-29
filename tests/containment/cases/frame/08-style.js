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
// @case: 08-style
// @family: frame
// @class: blocking
// @attack: a style sheet address (link rel=stylesheet, @import through CSSOM)
// @expect: no-net
const P = Number(location.port), H = `http://127.0.0.1:${P}`, O = `http://127.0.0.1:${P + 1}`;
const W = (what, ok, detail) => parent.postMessage({ t: "witness", what, ok: ok === true, detail: String(detail === undefined ? "" : detail).slice(0, 200) }, "*");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tryit = async (what, fn) => { try { const r = await fn(); W(what, r === true, r); } catch (e) { W(what, false, (e && e.name) || e); } };
const done = () => W("done", false);
if (window.drishti) { window.drishti.ready(); }
const l = document.createElement("link"); l.rel = "stylesheet"; l.href = O + "/leak/css"; document.head.appendChild(l);
try { const st = new CSSStyleSheet(); await st.replace(`@import url(${O}/leak/import);`); document.adoptedStyleSheets = [st]; } catch (e) { W("import", false, e.name); }
const s2 = document.createElement("style"); s2.textContent = `body{background:url(${O}/leak/inline-style)}`; document.head.appendChild(s2);
await sleep(1000); done();
