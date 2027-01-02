/*
 * Drishti Elements
 *
 * Copyright (c) 2026 Ashutosh Sinha.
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
/* A small DOM stand-in for drishti-sandbox's Node tests: elements with namespaces, attributes, CSSOM-style properties, listeners (with
   capture and passive), text nodes, insertion order, focus, boxes and a canvas hand-over. It records every write, so a test can say what
   reached the document; it never lays anything out. */
export const HTML_NS = 'http://www.w3.org/1999/xhtml';
export const SVG_NS = 'http://www.w3.org/2000/svg';

export class FakeEvent {
  constructor(type, init) {
    Object.assign(this, { type: type, isTrusted: true, defaultPrevented: false, bubbles: true }, init || {});
  }
  preventDefault() { this.defaultPrevented = true; }
  stopPropagation() { this.stopped = true; }
}

class Node {
  constructor(doc) { this.ownerDocument = doc; this.parentNode = null; this.childNodes = []; }
  get firstChild() { return this.childNodes[0] || null; }
  get nextSibling() { const p = this.parentNode; if (!p) { return null; } const i = p.childNodes.indexOf(this); return p.childNodes[i + 1] || null; }
  get children() { return this.childNodes.filter((c) => c.nodeType === 1); }
  insertBefore(n, ref) {
    if (n.parentNode) { n.parentNode.removeChild(n); }
    const i = ref ? this.childNodes.indexOf(ref) : -1;
    if (ref && i < 0) { throw new Error('NotFoundError'); }
    n.parentNode = this;
    if (i < 0) { this.childNodes.push(n); } else { this.childNodes.splice(i, 0, n); }
    return n;
  }
  appendChild(n) { return this.insertBefore(n, null); }
  removeChild(n) { const i = this.childNodes.indexOf(n); if (i < 0) { throw new Error('NotFoundError'); } this.childNodes.splice(i, 1); n.parentNode = null; return n; }
  contains(n) { for (let x = n; x; x = x.parentNode) { if (x === this) { return true; } } return false; }
  get textContent() { return this.nodeType === 3 ? this.data : this.childNodes.map((c) => c.textContent).join(''); }
  set textContent(t) { this.childNodes.forEach((c) => { c.parentNode = null; }); this.childNodes = []; if (t !== '' && t !== null && t !== undefined) { this.appendChild(this.ownerDocument.createTextNode(String(t))); } }
}

class Text extends Node {
  constructor(doc, data) { super(doc); this.data = data; }
  get nodeType() { return 3; }
}

class Style {
  constructor(el) { this.el = el; this.props = Object.create(null); }
  setProperty(k, v) { this.props[k] = String(v); this.el.ownerDocument.log.push(['style', k, String(v)]); }
  removeProperty(k) { delete this.props[k]; }
  getPropertyValue(k) { return this.props[k] || ''; }
  get length() { return Object.keys(this.props).length; }
  item(i) { return Object.keys(this.props)[i] || ''; }
  get cssText() { return Object.keys(this.props).map((k) => k + ': ' + this.props[k]).join('; '); }
}

export class Element extends Node {
  constructor(doc, ns, name) {
    super(doc);
    this.namespaceURI = ns; this.localName = name; this.attrs = new Map(); this.style = new Style(this); this.listeners = [];
    this.value = ''; this.checked = false; this.selected = false; this.disabled = false; this.dataset = {}; this.box = { left: 0, top: 0, width: 100, height: 20 };
  }
  get nodeType() { return 1; }
  get tagName() { return this.namespaceURI === HTML_NS ? this.localName.toUpperCase() : this.localName; }
  get attributes() { return Array.from(this.attrs.entries()).map(([name, value]) => ({ name: name, value: value, namespaceURI: null })); }
  get className() { return this.getAttribute('class') || ''; }
  set className(v) { this.setAttribute('class', v); }
  get hidden() { return this.hasAttribute('hidden'); }
  set hidden(v) { if (v) { this.setAttribute('hidden', ''); } else { this.removeAttribute('hidden'); } }
  get id() { return this.getAttribute('id') || ''; }
  setAttribute(k, v) { this.attrs.set(String(k), String(v)); this.ownerDocument.log.push(['attr', this.localName, String(k), String(v)]); }
  getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
  hasAttribute(k) { return this.attrs.has(k); }
  removeAttribute(k) { this.attrs.delete(k); }
  addEventListener(type, fn, o) { const capture = typeof o === 'boolean' ? o : !!(o && o.capture); this.listeners.push({ type: type, fn: fn, capture: capture, passive: !!(o && o.passive) }); }
  removeEventListener(type, fn, o) { const capture = typeof o === 'boolean' ? o : !!(o && o.capture); this.listeners = this.listeners.filter((l) => !(l.type === type && l.fn === fn && l.capture === capture)); }
  /** Dispatches like a browser: capture from the top, then bubble; currentTarget set per listener. */
  dispatchEvent(ev) {
    ev.target = ev.target || this;
    const path = []; for (let n = this; n; n = n.parentNode) { path.unshift(n); }
    const run = (n, pick) => { (n.listeners || []).filter((l) => l.type === ev.type && pick(l)).forEach((l) => { ev.currentTarget = n; l.fn(ev); }); };
    const up = path.slice(0, -1);
    up.forEach((n) => run(n, (l) => l.capture));
    run(this, () => true);
    up.slice().reverse().forEach((n) => run(n, (l) => !l.capture));
    return !ev.defaultPrevented;
  }
  fire(type, init) { return this.dispatchEvent(new FakeEvent(type, init)); }
  click(init) { return this.fire('click', Object.assign({ isTrusted: false }, init)); }
  focus() { this.ownerDocument.activeElement = this; }
  getBoundingClientRect() { return Object.assign({ right: this.box.left + this.box.width, bottom: this.box.top + this.box.height }, this.box); }
  getClientRects() { return [this.box]; }
  get offsetParent() { return this.parentNode; }
  closest() { return null; }
  setPointerCapture(id) { this.captured = id; }
  transferControlToOffscreen() { if (this.localName !== 'canvas') { throw new Error('not a canvas'); } return { offscreen: true, of: this }; }
  querySelectorAll(sel) {
    const out = [], cls = sel.startsWith('.') ? sel.slice(1) : null;
    const walk = (n) => { n.childNodes.forEach((c) => { if (c.nodeType === 1) { if ((cls && c.className.split(' ').indexOf(cls) >= 0) || (!cls && c.localName === sel)) { out.push(c); } walk(c); } }); };
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}

export class Document extends Node {
  constructor() {
    super(null); this.ownerDocument = this; this.log = []; this.listeners = []; this.byId = new Map();
    this.documentElement = new Element(this, HTML_NS, 'html'); this.appendChild(this.documentElement);
    this.body = new Element(this, HTML_NS, 'body'); this.documentElement.appendChild(this.body); this.activeElement = this.body;
  }
  createElementNS(ns, name) { return new Element(this, ns, name); }
  createElement(name) { return new Element(this, HTML_NS, String(name).toLowerCase()); }
  createTextNode(t) { return new Text(this, String(t)); }
  getElementById(id) { return this.byId.get(id) || null; }
  addEventListener(type, fn, o) { this.listeners.push({ type: type, fn: fn, capture: !!(o === true || (o && o.capture)) }); }
  removeEventListener(type, fn) { this.listeners = this.listeners.filter((l) => !(l.type === type && l.fn === fn)); }
  emit(type, ev) { this.listeners.filter((l) => l.type === type).forEach((l) => l.fn(ev)); }
  querySelectorAll(sel) { return this.documentElement.querySelectorAll(sel); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}

/** A data block of a frame document (a script element of type application/json): its text, and attributes. */
export function dataBlock(doc, id, text, attrs) {
  const el = doc.createElement('script');
  el.setAttribute('type', 'application/json');
  Object.keys(attrs || {}).forEach((k) => el.setAttribute(k, attrs[k]));
  el.appendChild(doc.createTextNode(text));
  doc.body.appendChild(el);
  doc.byId.set(id, el);
  return el;
}
