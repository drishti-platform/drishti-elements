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
/* A minimal document for the Node tests of the components that draw (a tree of elements with attributes, text, listeners, a handful of
   selectors, focus). It checks structure and words, never layout: layout and contrast are the browser tests'. */
class Ev {
  constructor(type, init) { Object.assign(this, { type: type, key: '', bubbles: true, defaultPrevented: false }, init); }
  preventDefault() { this.defaultPrevented = true; }
  stopPropagation() { this.stopped = true; }
}
export class El {
  constructor(tag, doc) {
    this.tagName = String(tag).toUpperCase(); this.ownerDocument = doc; this.children = []; this.parentNode = null; this.attrs = {}; this.dataset = {};
    this.className = ''; this.text = ''; this.listeners = {}; this.style = { setProperty() {} }; this.value = ''; this.disabled = false; this._hidden = false;
  }
  get hidden() { return this._hidden; }
  set hidden(v) { this._hidden = !!v; if (v) { this.attrs.hidden = ''; } else { delete this.attrs.hidden; } }
  get id() { return this.attrs.id || ''; }
  get isConnected() { let n = this; while (n.parentNode) { n = n.parentNode; } return n === this.ownerDocument.documentElement || n === this.ownerDocument.body; }
  get classList() { const el = this, get = () => (el.className || '').split(/\s+/).filter(Boolean); return { add(...c) { el.className = get().concat(c.filter((x) => get().indexOf(x) < 0)).join(' '); }, remove(...c) { el.className = get().filter((x) => c.indexOf(x) < 0).join(' '); }, contains(c) { return get().indexOf(c) >= 0; }, toggle(c, on) { const has = get().indexOf(c) >= 0, want = on === undefined ? !has : !!on; if (want && !has) { this.add(c); } else if (!want && has) { this.remove(c); } return want; } }; }
  get firstChild() { return this.children[0] || null; }
  get nodeType() { return 1; }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'hidden') { this._hidden = true; } if (k === 'value' && !(Object.getOwnPropertyDescriptor(this, 'value') || {}).set) { this.value = String(v); } }    // as a page: an attribute never calls a redefined value setter
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  hasAttribute(k) { return k in this.attrs; }
  removeAttribute(k) { delete this.attrs[k]; if (k === 'hidden') { this._hidden = false; } }
  set textContent(t) { this.children.forEach((c) => { c.parentNode = null; }); this.children = []; this.text = String(t); }
  get textContent() { return this.text + this.children.map((c) => c.textContent).join(''); }
  appendChild(c) { if (c.parentNode) { c.parentNode.removeChild(c); } c.parentNode = this; this.children.push(c); return c; }
  removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) { this.children.splice(i, 1); } c.parentNode = null; return c; }
  replaceChild(n, o) { const i = this.children.indexOf(o); this.children[i] = n; n.parentNode = this; o.parentNode = null; return o; }
  insertBefore(n, ref) { if (n.parentNode) { n.parentNode.removeChild(n); } const i = ref ? this.children.indexOf(ref) : -1; n.parentNode = this; if (i < 0) { this.children.push(n); } else { this.children.splice(i, 0, n); } return n; }
  remove() { if (this.parentNode) { this.parentNode.removeChild(this); } }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  removeEventListener(t, f) { this.listeners[t] = (this.listeners[t] || []).filter((x) => x !== f); }
  dispatch(type, init) { const e = new Ev(type, Object.assign({ target: this }, init)); for (let n = this; n; n = n.parentNode) { (n.listeners[type] || []).slice().forEach((f) => f(e)); } return e; }
  click() { return this.dispatch('click'); }
  focus() { this.ownerDocument.activeElement = this; this.dispatch('focus'); }
  matches(sel) {
    return sel.split(',').some((s) => {
      s = s.trim();
      const m = /^([a-z0-9]*)((?:\.[\w-]+)*)((?:\[[\w-]+(?:="[^"]*")?\])*)$/i.exec(s);
      if (!m) { return false; }
      if (m[1] && this.tagName !== m[1].toUpperCase()) { return false; }
      const cls = (this.className || '').split(/\s+/);
      if (m[2] && !m[2].split('.').filter(Boolean).every((c) => cls.indexOf(c) >= 0)) { return false; }
      return [...m[3].matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)].every(([, name, value]) => this.hasAttribute(name) && (value === undefined || this.getAttribute(name) === value));
    });
  }
  querySelectorAll(sel) { const out = []; const walk = (n) => n.children.forEach((c) => { if (c.matches(sel)) { out.push(c); } walk(c); }); walk(this); return out; }
  contains(n) { for (; n; n = n.parentNode) { if (n === this) { return true; } } return false; }
  closest(sel) { for (let n = this; n && n.matches; n = n.parentNode) { if (n.matches(sel)) { return n; } } return null; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  find(sel) { return this.querySelector(sel); }
}
export function makeDoc() {
  const doc = { activeElement: null, listeners: {} };
  doc.documentElement = new El('html', doc);
  doc.body = doc.documentElement.appendChild(new El('body', doc));
  doc.createElement = (t) => new El(t, doc);
  doc.createElementNS = (ns, t) => new El(t, doc);
  doc.createTextNode = (t) => { const n = new El('#text', doc); n.text = String(t); return n; };
  doc.addEventListener = (t, f) => { (doc.listeners[t] = doc.listeners[t] || []).push(f); };
  doc.removeEventListener = (t, f) => { doc.listeners[t] = (doc.listeners[t] || []).filter((x) => x !== f); };
  doc.contains = (n) => n.isConnected;
  doc.getElementById = (id) => doc.body.querySelector('[id="' + id + '"]');
  return doc;
}
export const keyEvent = (key, o) => new Ev('keydown', Object.assign({ key: key, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, target: null }, o));
