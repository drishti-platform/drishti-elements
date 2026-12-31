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
/* What axe does not decide and the keyboard needs, read off the drawn DOM: every control can be reached, has a name, and a composite widget
   (tabs, radios, tree, list box, menu) is one tab stop its arrow keys move in. It only reads (no layout, no computed style), so the same checks
   run in a page and, on a small document, under node --test. Nodes not drawn (`hidden`) are skipped. */

const NATIVE = { BUTTON: true, SELECT: true, TEXTAREA: true, SUMMARY: true };
const WIDGET_ROLES = ['button', 'link', 'checkbox', 'radio', 'switch', 'tab', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'option', 'treeitem', 'slider', 'spinbutton', 'combobox', 'textbox', 'searchbox'];
/** Roles that say an element is nothing to use. */
const INERT_ROLES = ['img', 'presentation', 'none'];
/** Composite roles whose items are one tab stop, and the roles of those items. */
const COMPOSITES = {
  tablist: ['tab'], radiogroup: ['radio'], tree: ['treeitem'], listbox: ['option'],
  menu: ['menuitem', 'menuitemcheckbox', 'menuitemradio'], menubar: ['menuitem', 'menuitemcheckbox', 'menuitemradio']
};
const IDREFS = ['aria-controls', 'aria-labelledby', 'aria-describedby', 'aria-activedescendant', 'aria-owns'];

const attr = (el, name) => (el.getAttribute ? el.getAttribute(name) : null);
const has = (el, name) => (el.hasAttribute ? el.hasAttribute(name) : false);
const tag = (el) => String(el.tagName || '').toUpperCase();
const kids = (el) => Array.from(el.children || []);
const role = (el) => attr(el, 'role') || '';
const hidden = (el) => !!el.hidden || has(el, 'hidden');
const disabled = (el) => !!el.disabled || (has(el, 'disabled')) || attr(el, 'aria-disabled') === 'true';

/** A short name of an element for a problem's words. */
export function describe(el) {
  const id = attr(el, 'id'), cls = String(el.className || '').split(/\s+/).filter(Boolean)[0];
  return tag(el).toLowerCase() + (role(el) ? '[role=' + role(el) + ']' : '') + (id ? '#' + id : cls ? '.' + cls : '');
}

/** Whether the element can take the keyboard focus at all (a roving item with tabindex -1 can). */
export function isFocusable(el) {
  const t = tag(el);
  if (NATIVE[t] || (t === 'INPUT' && attr(el, 'type') !== 'hidden') || (t === 'A' && has(el, 'href'))) { return true; }
  return has(el, 'tabindex') || (typeof el.tabIndex === 'number' && el.tabIndex >= 0) || has(el, 'contenteditable');
}

/** The element's place in the tab order: -1 when the Tab key does not stop there. */
export function tabStop(el) {
  if (!isFocusable(el) || disabled(el)) { return -1; }
  if (typeof el.tabIndex === 'number') { return el.tabIndex; }
  const a = attr(el, 'tabindex');
  return a === null ? 0 : Number(a);
}

/** Every drawn element of a subtree, the root first; `ancestors` are the ones between it and the root. */
export function walkDrawn(root, visit, ancestors = []) {
  if (hidden(root)) { return; }
  visit(root, ancestors);
  const next = ancestors.concat([root]);
  kids(root).forEach((c) => walkDrawn(c, visit, next));
}

function byId(root) {
  const out = new Map();
  const walk = (n) => { const id = attr(n, 'id'); if (id && !out.has(id)) { out.set(id, n); } kids(n).forEach(walk); };
  let top = root;
  while (top.parentNode && top.parentNode.getAttribute) { top = top.parentNode; }
  walk(top);
  return out;
}

/** The words an element says: its own text, without the parts hidden from assistive technology or not drawn. */
function words(el) {
  const inner = kids(el);
  if (!inner.length) { return String(el.textContent || '').trim(); }
  const own = Array.from(el.childNodes || []).filter((n) => n.nodeType === 3).map((n) => n.textContent).join('') || el.text || '';
  return [own.trim()].concat(inner.filter((c) => !hidden(c) && attr(c, 'aria-hidden') !== 'true').map(words)).filter(Boolean).join(' ');
}

/**
 * The accessible name, as far as the markup says it (the browser's full algorithm is axe's).
 * @param {Element} el
 * @param {Element[]} ancestors
 * @param {Map<string, Element>} ids
 * @param {Element[]} labels every `<label for>` of the tree
 * @returns {string}
 */
export function nameOf(el, ancestors, ids, labels) {
  const by = attr(el, 'aria-labelledby');
  if (by) {
    const t = by.split(/\s+/).map((i) => (ids.has(i) ? words(ids.get(i)) : '')).join(' ').trim();
    if (t) { return t; }
  }
  const own = (attr(el, 'aria-label') || '').trim() || (attr(el, 'title') || '').trim() || (attr(el, 'alt') || '').trim();
  if (own) { return own; }
  const id = attr(el, 'id'), t = tag(el);
  const label = (id && labels.find((l) => attr(l, 'for') === id)) || ancestors.find((a) => tag(a) === 'LABEL');
  if (label && words(label)) { return words(label); }
  if (t === 'INPUT') { return ['button', 'submit', 'reset'].includes(attr(el, 'type')) ? String(el.value || attr(el, 'value') || '').trim() : ''; }
  return t === 'SELECT' || t === 'TEXTAREA' ? '' : words(el);
}

/**
 * The keyboard and name problems of a drawn subtree.
 * @param {Element} root
 * @returns {string[]} one line per problem, `<rule>: <element>: <words>`; empty when there are none
 */
export function keyboardProblems(root) {
  const out = [], ids = byId(root), labels = [], all = [];
  walkDrawn(root, (el, ancestors) => { all.push([el, ancestors]); if (tag(el) === 'LABEL') { labels.push(el); } });
  const say = (rule, el, why) => out.push(rule + ': ' + describe(el) + ': ' + why);

  for (const [el, ancestors] of all) {
    const r = role(el), focusable = isFocusable(el), managed = ancestors.some((a) => has(a, 'aria-activedescendant'));
    if (typeof el.tabIndex === 'number' ? el.tabIndex > 0 : Number(attr(el, 'tabindex')) > 0) {
      say('tab-order', el, 'a positive tabindex reorders the page\'s tab order');
    }
    if (focusable && INERT_ROLES.includes(r)) { say('role', el, 'the keyboard stops on it and its role says it cannot be used'); }
    if (WIDGET_ROLES.includes(r) && !focusable && !managed && !disabled(el)) { say('reach', el, 'a ' + r + ' the keyboard cannot focus'); }
    if (focusable || WIDGET_ROLES.includes(r)) {
      if (!nameOf(el, ancestors, ids, labels)) { say('name', el, 'no accessible name'); }
      if (ancestors.some((a) => attr(a, 'aria-hidden') === 'true') || attr(el, 'aria-hidden') === 'true') { say('hidden-focus', el, 'focusable but hidden from assistive technology'); }
      const outer = ancestors.find((a) => tag(a) === 'BUTTON' || tag(a) === 'A' || WIDGET_ROLES.includes(role(a)) && role(a) !== 'treeitem' && role(a) !== 'combobox');
      if (outer) { say('nested', el, 'a control inside the control ' + describe(outer)); }
    }
    for (const a of IDREFS) {
      const v = attr(el, a);
      if (!v || (a === 'aria-controls' && attr(el, 'aria-expanded') === 'false')) { continue; }
      v.split(/\s+/).filter((i) => i && !ids.has(i)).forEach((i) => say('idref', el, a + ' names no element "' + i + '"'));
    }
    if (r === 'tab' && !has(el, 'aria-selected')) { say('selected', el, 'a tab says aria-selected'); }
    if (COMPOSITES[r] && !disabled(el)) { composite(el, r, say); }
  }
  return out;
}

/** The items of a composite: its roles, not those of a composite inside it. */
export function itemsOf(el) {
  const roles = COMPOSITES[role(el)] || [], out = [];
  const walk = (n) => kids(n).forEach((c) => {
    if (hidden(c)) { return; }
    if (roles.includes(role(c))) { out.push(c); }
    if (!COMPOSITES[role(c)]) { walk(c); }
  });
  walk(el);
  return out;
}

function composite(el, r, say) {
  const items = itemsOf(el).filter((i) => !disabled(i));
  if (!items.length) { return; }
  if (has(el, 'aria-activedescendant')) {
    if (tabStop(el) < 0) { say('roving', el, 'aria-activedescendant on an element the Tab key does not reach'); }
    return;
  }
  const stops = items.filter((i) => tabStop(i) >= 0);
  if (stops.length !== 1) { say('roving', el, stops.length + ' tab stops among the items of a ' + r + ' (one, the arrows move)'); return; }
  const chosen = items.find((i) => attr(i, 'aria-selected') === 'true');
  if (r === 'tablist' && chosen && chosen !== stops[0]) { say('roving', el, 'the tab stop is not the selected tab'); }
}

/**
 * Presses one key again and again in a composite and records where the focus goes: the arrows must visit every enabled item and come back.
 * @param {{items: function(): Element[], focused: function(): Element, press: function(Element, string): (void|Promise<void>), key: string}} o
 *   `items` the enabled items (read after each press: they may be redrawn), `press` the page's own way of pressing a key on an element
 * @returns {Promise<string[]>} problems in words; empty when every item was visited and the walk returned to its start
 */
export async function walkProblems(o) {
  const start = o.focused(), count = o.items().length, seen = [start];
  for (let i = 0; i < count; i += 1) {
    await o.press(o.focused(), o.key);
    seen.push(o.focused());
  }
  const out = [];
  o.items().forEach((it) => { if (!seen.includes(it)) { out.push('walk: ' + describe(it) + ': ' + o.key + ' never reaches it'); } });
  if (seen[seen.length - 1] !== start) { out.push('walk: ' + describe(seen[seen.length - 1]) + ': ' + o.key + ' does not come back round after ' + count + ' presses'); }
  return out;
}
