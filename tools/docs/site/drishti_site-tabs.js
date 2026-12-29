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
/* The code tabs and the Copy button of every live example on a docs page (tools/docs/render_site.py draws them, the ```example <id>```
   blocks), and the height of each example's frame (the frame posts it once drawn). Picking a framework picks it on every example of the page and is kept in the address (?fw=react), so a link or a reload keeps it;
   nothing is stored. The arrow keys, Home and End move between the tabs (the tabs pattern of the ARIA practices). No HTML built from text. */
(function () {
  'use strict';
  var figures = Array.prototype.slice.call(document.querySelectorAll('figure.example'));
  if (!figures.length) { return; }

  function tabsOf(fig) { return Array.prototype.slice.call(fig.querySelectorAll('[role="tab"]')); }

  function show(fig, fw) {
    var tabs = tabsOf(fig), want = tabs.filter(function (t) { return t.getAttribute('data-fw') === fw; })[0] || tabs[0];
    tabs.forEach(function (t) {
      var on = t === want, panel = document.getElementById(t.getAttribute('aria-controls'));
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      if (panel) { panel.hidden = !on; }
    });
    return want;
  }

  function pick(fw) {
    figures.forEach(function (f) { show(f, fw); });
    var url = new URL(window.location.href);
    if (fw === 'plain') { url.searchParams.delete('fw'); } else { url.searchParams.set('fw', fw); }
    window.history.replaceState(null, '', url.toString());
  }

  // the example frame says its height once it has drawn ({type: 'drishti-example', id, status, height}; same origin only): the frame takes it
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (e.origin !== window.location.origin || !d || d.type !== 'drishti-example' || !(d.height > 0)) { return; }
    figures.forEach(function (f) {
      var frame = f.querySelector('iframe.example-frame');
      if (frame && frame.contentWindow === e.source) { frame.height = String(Math.max(160, Math.min(900, Math.ceil(d.height)))); }
    });
  });

  var start = new URLSearchParams(window.location.search).get('fw');
  if (start) { figures.forEach(function (f) { show(f, start); }); }

  figures.forEach(function (fig) {
    var tabs = tabsOf(fig);
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { pick(t.getAttribute('data-fw')); });
      t.addEventListener('keydown', function (e) {
        var j = e.key === 'ArrowRight' ? (i + 1) % tabs.length : e.key === 'ArrowLeft' ? (i - 1 + tabs.length) % tabs.length
          : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1;
        if (j < 0) { return; }
        e.preventDefault();
        pick(tabs[j].getAttribute('data-fw'));
        tabs[j].focus();
      });
    });
    var copy = fig.querySelector('.example-copy');
    if (copy) {
      copy.addEventListener('click', function () {
        var open = fig.querySelector('[role="tabpanel"]:not([hidden])'), text = open ? open.textContent : '';
        var done = function (words) { copy.textContent = words; setTimeout(function () { copy.textContent = 'Copy'; }, 1600); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () { done('Copied'); }, function () { done('Copy failed'); });
        } else { done('Copy failed'); }
      });
    }
  });
})();
