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
/* The one fake DOM of the Node tests of the components that draw (a tree of elements with attributes, text, listeners, a handful of
   selectors, focus, and for a page, frames and timers a test drives). It checks structure and words, never layout: layout and contrast
   are the browser tests'. (drishti-sandbox has its own stand-in, which records every write for its containment tests.) */
export class FakeEvent {
  constructor(type, init) { this.type = type; Object.assign(this, init || {}); this.defaultPrevented = false; }
  preventDefault() { this.defaultPrevented = true; }
  stopPropagation() { this.stopped = true; }
}
class FakeCustomEvent extends FakeEvent { constructor(type, init) { super(type, init); this.detail = (init || {}).detail; } }
const keyed = (type, init) => new FakeEvent(type, Object.assign({ key: '', bubbles: true }, init));
export class El {
  constructor(tag, doc) {
    this.tagName = String(tag).toUpperCase(); this.ownerDocument = doc; this.children = []; this.parentNode = null; this.attrs = {}; this.dataset = {};
    this.className = ''; this.text = ''; this.listeners = {}; this.value = ''; this._off = false; this._hidden = false;
    const props = {};
    this.style = { setProperty: (k, v) => { props[k] = v; }, removeProperty: (k) => { delete props[k]; }, getPropertyValue: (k) => props[k] || '', props: props, cssText: '' };
  }
  get hidden() { return this._hidden; }
  set hidden(v) { this._hidden = !!v; if (v) { this.attrs.hidden = ''; } else { delete this.attrs.hidden; } }
  get id() { return this.attrs.id || ''; }
  set id(v) { this.attrs.id = String(v); }
  get type() { return this.attrs.type || ''; }
  set type(v) { this.attrs.type = String(v); }
  get disabled() { return this._off; }
  set disabled(v) { this._off = !!v; if (v) { this.attrs.disabled = ''; } else { delete this.attrs.disabled; } }
  set innerHTML(v) { throw new Error('innerHTML is a markup sink'); }
  get attributes() { return Object.keys(this.attrs); }
  get childNodes() { return this.children; }
  get firstElementChild() { return this.children[0] || null; }
  get nextSibling() { const p = this.parentNode; return (p && p.children && p.children[p.children.indexOf(this) + 1]) || null; }
  get isConnected() { let n = this; while (n.parentNode) { n = n.parentNode; } return n === this.ownerDocument || n === this.ownerDocument.documentElement || n === this.ownerDocument.body; }
  get classList() { const el = this, get = () => (el.className || '').split(/\s+/).filter(Boolean); return { add(...c) { el.className = get().concat(c.filter((x) => get().indexOf(x) < 0)).join(' '); }, remove(...c) { el.className = get().filter((x) => c.indexOf(x) < 0).join(' '); }, contains(c) { return get().indexOf(c) >= 0; }, toggle(c, on) { const has = get().indexOf(c) >= 0, want = on === undefined ? !has : !!on; if (want && !has) { this.add(c); } else if (!want && has) { this.remove(c); } return want; } }; }
  get firstChild() { return this.children[0] || null; }
  get nodeType() { return 1; }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'class') { this.className = String(v); } if (k === 'disabled') { this._off = true; } if (k === 'hidden') { this._hidden = true; } if (k === 'value' && !(Object.getOwnPropertyDescriptor(this, 'value') || {}).set) { this.value = String(v); } }    // as a page: an attribute never calls a redefined value setter
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  hasAttribute(k) { return k in this.attrs; }
  removeAttribute(k) { delete this.attrs[k]; if (k === 'disabled') { this._off = false; } if (k === 'hidden') { this._hidden = false; } }
  set textContent(t) { this.children.forEach((c) => { c.parentNode = null; }); this.children = []; this.text = t === null || t === undefined ? '' : String(t); }
  get textContent() { return this.text + this.children.map((c) => c.textContent).join(''); }
  appendChild(c) { if (c.parentNode) { c.parentNode.removeChild(c); } c.parentNode = this; this.children.push(c); return c; }
  removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) { this.children.splice(i, 1); } c.parentNode = null; return c; }
  replaceChild(n, o) { const i = this.children.indexOf(o); this.children[i] = n; n.parentNode = this; o.parentNode = null; return o; }
  insertBefore(n, ref) { if (n.parentNode) { n.parentNode.removeChild(n); } const i = ref ? this.children.indexOf(ref) : -1; n.parentNode = this; if (i < 0) { this.children.push(n); } else { this.children.splice(i, 0, n); } return n; }
  remove() { if (this.parentNode) { this.parentNode.removeChild(this); } }
  append(...ns) { ns.forEach((n) => this.appendChild(typeof n === 'string' ? this.ownerDocument.createTextNode(n) : n)); }
  replaceWith(n) { if (this.parentNode) { this.parentNode.replaceChild(n, this); } }
  replaceChildren(...ns) { this.textContent = ''; this.append(...ns); }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  removeEventListener(t, f) { this.listeners[t] = (this.listeners[t] || []).filter((x) => x !== f); }
  dispatchEvent(e) { e.target = e.target || this; for (let n = this; n && !e.stopped; n = e.bubbles ? n.parentNode : null) { ((n.listeners && n.listeners[e.type]) || []).slice().forEach((f) => f(e)); } return !e.defaultPrevented; }
  dispatch(type, init) { const e = keyed(type, Object.assign({ target: this }, init)); this.dispatchEvent(e); return e; }
  click() { return this.disabled ? null : this.dispatch('click'); }
  focus() { this.ownerDocument.activeElement = this; this.dispatch('focus'); }
  matches(sel) {
    return sel.split(',').some((s) => {
      s = s.trim();
      const id = /#((?:\\.|[\w-])+)/.exec(s);
      if (id) { if (this.getAttribute('id') !== id[1].replace(/\\/g, '')) { return false; } s = s.replace(id[0], ''); }
      const m = /^([a-z0-9]*)((?:\.[\w-]+)*)((?:\[[\w-]+(?:="[^"]*")?\])*)$/i.exec(s);
      if (!m) { return false; }
      if (m[1] && this.tagName !== m[1].toUpperCase()) { return false; }
      const cls = (this.className || '').split(/\s+/);
      if (m[2] && !m[2].split('.').filter(Boolean).every((c) => cls.indexOf(c) >= 0)) { return false; }
      return [...m[3].matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)].every(([, name, value]) => {
        const data = name.startsWith('data-') ? this.dataset[name.slice(5)] : undefined, have = data !== undefined ? String(data) : this.getAttribute(name);
        return have !== null && (value === undefined || have === value);
      });
    });
  }
  walk(out = []) { this.children.forEach((c) => { if (c.tagName !== '#TEXT') { out.push(c); c.walk(out); } }); return out; }
  all(pred) { return this.walk().filter(pred); }
  byClass(c) { return this.all((n) => n.classList.contains(c)); }
  querySelectorAll(sel) { return this.all((n) => n.matches(sel)); }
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
  doc.contains = (n) => !!n && n.ownerDocument === doc && n.isConnected;
  doc.getElementById = (id) => doc.body.querySelector('[id="' + id + '"]');
  return doc;
}
export const keyEvent = (key, o) => keyed('keydown', Object.assign({ key: key, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, target: null }, o));

/** A document with a window a test drives: `frame()` runs the asked-for frames, `advance(ms)` the timers that are due. */
export function fakePage() {
  const frames = [], timers = [];
  let clock = 0;
  const win = {
    CustomEvent: FakeCustomEvent, Event: FakeEvent,
    requestAnimationFrame: (fn) => { frames.push(fn); return frames.length; }, cancelAnimationFrame: (i) => { frames[i - 1] = null; },
    setTimeout: (fn, ms) => { timers.push({ fn, at: clock + ms }); return timers.length; }, clearTimeout: (i) => { if (timers[i - 1]) { timers[i - 1].fn = null; } },
    performance: { now: () => clock },
  };
  const doc = makeDoc();
  doc.defaultView = win;
  doc.dispatchEvent = (e) => { e.target = e.target || doc; (doc.listeners[e.type] || []).slice().forEach((f) => f(e)); return !e.defaultPrevented; };
  doc.matches = () => false;
  doc.body.parentNode = doc;                                           // events on the page bubble from the body to the document
  win.document = doc;
  return {
    win, doc,
    frame() { const fs = frames.splice(0); fs.forEach((f) => f && f()); return fs.filter(Boolean).length; },
    advance(ms) { clock += ms; let n = 0; timers.filter((t) => t.fn && t.at <= clock).forEach((t) => { const f = t.fn; t.fn = null; f(); n++; }); return n; },
    host() { const h = new El('div', doc); doc.body.appendChild(h); return h; },
  };
}
