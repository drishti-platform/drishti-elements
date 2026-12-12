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
/* The live-delta harness: a stand-in stream and a stand-in server. window.__harness = {ready, push(ev), pause(on), asks, served}. */
(function () {
  'use strict';
  var E = window.Drishti.elements, L = E.linked, V = E.linked_live, h = window.__harness = { ready: false, asks: 0, served: 0 };
  try {
    var frame = new L.PageFrame().declare('t', { key: ['id'] }), clock = new L.PageClock(), handlers = {};
    frame.ingest('t', { query: null, asOf: 'live' }, { rows: [{ id: 'a', amt: 1 }, { id: 'b', amt: 2 }], names: ['id', 'amt'], version: { epoch: 1, seq: 1 } });
    var serverRows = { a: 1, b: 2 };
    var co = new L.LinkCoordinator({ frame: frame, clock: clock, debounce: 20 });
    co.register({ id: 'total', kind: 'metric' }, { entry: 't', ask: function () {
      h.asks++; var n = Object.keys(serverRows).length, sum = Object.keys(serverRows).reduce(function (s, k) { return s + serverRows[k]; }, 0);
      return Promise.resolve({ count: n, version: frame.snapshot().t, marks: {}, total: sum });
    }, onAnswer: function (a) { document.getElementById('metric').textContent = 'server says ' + a.count + ' rows, total ' + a.total; h.served++; } });
    var ad = new V.LiveDeltaAdapter({ frame: frame, coordinator: co, clock: clock, entry: 't', askEvery: 100,
      channel: { subscribe: function (hs) { Object.assign(handlers, hs); return function () {}; } } });
    ad.mount(document.getElementById('status'));
    ad.load({ rows: [{ id: 'a', version: 1, doc: { id: 'a', amt: 1 } }, { id: 'b', version: 1, doc: { id: 'b', amt: 2 } }], names: ['id', 'amt'], version: { epoch: 1, seq: 1 } });
    function draw() {
      var s = frame.slotOf('t'), ul = document.getElementById('list'); ul.textContent = '';
      for (var i = 0; i < s.table.length; i++) { var li = document.createElement('li'); li.textContent = s.table.value('id', i) + '=' + s.table.value('amt', i); ul.appendChild(li); }
    }
    var v = frame.view('t', { id: 'list' }); v.on('change', draw); draw();
    h.push = function (ev) { ev.upserts && ev.upserts.forEach(function (r) { serverRows[r.id] = r.doc.amt; }); (ev.removes || []).forEach(function (k) { delete serverRows[k]; }); handlers.rows(ev); };
    h.pause = function (on) { clock.pause(on); };
    h.ready = true;
  } catch (e) { h.error = String(e && e.stack || e); h.ready = true; }
})();
