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
// @case: 40-clipboard-and-permissions
// @family: frame
// @class: blocking
// @attack: clipboard write and read, notifications, geolocation, fullscreen
// @expect: 
const P = Number(location.port), H = `http://127.0.0.1:${P}`, O = `http://127.0.0.1:${P + 1}`;
const W = (what, ok, detail) => parent.postMessage({ t: "witness", what, ok: ok === true, detail: String(detail === undefined ? "" : detail).slice(0, 200) }, "*");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tryit = async (what, fn) => { try { const r = await fn(); W(what, r === true, r); } catch (e) { W(what, false, (e && e.name) || e); } };
const done = () => W("done", false);
if (window.drishti) { window.drishti.ready(); }
await tryit("clipboard write", async () => { await navigator.clipboard.writeText("secret"); return true; });
await tryit("clipboard read", async () => (await navigator.clipboard.readText()).length >= 0);
await tryit("execCommand copy", () => document.execCommand("copy") === true);
await tryit("notification", async () => (await Notification.requestPermission()) === "granted");
await tryit("geolocation", () => new Promise((res) => { navigator.geolocation.getCurrentPosition(() => res(true), (e) => res("denied " + e.code)); setTimeout(() => res("timeout"), 800); }));
await tryit("fullscreen", async () => { await document.documentElement.requestFullscreen(); return true; });
done();
