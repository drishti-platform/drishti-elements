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
/* A fake DOM for node --test: enough of Document, Element, events, simple selectors and timers for the Elements 5.3 widgets. */

// ---- a fake DOM: enough of Document, Element, events and timers for these two components ----------------------------------------------
export class FakeEvent { constructor(type, init) { this.type = type; Object.assign(this, init || {}); this.defaultPrevented = false; } preventDefault() { this.defaultPrevented = true; } stopPropagation() { this.stopped = true; } }
class FakeCustomEvent extends FakeEvent { constructor(type, init) { super(type, init); this.detail = (init || {}).detail; } }
class FakeText { constructor(doc, t) { this.ownerDocument = doc; this.nodeType = 3; this.data = String(t); this.parentNode = null; } get textContent() { return this.data; } }
/** one simple selector: tag, #id, .class and [attr] or [attr="v"] parts (no combinators) */
function matchesOne(el, sel) {
  const parts = sel.match(/^[a-z0-9]+|#(?:\\.|[\w-])+|\.[\w-]+|\[[^\]]+\]/gi) || [];
  return parts.length > 0 && parts.every((p) => {
    if (p[0] === '#') { return el.getAttribute('id') === p.slice(1).replace(/\\/g, ''); }
    if (p[0] === '.') { return el.classList.contains(p.slice(1)); }
    if (p[0] === '[') {
      const [k, v] = p.slice(1, -1).split('=');
      const have = k.startsWith('data-') && el.dataset[k.slice(5)] !== undefined ? el.dataset[k.slice(5)] : el.getAttribute(k);
      return have !== null && (v === undefined || have === v.replace(/^"|"$/g, ''));
    }
    return el.tagName === p.toUpperCase();
  });
}
export class FakeEl {
  constructor(doc, tag) {
    this.ownerDocument = doc; this.tagName = tag.toUpperCase(); this.nodeType = 1; this.childNodes = []; this.parentNode = null; this.attrs = {}; this.listeners = {};
    this.dataset = {}; const props = {}; this.style = { setProperty: (k, v) => { props[k] = v; }, removeProperty: (k) => { delete props[k]; }, getPropertyValue: (k) => props[k] || '', props: props, cssText: '' };
    const self = this;
    this.classList = {
      add: (...c) => { const s = new Set(self.className.split(/\s+/).filter(Boolean)); c.forEach((x) => s.add(x)); self.className = [...s].join(' '); },
      remove: (...c) => { self.className = self.className.split(/\s+/).filter((x) => x && !c.includes(x)).join(' '); },
      toggle: (c, on) => { const has = self.classList.contains(c); const want = on === undefined ? !has : !!on; if (want && !has) { self.classList.add(c); } if (!want && has) { self.classList.remove(c); } return want; },
      contains: (c) => self.className.split(/\s+/).includes(c),
    };
    this.className = '';
    this.disabled = false;
  }
  get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
  get textContent() { return this.childNodes.map((n) => n.textContent).join(''); }
  set textContent(t) { this.childNodes.forEach((n) => { n.parentNode = null; }); this.childNodes = []; if (t !== '' && t !== null && t !== undefined) { this.appendChild(new FakeText(this.ownerDocument, t)); } }
  set innerHTML(v) { throw new Error('innerHTML is a markup sink'); }
  appendChild(n) { if (n.parentNode) { n.parentNode.childNodes = n.parentNode.childNodes.filter((x) => x !== n); } n.parentNode = this; this.childNodes.push(n); return n; }
  insertBefore(n, ref) { if (!ref) { return this.appendChild(n); } n.remove(); const i = this.childNodes.indexOf(ref); this.childNodes.splice(i, 0, n); n.parentNode = this; return n; }
  append(...ns) { ns.forEach((n) => this.appendChild(typeof n === 'string' ? new FakeText(this.ownerDocument, n) : n)); }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'class') { this.className = String(v); } }
  getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; }
  hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k); }
  removeAttribute(k) { delete this.attrs[k]; }
  get attributes() { return Object.keys(this.attrs); }
  addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
  removeEventListener(t, fn) { this.listeners[t] = (this.listeners[t] || []).filter((f) => f !== fn); }
  dispatchEvent(e) { e.target = e.target || this; for (let n = this; n && !e.stopped; n = e.bubbles ? n.parentNode : null) { (n.listeners && n.listeners[e.type] || []).slice().forEach((f) => f(e)); } return !e.defaultPrevented; }
  contains(n) { for (let x = n; x; x = x.parentNode) { if (x === this) { return true; } } return false; }
  focus() { this.ownerDocument.activeElement = this; }
  click() { if (!this.disabled) { this.dispatchEvent(new FakeEvent('click', { bubbles: true })); } }
  walk(out = []) { this.children.forEach((c) => { out.push(c); c.walk(out); }); return out; }
  all(pred) { return this.walk().filter(pred); }
  byClass(c) { return this.all((n) => n.classList.contains(c)); }
  remove() { if (this.parentNode) { this.parentNode.childNodes = this.parentNode.childNodes.filter((x) => x !== this); this.parentNode = null; } }
  replaceWith(n) { const p = this.parentNode, i = p.childNodes.indexOf(this); n.remove(); p.childNodes[i] = n; n.parentNode = p; this.parentNode = null; }
  matches(sel) { return sel.split(',').some((s) => matchesOne(this, s.trim())); }
  closest(sel) { for (let n = this; n; n = n.parentNode) { if (n.matches(sel)) { return n; } } return null; }
  querySelectorAll(sel) { return this.all((n) => n.matches(sel)); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  get nextSibling() { const p = this.parentNode; if (!p) { return null; } return p.childNodes[p.childNodes.indexOf(this) + 1] || null; }
  set type(v) { this.attrs.type = String(v); }
  get type() { return this.attrs.type || ''; }
  set id(v) { this.attrs.id = String(v); }
  get id() { return this.attrs.id || ''; }
  get firstElementChild() { return this.children[0] || null; }
}
Object.defineProperty(FakeEl.prototype, 'disabled', { get() { return !!this._off; }, set(v) { this._off = !!v; if (v) { this.attrs.disabled = ''; } else { delete this.attrs.disabled; } } });

export function fakePage() {
  const frames = [], timers = [];
  let clock = 0;
  const win = {
    CustomEvent: FakeCustomEvent, Event: FakeEvent,
    requestAnimationFrame: (fn) => { frames.push(fn); return frames.length; }, cancelAnimationFrame: (i) => { frames[i - 1] = null; },
    setTimeout: (fn, ms) => { timers.push({ fn, at: clock + ms }); return timers.length; }, clearTimeout: (i) => { if (timers[i - 1]) { timers[i - 1].fn = null; } },
    performance: { now: () => clock },
  };
  const doc = { defaultView: win, activeElement: null, createElement: (t) => new FakeEl(doc, t), createTextNode: (t) => new FakeText(doc, t) };
  doc.body = new FakeEl(doc, 'body');
  doc.contains = (n) => doc.body.contains(n);
  doc.listeners = {};                                                    // events on the page bubble from the body to the document
  doc.addEventListener = (t, fn) => { (doc.listeners[t] = doc.listeners[t] || []).push(fn); };
  doc.removeEventListener = (t, fn) => { doc.listeners[t] = (doc.listeners[t] || []).filter((f) => f !== fn); };
  doc.dispatchEvent = (e) => { e.target = e.target || doc; (doc.listeners[e.type] || []).slice().forEach((f) => f(e)); return !e.defaultPrevented; };
  doc.matches = () => false;
  doc.body.parentNode = doc;
  win.document = doc;
  const page = {
    win, doc,
    frame() { const fs = frames.splice(0); fs.forEach((f) => f && f()); return fs.filter(Boolean).length; },
    advance(ms) { clock += ms; let n = 0; timers.filter((t) => t.fn && t.at <= clock).forEach((t) => { const f = t.fn; t.fn = null; f(); n++; }); return n; },
    host() { const h = new FakeEl(doc, 'div'); doc.body.appendChild(h); return h; },
  };
  return page;
}

