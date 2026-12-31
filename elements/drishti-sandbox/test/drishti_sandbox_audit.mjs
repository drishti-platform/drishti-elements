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
/* An audit of a rendered tree written APART from the renderer and NOT generated from the vocabulary file (contract 9.1, I2): a mistake in
   one is caught by the other. Every node under the root is an element of these lists in its namespace, or text; no attribute can take
   an address or run code; every id carries the prefix; a url() names only a local, prefixed id; no style value names a resource. */
import { HTML_NS, SVG_NS } from './drishti_sandbox_fake_dom.mjs';

const HTML = new Set('div span p h1 h2 h3 h4 ul ol li table thead tbody tr th td label button input select option textarea canvas'.split(' '));
const SVG = new Set('svg g defs path line polyline polygon rect circle ellipse text tspan clipPath linearGradient stop'.split(' '));
const BAD_NAME = /^(on|href$|src$|srcset$|srcdoc$|action$|formaction$|xlink:|xmlns|xml:|data|poster$|background$|codebase$|ping$|rel$|http-equiv$|content$|style$|name$|target$|download$|is$|slot$|nonce$|for$|form$|list$|attributename$|begin$|values$|to$|from$|by$|autofocus$|contenteditable$|popover)/i;
const BAD_VALUE = /javascript:|vbscript:|data:|blob:|https?:|\/\/|@import|image-set\(|expression\(/i;
const BAD_STYLE = /url\(|image|@|\\|expression|attr\(|var\(|src\(|[;{}<>"'!]/i;
const TEXT_ATTRS = new Set(['title', 'aria-label', 'placeholder', 'value']);

/** @returns {{ok: boolean, nodes: number, bad: string[]}} */
export function audit(root) {
  const bad = [];
  let n = 0;
  const stack = root.childNodes.slice();
  while (stack.length) {
    const node = stack.pop();
    n++;
    if (node.nodeType === 3) { continue; }
    if (node.nodeType !== 1) { bad.push('node type ' + node.nodeType); continue; }
    const ok = (node.namespaceURI === HTML_NS && HTML.has(node.localName)) || (node.namespaceURI === SVG_NS && SVG.has(node.localName));
    if (!ok) { bad.push('element ' + node.namespaceURI + ' ' + node.localName); }
    for (const a of node.attributes) {
      if (a.namespaceURI || BAD_NAME.test(a.name)) { bad.push('attribute ' + a.name + ' on ' + node.localName); }
      if (a.name === 'id' && !/^u-[A-Za-z][A-Za-z0-9_-]*$/.test(a.value)) { bad.push('id without the prefix: ' + a.value); }
      if (TEXT_ATTRS.has(a.name)) { continue; }
      if (BAD_VALUE.test(a.value) || (/url\(/i.test(a.value) && !/^url\(#u-[A-Za-z][A-Za-z0-9_-]*\)$/.test(a.value))) { bad.push('value of ' + a.name + ': ' + a.value.slice(0, 60)); }
    }
    for (const k of Object.keys(node.style.props)) {
      if (BAD_STYLE.test(node.style.props[k])) { bad.push('style ' + k + ': ' + node.style.props[k].slice(0, 60)); }
    }
    node.childNodes.forEach((c) => stack.push(c));
    if (bad.length > 20) { break; }
  }
  return { ok: bad.length === 0, nodes: n, bad: bad.slice(0, 20) };
}
