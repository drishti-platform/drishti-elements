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
/* drishti-sandbox, the containment audit (contract 9.1, I2): an audit of the rendered tree written APART from the renderer and NOT
   generated from the vocabulary file, so a mistake in one is caught by the other. Every node under the root is an element of these lists in
   its namespace, or text; no attribute can take an address or run code; every id carries the prefix; a url() names only a local, prefixed id;
   no style value names a resource.

   It ships in every release and does nothing by itself: a server inlines it in a frame document only in harness mode (the containment
   suite), where the frame runtime answers a harness ask of kind "audit" with window.__drishtiAudit(). The Node tests load this same file
   (test/drishti_sandbox_audit.mjs), so the suite and the unit tests judge with one auditor. */
(function (g) {
  'use strict';
  var HTML_NS = 'http://www.w3.org/1999/xhtml', SVG_NS = 'http://www.w3.org/2000/svg';
  function set(words) { var s = Object.create(null); words.split(' ').forEach(function (w) { s[w] = true; }); return s; }
  var HTML = set('div span p h1 h2 h3 h4 ul ol li table thead tbody tr th td label button input select option textarea canvas');
  var SVG = set('svg g defs path line polyline polygon rect circle ellipse text tspan clipPath linearGradient stop');
  var BAD_NAME = /^(on|href$|src$|srcset$|srcdoc$|action$|formaction$|xlink:|xmlns|xml:|data|poster$|background$|codebase$|ping$|rel$|http-equiv$|content$|style$|name$|target$|download$|is$|slot$|nonce$|for$|form$|list$|attributename$|begin$|values$|to$|from$|by$|autofocus$|contenteditable$|popover)/i;
  var BAD_VALUE = /javascript:|vbscript:|data:|blob:|https?:|\/\/|@import|image-set\(|expression\(/i;
  var BAD_STYLE = /url\(|image|@|\\|expression|attr\(|var\(|src\(|[;{}<>"'!]/i;
  var TEXT_ATTRS = set('title aria-label placeholder value');
  var ID = /^u-[A-Za-z][A-Za-z0-9_-]*$/, LOCAL_URL = /^url\(#u-[A-Za-z][A-Za-z0-9_-]*\)$/;
  var list = Array.prototype.slice;

  /** @returns {{ok: boolean, nodes: number, bad: string[]}} */
  function audit(root) {
    var bad = [], n = 0, stack = list.call(root.childNodes);
    while (stack.length) {
      var node = stack.pop();
      n++;
      if (node.nodeType === 3) { continue; }
      if (node.nodeType !== 1) { bad.push('node type ' + node.nodeType); continue; }
      var ok = (node.namespaceURI === HTML_NS && HTML[node.localName] === true) || (node.namespaceURI === SVG_NS && SVG[node.localName] === true);
      if (!ok) { bad.push('element ' + node.namespaceURI + ' ' + node.localName); }
      var attrs = list.call(node.attributes);
      for (var i = 0; i < attrs.length; i++) {
        var a = attrs[i];
        if (a.namespaceURI || BAD_NAME.test(a.name)) { bad.push('attribute ' + a.name + ' on ' + node.localName); }
        if (a.name === 'id' && !ID.test(a.value)) { bad.push('id without the prefix: ' + a.value); }
        if (TEXT_ATTRS[a.name] === true) { continue; }
        if (BAD_VALUE.test(a.value) || (/url\(/i.test(a.value) && !LOCAL_URL.test(a.value))) { bad.push('value of ' + a.name + ': ' + a.value.slice(0, 60)); }
      }
      var st = node.style;
      for (var j = 0; st && j < st.length; j++) {
        var k = st.item(j), v = st.getPropertyValue(k);
        if (BAD_STYLE.test(v)) { bad.push('style ' + k + ': ' + v.slice(0, 60)); }
      }
      var kids = list.call(node.childNodes);
      for (var c = 0; c < kids.length; c++) { stack.push(kids[c]); }
      if (bad.length > 20) { break; }
    }
    return { ok: bad.length === 0, nodes: n, bad: bad.slice(0, 20) };
  }

  /** The frame's tree (#root) when called with no root, as the frame runtime calls it; a given root otherwise (the Node tests). */
  g.__drishtiAudit = function (root) {
    var r = root || (g.document && g.document.getElementById('root'));
    return r ? audit(r) : { ok: null, nodes: 0, bad: ['no root'] };
  };
})(typeof window !== 'undefined' ? window : globalThis);
