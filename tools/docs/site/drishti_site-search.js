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
/* The docs site's search (tools/docs/render_site.py): runs in the page over window.DRISHTI_SITE_INDEX (drishti_site-search-index.js, loaded
   before it on the search page only). No request to anywhere, no HTML built from text: every result is made of elements and text nodes. */
(function () {
  'use strict';
  var data = window.DRISHTI_SITE_INDEX || { pages: [] };
  var state = document.getElementById('search-state');
  var list = document.getElementById('search-results');
  var box = document.getElementById('q');
  if (!state || !list || !box) { return; }
  var MAX = 50, AROUND = 90;

  function terms(q) { return q.toLowerCase().split(/\s+/).filter(function (t) { return t.length > 1; }); }

  function count(text, t) { var n = 0, i = text.indexOf(t); while (i >= 0 && n < 20) { n++; i = text.indexOf(t, i + t.length); } return n; }

  function score(p, ts) {
    var title = p.t.toLowerCase(), body = p.x.toLowerCase(), total = 0, best = null, bestHits = 0;
    for (var i = 0; i < ts.length; i++) {
      var t = ts[i], s = 0;
      if (title.indexOf(t) >= 0) { s += 20; }
      s += count(body, t);
      if (!s && !p.h.some(function (h) { return h[0].toLowerCase().indexOf(t) >= 0; })) { return null; }   // every word must be on the page
      total += s;
    }
    p.h.forEach(function (h) {
      var name = h[0].toLowerCase(), hits = ts.filter(function (t) { return name.indexOf(t) >= 0; }).length;
      if (hits > bestHits) { best = h; bestHits = hits; }
    });
    return { page: p, score: total + bestHits * 8, heading: best, body: body };
  }

  function marked(text, ts) {
    var frag = document.createDocumentFragment(), low = text.toLowerCase(), i = 0;
    while (i < text.length) {
      var next = -1, len = 0;
      ts.forEach(function (t) { var j = low.indexOf(t, i); if (j >= 0 && (next < 0 || j < next)) { next = j; len = t.length; } });
      if (next < 0) { frag.appendChild(document.createTextNode(text.slice(i))); break; }
      if (next > i) { frag.appendChild(document.createTextNode(text.slice(i, next))); }
      var m = document.createElement('mark');
      m.textContent = text.slice(next, next + len);
      frag.appendChild(m);
      i = next + len;
    }
    return frag;
  }

  function snippet(r, ts) {
    var at = -1;
    ts.forEach(function (t) { var j = r.body.indexOf(t); if (j >= 0 && (at < 0 || j < at)) { at = j; } });
    if (at < 0) { return r.page.x.slice(0, AROUND * 2); }
    var from = Math.max(0, at - AROUND), to = Math.min(r.page.x.length, at + AROUND);
    return (from > 0 ? '… ' : '') + r.page.x.slice(from, to) + (to < r.page.x.length ? ' …' : '');
  }

  function run(q) {
    while (list.firstChild) { list.removeChild(list.firstChild); }
    var ts = terms(q);
    if (!ts.length) { state.textContent = 'Type words in the search box above.'; return; }
    var found = data.pages.map(function (p) { return score(p, ts); }).filter(Boolean).sort(function (a, b) { return b.score - a.score; });
    state.textContent = found.length ? (found.length > MAX ? 'The best ' + MAX + ' of ' + found.length + ' pages' : found.length + (found.length === 1 ? ' page' : ' pages')) + ' for "' + q + '".'
      : 'No page holds every word of "' + q + '".';
    found.slice(0, MAX).forEach(function (r) {
      var li = document.createElement('li'), a = document.createElement('a'), where = document.createElement('div'), p = document.createElement('p');
      a.href = r.page.u + (r.heading ? '#' + r.heading[1] : '');
      a.textContent = r.page.t + (r.heading ? ': ' + r.heading[0] : '');
      where.className = 'where';
      where.textContent = r.page.s + ' · ' + r.page.u;
      p.appendChild(marked(snippet(r, ts), ts));
      li.appendChild(a); li.appendChild(where); li.appendChild(p);
      list.appendChild(li);
    });
  }

  var timer = 0;
  box.addEventListener('input', function () {
    clearTimeout(timer);
    timer = setTimeout(function () {
      var url = new URL(window.location.href);
      url.searchParams.set('q', box.value);
      window.history.replaceState(null, '', url.toString());
      run(box.value);
    }, 150);
  });
  var q = new URLSearchParams(window.location.search).get('q') || '';
  box.value = q;
  run(q);
})();
