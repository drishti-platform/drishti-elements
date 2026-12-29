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
/* The docs site's search (tools/docs/render_site.py), on every page. The box in the header ("/" focuses it) loads the index
   (drishti_site-search-index.js, window.DRISHTI_SITE_INDEX) the first time it is used and lists the best matches under itself, grouped by
   kind: pages, components, attributes, properties, options, events, methods, tokens, examples. Enter opens the search page with every match.
   Ranking: a page title, then a symbol's name, then a heading, then the page's words; a word matches at the start of a word first.
   No request to another address, no HTML built from text: every result is made of elements and text nodes. */
(function () {
  'use strict';
  var form = document.querySelector('form.find');
  var box = document.getElementById('q');
  if (!form || !box) { return; }
  var base = form.getAttribute('data-base') || '';
  var panel = document.getElementById('find-results');
  var state = document.getElementById('search-state');
  var list = document.getElementById('search-results');
  var MAX = 50, DROP = 12, AROUND = 90;
  var KINDS = ['page', 'component', 'attribute', 'property', 'option', 'event', 'method', 'token', 'example'];
  var LABEL = { page: 'Pages', component: 'Components', attribute: 'Attributes', property: 'Properties', option: 'Options', event: 'Events',
                method: 'Methods', token: 'Tokens', example: 'Examples' };

  function terms(q) { return q.toLowerCase().split(/\s+/).filter(function (t) { return t.length > 1 || /[<:-]/.test(t); }); }

  function hit(text, t) {          // 3: the text is the word, 2: a word of it starts with the word, 1: it holds the word, 0: no
    var low = text.toLowerCase();
    if (low === t) { return 3; }
    var i = low.indexOf(t);
    if (i < 0) { return 0; }
    return (i === 0 || /[^a-z0-9]/.test(low.charAt(i - 1))) ? 2 : 1;
  }

  // a heading is its words, or [words, anchor] where the anchor is not the one slug() gives (render_site.py: slugify, the same rule)
  function slug(words) { return words.toLowerCase().replace(/[`*]/g, '').replace(/[^a-z0-9 _-]/g, '').trim().replace(/ /g, '-'); }
  function heads(p) {
    if (!p.hh) { p.hh = p.h.map(function (x) { return typeof x === 'string' ? [x, slug(x)] : x; }); }
    return p.hh;
  }

  function count(text, t) { var n = 0, i = text.indexOf(t); while (i >= 0 && n < 20) { n++; i = text.indexOf(t, i + t.length); } return n; }

  function scorePage(p, ts) {
    var body = p.x.toLowerCase(), total = 0, best = null, bestHits = 0;
    for (var i = 0; i < ts.length; i++) {
      var t = ts[i], h = hit(p.t, t), s = h ? 30 + h * 10 : 0;
      if (heads(p).some(function (x) { return x[0].toLowerCase().indexOf(t) >= 0; })) { s += 12; }
      s += Math.min(count(body, t), 5);
      if (!s) { return null; }                                                      // every word must be on the page
      total += s;
    }
    heads(p).forEach(function (x) {
      var name = x[0].toLowerCase(), n = ts.filter(function (t) { return name.indexOf(t) >= 0; }).length;
      if (n > bestHits) { best = x; bestHits = n; }
    });
    var kind = p.u.indexOf('components/') === 0 && !/README/.test(p.u) ? 'component' : 'page';
    return { kind: kind, title: p.t + (best && kind === 'page' ? ': ' + best[0] : ''), url: p.u + (best ? '#' + best[1] : ''),
             where: p.s, score: total + bestHits * 4, text: p.x, body: body };
  }

  function scoreSymbol(s, ts, pages) {    // s: [name, kind, anchor, the index of its page]
    var total = 0, named = false, page = pages[s[3]] || { t: '', u: '' };
    for (var i = 0; i < ts.length; i++) {
      var h = hit(s[0], ts[i]);
      if (h) { total += 20 + h * 8; named = true; } else if (page.t.toLowerCase().indexOf(ts[i]) >= 0) { total += 4; } else { return null; }
    }
    if (!named) { return null; }                                                    // at least one word in the name
    return { kind: s[1], title: s[0], url: page.u + '#' + s[2], where: page.t, score: total };
  }

  function find(q) {
    var data = window.DRISHTI_SITE_INDEX || { pages: [], symbols: [] }, ts = terms(q);
    if (!ts.length) { return []; }
    var found = data.pages.map(function (p) { return scorePage(p, ts); });
    found = found.concat((data.symbols || []).map(function (s) { return scoreSymbol(s, ts, data.pages); }));
    return found.filter(Boolean).sort(function (a, b) { return b.score - a.score || a.title.length - b.title.length; });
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
    if (!r.text) { return ''; }
    var at = -1;
    ts.forEach(function (t) { var j = r.body.indexOf(t); if (j >= 0 && (at < 0 || j < at)) { at = j; } });
    if (at < 0) { return r.text.slice(0, AROUND * 2); }
    var from = Math.max(0, at - AROUND), to = Math.min(r.text.length, at + AROUND);
    return (from > 0 ? '… ' : '') + r.text.slice(from, to) + (to < r.text.length ? ' …' : '');
  }

  function grouped(found, limit) {
    var top = found.slice(0, limit), groups = {};
    top.forEach(function (r) { (groups[r.kind] = groups[r.kind] || []).push(r); });
    return KINDS.filter(function (k) { return groups[k]; }).map(function (k) { return [k, groups[k]]; });
  }

  function clear(el) { while (el.firstChild) { el.removeChild(el.firstChild); } }

  // -- the box in the header -------------------------------------------------------------------------------------------------------
  var loading = null, timer = 0;
  function load() {
    if (window.DRISHTI_SITE_INDEX) { return Promise.resolve(); }
    if (!loading) {
      loading = new Promise(function (ok, fail) {
        var s = document.createElement('script');
        s.src = form.getAttribute('data-index');
        s.onload = ok;
        s.onerror = fail;
        document.head.appendChild(s);
      });
    }
    return loading;
  }

  function drop(q) {
    if (!panel || list) { return; }                                                // the search page lists in the page itself
    clear(panel);
    var found = find(q), ts = terms(q);
    if (!ts.length) { panel.hidden = true; return; }
    if (!found.length) {
      var none = document.createElement('p');
      none.textContent = 'Nothing matches "' + q + '".';
      panel.appendChild(none);
    }
    grouped(found, DROP).forEach(function (g) {
      var h = document.createElement('p'), ul = document.createElement('ul');
      h.className = 'kind';
      h.textContent = LABEL[g[0]];
      g[1].forEach(function (r) {
        var li = document.createElement('li'), a = document.createElement('a'), where = document.createElement('span');
        a.href = base + r.url;
        a.appendChild(marked(r.title, ts));
        where.className = 'where';
        where.textContent = ' ' + r.where;
        li.appendChild(a);
        li.appendChild(where);
        ul.appendChild(li);
      });
      panel.appendChild(h);
      panel.appendChild(ul);
    });
    var all = document.createElement('a');
    all.href = form.getAttribute('action') + '?q=' + encodeURIComponent(q);
    all.className = 'all';
    all.textContent = 'Every match (' + found.length + ')';
    panel.appendChild(all);
    panel.hidden = false;
  }

  box.addEventListener('focus', function () { load().catch(function () {}); });
  box.addEventListener('input', function () {
    clearTimeout(timer);
    timer = setTimeout(function () {
      if (list) { searchPage(box.value, true); return; }
      load().then(function () { drop(box.value); }, function () {});
    }, 120);
  });
  box.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && panel) { panel.hidden = true; box.blur(); }
    if (e.key === 'ArrowDown' && panel && !panel.hidden) {
      var first = panel.querySelector('a');
      if (first) { e.preventDefault(); first.focus(); }
    }
  });
  if (panel) {
    panel.addEventListener('keydown', function (e) {
      var links = Array.prototype.slice.call(panel.querySelectorAll('a')), i = links.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' && i >= 0 && i < links.length - 1) { e.preventDefault(); links[i + 1].focus(); }
      if (e.key === 'ArrowUp' && i >= 0) { e.preventDefault(); (i === 0 ? box : links[i - 1]).focus(); }
      if (e.key === 'Escape') { panel.hidden = true; box.focus(); }
    });
  }
  document.addEventListener('click', function (e) { if (panel && !form.contains(e.target)) { panel.hidden = true; } });
  document.addEventListener('keydown', function (e) {
    var t = e.target, typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
    if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); box.focus(); }
  });

  // -- the search page ---------------------------------------------------------------------------------------------------------------
  function searchPage(q, write) {
    if (write) {
      var url = new URL(window.location.href);
      url.searchParams.set('q', q);
      window.history.replaceState(null, '', url.toString());
    }
    clear(list);
    var ts = terms(q);
    if (!ts.length) { state.textContent = 'Type words in the search box above.'; return; }
    var found = find(q);
    state.textContent = found.length ? (found.length > MAX ? 'The best ' + MAX + ' of ' + found.length + ' matches' : found.length + (found.length === 1 ? ' match' : ' matches')) + ' for "' + q + '".'
      : 'Nothing holds every word of "' + q + '".';
    grouped(found, MAX).forEach(function (g) {
      g[1].forEach(function (r) {
        var li = document.createElement('li'), a = document.createElement('a'), where = document.createElement('div');
        a.href = r.url;
        a.textContent = r.title;
        where.className = 'where';
        where.textContent = LABEL[r.kind] + ' · ' + r.where;
        li.appendChild(a); li.appendChild(where);
        var words = snippet(r, ts);
        if (words) { var p = document.createElement('p'); p.appendChild(marked(words, ts)); li.appendChild(p); }
        list.appendChild(li);
      });
    });
  }
  if (list && state) {
    var q = new URLSearchParams(window.location.search).get('q') || '';
    box.value = q;
    searchPage(q, false);
  }
})();
