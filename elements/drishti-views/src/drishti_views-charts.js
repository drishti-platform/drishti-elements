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
/* The kinds of charts and maps. line, area, waterfall, histogram, scatter, candlestick, surface, graph, map and hbar's donut are
   drawn by drishti-chart's panel charts (and a graph by drishti-graph): one drawing of each, loaded the first time a view has such a
   panel (drishti-core's loader: a page that shows only words and tables never loads a chart engine). hbar's bars and gauge are drawn
   as elements (a bar's width, a meter). Every chart carries a data table, its text alternative, closed until opened. A map draws with
   drishti-chart's geo part and the vendored shapes (or the host's map helper, options.geo); geo: false turns maps off, in words. */
import { h } from '../../drishti-core/src/drishti_index.js';
import { defineKind } from './drishti_views-kinds.js';
import { say, toneClass, linkTo } from './drishti_views-cells.js';
import { marksOf, hasEffects, clickable } from './drishti_views-state.js';

/** The kinds drawn by drishti-chart's panel charts (hbar only in its donut shape). */
export const CHART_KINDS = Object.freeze(['line', 'area', 'waterfall', 'histogram', 'scatter', 'candlestick', 'surface', 'graph', 'map', 'treemap']);

const list = (x) => (Array.isArray(x) ? x : []);
/* a surface point's place among its marks, row by row: the engine's datum is [column, row, value] (contract 1.2) */
const surfaceIndex = (datum, d) => { const v = Array.isArray(datum) ? datum : datum && datum.value; return Array.isArray(v) ? v[1] * list(d && d.x).length + v[0] : -1; };
const str = (v) => (v === null || v === undefined ? '' : String(v));
const LIMIT_ROWS = 500;
/** The chart kinds whose marks fire point-click (a point, a step, a candle, an x position). */
const POINT_CHARTS = { line: true, area: true, scatter: true, waterfall: true, candlestick: true, treemap: true, surface: true };

/**
 * The rows of a chart's data table: its column heads and rows of text (at most 500 rows).
 * @param {string} kind
 * @param {Object} d the panel's data
 * @param {Object<string, string>} [messages] the view's words over the painter's
 * @returns {{columns: string[], rows: string[][]}}
 */
export function chartTable(kind, d, messages) {
  d = d || {};
  const w = (k) => say(messages, k), unit = (t) => (d.unit ? t + ' (' + d.unit + ')' : t);
  let columns = [], rows = [];
  if (kind === 'line' || kind === 'area') {
    const s = list(d.series);
    columns = [''].concat(s.map((x) => str(x && x.label)));
    rows = list(d.x).map((x, i) => [str(x)].concat(s.map((y) => str(list(y && y.values)[i]))));
  } else if (kind === 'treemap') {
    columns = ['', '', ''];
    rows = list(d.cells).map((c) => [str(c && c.group), str(c && c.label), str(c && (c.text || c.value))]);
  } else if (kind === 'hbar') {
    columns = ['', ''];
    rows = list(d.bars).map((b) => [str(b && b.label), str(b && (b.text || b.value))]);
  } else if (kind === 'waterfall') {
    columns = [w('colStep'), unit(w('colAmount'))];
    rows = list(d.steps).map((s) => [str(s && s.label), str(s && (s.text || s.value))]);
  } else if (kind === 'histogram') {
    columns = [unit(w('colRange')), w('colCount')];
    rows = list(d.bins).map((b) => [str(b && (b.label || b.from)), str(b && b.count)]);
  } else if (kind === 'scatter') {
    const grouped = d.groups !== undefined && d.groups !== null && d.groups !== false && (!Array.isArray(d.groups) || d.groups.length > 0);
    columns = [w('colPoint')].concat(grouped ? [w('colGroup')] : [], [str(d.xLabel || 'x'), str(d.yLabel || 'y')]);
    rows = list(d.points).map((p, i) => [str(p && (p.label || i + 1))].concat(grouped ? [str(p && p.group)] : [], [str(p && (p.xText || p.x)), str(p && (p.yText || p.y))]));
  } else if (kind === 'candlestick') {
    columns = ['', 'open', 'high', 'low', 'close'].concat(d.volume ? ['volume'] : []);
    rows = list(d.candles).map((c) => [str(c && c.x)].concat(['open', 'high', 'low', 'close'].map((k) => str(c && (c[k + 'Text'] || c[k]))), d.volume ? [str(c && (c.volumeText || c.volume))] : []));   // the producer's texts (contract)
  } else if (kind === 'surface') {
    columns = [''].concat(list(d.x).map(str));
    rows = list(d.y).map((y, i) => [str(y)].concat(list(list(d.z)[i]).map(str)));
  } else if (kind === 'graph') {
    columns = ['from', 'to', ''];
    const label = new Map(list(d.nodes).map((n) => [str(n && n.id), str(n && (n.label || n.id))]));
    rows = list(d.edges).map((e) => [label.get(str(e && e.from)) || str(e && e.from), label.get(str(e && e.to)) || str(e && e.to), str(e && e.label)]);
  } else if (kind === 'map') {
    const sh = d.shade || {};
    columns = ['', str(sh.label)];
    rows = list(sh.items).map((it) => [str(it && it.code), str(it && (it.text || it.value))]);
    list(d.points).forEach((pt) => { if (pt) { rows.push([str(pt.label || (pt.lat + ', ' + pt.lon)), str(pt.text || pt.value)]); } });   // contract 1.1: bubbles
  }
  return { columns: columns, rows: rows.slice(0, LIMIT_ROWS) };
}

function dataTable(ctx, kind, d) {
  const doc = ctx.doc, t = chartTable(kind, d);
  const table = h(doc, 'table', { cls: 'dv-tbl' }, [h(doc, 'thead', {}, [h(doc, 'tr', {}, t.columns.map((c) => h(doc, 'th', { text: c, attrs: { scope: 'col' } })))]),
    h(doc, 'tbody', {}, t.rows.map((r) => h(doc, 'tr', {}, r.map((c, i) => h(doc, i ? 'td' : 'th', { text: c, attrs: i ? null : { scope: 'row' } })))))]);
  return h(doc, 'details', { cls: 'dv-data' }, [h(doc, 'summary', { text: say(ctx.messages, 'dataTable') }), h(doc, 'div', { cls: 'dv-tbl-scroll' }, [table])]);
}

const SWATCHES = ['link', 'accent', 'ok', 'neg', 'warn', 'bad', 'muted', 'ink'];
const TONES = new Set(SWATCHES.concat(['pos']));
/**
 * The legend of a line or an area of several series (contract 1.2 layers or by), as elements: each series' name and its colour (the
 * series' tone, else the palette's place, as drishti-chart draws it); a bar, an area or a point says so in its swatch's shape.
 */
function legendOf(ctx, kind, d) {
  const doc = ctx.doc, m = ctx.messages;
  if (kind === 'hbar') {                                         // a donut: each label with its amount and its share of the whole
    const ok = list(d && d.bars).filter((b) => b && typeof b.value === 'number');
    const whole = ok.reduce((a, b) => a + Math.abs(b.value), 0) || 1;
    return ok.length ? h(doc, 'ul', { cls: 'dv-legend dv-donut-legend', attrs: { 'aria-label': say(m, 'legend') } }, ok.map((b, i) => h(doc, 'li', {}, [
      h(doc, 'span', { cls: 'dv-sw dv-sw-bar', style: { '--dv-sw': 'var(--d-' + SWATCHES[i % SWATCHES.length] + ')' } }), str(b.label) + ' ',
      h(doc, 'span', { cls: 'dv-mono', text: str(b.text || b.value) + ' · ' + (Math.round(Math.abs(b.value) / whole * 1000) / 10) + '%' })]))) : null;
  }
  const s = (kind === 'line' || kind === 'area') ? list(d && d.series) : [];
  const limit = d && d.limit !== undefined && d.limit !== null && d.limit !== false;
  if (s.length < 2 && !limit) { return null; }
  const items = s.map((x, i) => {
    const tone = x && TONES.has(x.tone) ? x.tone : i > 0 ? SWATCHES[i % SWATCHES.length] : 'link';
    return h(doc, 'li', {}, [h(doc, 'span', { cls: 'dv-sw dv-sw-' + ((x && x.mark) || 'line'), style: { '--dv-sw': 'var(--d-' + tone + ')' } }),
      str(x && x.label) + (x && x.axis === 'right' ? ' (right)' : '')]);
  });
  if (limit) { items.push(h(doc, 'li', {}, [h(doc, 'span', { cls: 'dv-sw dv-sw-limit', style: { '--dv-sw': 'var(--d-bad)' } }), str(d.limitLabel) || say(m, 'limitLabel')])); }
  return h(doc, 'ul', { cls: 'dv-legend', attrs: { 'aria-label': say(m, 'legend') } }, items);
}

/** The foot under a chart: the producer's mark text and its source entity (a link); a scatter's or graph's "more not drawn"; a candlestick's last and change. */
function footOf(ctx, kind, d) {
  const doc = ctx.doc, m = ctx.messages, kids = [];
  d = d || {};
  if (kind === 'line' || kind === 'area') {
    if (typeof d.markText === 'string' && d.markText) { kids.push(h(doc, 'span', { cls: 'dv-mono', text: d.markText })); }
    if (d.source && typeof d.source === 'object' && d.source.id) { kids.push(linkTo(ctx, { kind: d.source.kind, id: d.source.id, mnemonic: d.source.mnemonic || null }, str(d.source.id))); }
  } else if (kind === 'scatter' && d.more) { kids.push(h(doc, 'span', { text: say(m, 'chartMorePoints', { count: d.more }) }));
  } else if (kind === 'graph' && d.more) { kids.push(h(doc, 'span', { text: say(m, 'chartMoreEntities', { count: d.more }) }));
  } else if (kind === 'histogram') {
    const marks = list(d.markers).map((k) => h(doc, 'span', { cls: 'dv-foot-mark' }, [h(doc, 'span', { cls: 'dv-sw ' + 'dv-sw-line', style: { '--dv-sw': 'var(--d-' + (TONES.has(k && k.tone) ? k.tone : 'accent') + ')' } }), str((k && k.label) || '') + ' ', h(doc, 'span', { cls: 'dv-mono', text: str(k && k.text) })]));
    kids.push.apply(kids, marks);
    kids.push(h(doc, 'span', { cls: 'dv-mono', text: say(m, d.dropped ? 'valuesDropped' : 'valuesLeftOut', { count: d.count || 0, dropped: d.dropped }) }));
  } else if (kind === 'candlestick' && d.last) {
    kids.push(h(doc, 'span', {}, [say(m, 'lastWord') + ' ', h(doc, 'span', { cls: 'dv-mono', text: str(d.last) })]));
    kids.push(h(doc, 'span', { cls: 'dv-mono ' + toneClass(d.tone), text: str(d.change) }));
  }
  return kids.length ? h(doc, 'div', { cls: 'dv-chart-foot' }, kids) : null;
}

/** The accessible name of a chart: the title and what the picture holds, by kind (as the server's macros word it). */
function labelOf(ctx, kind, panel) {
  const d = panel.data || {}, m = ctx.messages, title = panel.title || panel.id, n = (x) => list(x).length;
  let what = '';
  if (kind === 'line' || kind === 'area') { what = list(d.x).map(str).join(', ');
  } else if (kind === 'surface') { what = say(m, 'chartGrid', { rows: n(d.y), cols: n(d.x) });
  } else if (kind === 'hbar') { what = say(m, 'chartShares', { count: list(d.bars).filter((b) => b && typeof b.value === 'number').length, total: str(d.total) });
  } else if (kind === 'waterfall') { const st = list(d.steps), last = st[st.length - 1]; what = say(m, 'chartSteps', { count: st.length }) + (last && last.text ? say(m, 'chartEnding', { text: last.text }) : '');
  } else if (kind === 'histogram') { what = say(m, 'chartValues', { count: d.count || 0, bins: n(d.bins) });
  } else if (kind === 'scatter') { what = say(m, 'chartPoints', { count: n(d.points), x: d.xLabel || 'x', y: d.yLabel || 'y' });
  } else if (kind === 'candlestick') { const cs = list(d.candles); what = say(m, 'chartBars', { count: cs.length }) + (cs.length ? say(m, 'chartFromTo', { from: str(cs[0] && cs[0].x), to: str(cs[cs.length - 1] && cs[cs.length - 1].x) }) : '') + (d.last ? say(m, 'chartLast', { last: d.last }) : '');
  } else if (kind === 'graph') { what = say(m, 'chartGraph', { count: n(d.nodes), relations: n(d.edges) }); }
  return what ? title + ': ' + what : title;
}

/** A graph's entities as a list under the chart (a keyboard reaches each; the focus is badged), as the server's macro lists them. */
function entitiesOf(ctx, d) {
  const doc = ctx.doc, ns = list(d && d.nodes);
  if (!ns.length) { return null; }
  const ul = h(doc, 'ul', { cls: 'dv-links dv-entities' }, ns.map((n) => {
    n = n || {};
    const name = str(n.label || n.id), link = n.link && typeof n.link === 'object' && n.link.kind && n.link.id ? linkTo(ctx, n.link, name) : name;
    return h(doc, 'li', {}, [h(doc, 'span', { cls: 'dv-links-label', text: str(n.group) }), h(doc, 'span', {}, [link, n.focus ? h(doc, 'span', { cls: 'dv-chip', text: say(ctx.messages, 'thisView') }) : null])]);
  }));
  return h(doc, 'details', { cls: 'dv-data dv-entities-box' }, [h(doc, 'summary', { text: say(ctx.messages, 'entities') }), ul]);
}

/** A chart drawn by drishti-chart's panel charts. */
function engineKind(kind) {
  return {
    chart: true,
    paint(body, panel, ctx) {
      const doc = ctx.doc;
      const k = kind === 'hbar' ? 'donut' : kind;
      const el = h(doc, 'div', { cls: 'dv-chart dv-chart-' + k, attrs: { 'data-r-chart': '', role: 'img', 'aria-label': labelOf(ctx, kind, panel), 'data-view': panel.data.view || null } });
      el.__drishti = { kind: k, data: panel.data };
      let table = dataTable(ctx, kind, panel.data);
      let legend = legendOf(ctx, kind, panel.data), foot = footOf(ctx, kind, panel.data), ents = kind === 'graph' ? entitiesOf(ctx, panel.data) : null;
      const box = h(doc, 'div', { cls: 'dv-chart-box' }, [el, legend, foot, table, ents]);
      body.appendChild(box);
      let gone = false;
      const words = (w) => { el.removeAttribute('data-r-chart'); el.className = 'dv-chart-off'; el.textContent = w; };
      if (kind === 'map' && !ctx.can('geo')) { words(say(ctx.messages, 'noMaps')); } else {
        ctx.charts().then((pc) => { if (!gone) { return pc.draw(box); } return null; }).then(() => { if (!gone) { wire(); } })
          .catch(() => { if (!gone) { words(say(ctx.messages, 'noCharts')); } });
      }
      /* a click on a point, a step, a candle or a line's x position fires point-click on that mark (contract 1.2); the engine's click
         names the datum, whose own object (or its index) is the mark's place */
      let cur = panel;
      const wire = () => {
        const win = doc.defaultView, E = win && win.echarts, chart = E && E.getInstanceByDom && E.getInstanceByDom(el);
        if (!chart || el.__dvMarks || !(POINT_CHARTS[kind] || kind === 'hbar')) { return; }
        el.__dvMarks = true;
        chart.on('click', (e) => {
          const marks = marksOf(cur);
          if (!marks.some(hasEffects)) { return; }
          const d = e && e.data ? e.data : null;
          const find = (m) => { let i = marks.indexOf(m); if (i < 0 && m) { const t = JSON.stringify(m); i = marks.findIndex((x) => JSON.stringify(x) === t); } return i; };   // the engine may hold a copy
          const trig = kind === 'hbar' ? 'bar-click' : 'point-click';                // the donut's slices are the bars (contract 1.2)
          let ix = kind === 'hbar' ? find(d && d.bar) : kind === 'scatter' ? find(d && d.point) : kind === 'waterfall' ? find(d && d.step) : kind === 'treemap' ? find(d && d.cell) : kind === 'surface' ? surfaceIndex(d, cur.data) : e.dataIndex;
          if (kind === 'candlestick' && e.seriesIndex > 0) { ix = -1; }
          if (Number.isInteger(ix) && ix >= 0) { ctx.fire(String(cur.id), trig, ix); }
        });
        if (marksOf(cur).some(hasEffects)) { el.classList.add('dv-pick'); }
      };
      return {
        update(p) {
          cur = p;
          el.__drishti = { kind: k, data: p.data };
          const fresh = dataTable(ctx, kind, p.data);
          fresh.open = table.open;
          table.replaceWith(fresh);
          table = fresh;
          el.setAttribute('aria-label', labelOf(ctx, kind, p));
          const swap = (old, now) => { if (old && now) { old.replaceWith(now); } else if (old) { old.remove(); } else if (now) { box.insertBefore(now, table); } return now; };
          legend = swap(legend, legendOf(ctx, kind, p.data));
          foot = swap(foot, footOf(ctx, kind, p.data));
          if (kind === 'graph') { const e2 = entitiesOf(ctx, p.data); if (ents && e2) { e2.open = ents.open; ents.replaceWith(e2); } else if (ents) { ents.remove(); } else if (e2) { box.appendChild(e2); } ents = e2; }
          if (el.hasAttribute('data-r-chart')) { ctx.charts().then((pc) => (gone ? null : pc.update(el))).catch(() => undefined); }
        },
        dispose() {
          gone = true;
          const win = doc.defaultView, E = win && win.echarts, c = E && E.getInstanceByDom && E.getInstanceByDom(el);
          if (c) { c.dispose(); }
          if (el.__drishtiGraph && el.__drishtiGraph.destroy) { el.__drishtiGraph.destroy(); }
          box.remove();
        }
      };
    }
  };
}

/* ---- hbar: bars scaled to the largest, as elements; the donut shape by the engine ---- */
const bars = {
  paint(body, panel, ctx) {
    if (panel.data.shape === 'donut') { return engineKind('hbar').paint(body, panel, ctx); }
    const doc = ctx.doc, d = panel.data, items = list(d.bars);
    const max = Math.max.apply(null, items.map((b) => Math.abs(Number(b && b.value) || 0)).concat([0]));
    const ul = h(doc, 'ul', { cls: 'dv-bars' }), marks = marksOf(panel);
    items.forEach((b) => {
      b = b || {};
      const share = max > 0 ? Math.abs(Number(b.value) || 0) / max : 0;
      const bar = h(doc, 'span', { cls: ['dv-bar', toneClass(b.tone) || 'dv-t-accent'].join(' '), style: { '--dv-share': String(Math.round(share * 1000) / 1000) } });
      const li = h(doc, 'li', {}, [h(doc, 'span', { cls: 'dv-bar-label', text: str(b.label) }), h(doc, 'span', { cls: 'dv-bar-track' }, [bar]),
        h(doc, 'span', { cls: 'dv-bar-text', text: str(b.text || b.value) })]);
      clickable(ctx, li, panel, 'bar-click', marks.indexOf(b), b);               // a bar that carries effects (contract 1.2)
      if (ctx.selecting && ctx.selecting(panel.id) && str(b.label)) {            // a bar in a panel the ViewModel's selects name sets that control to its label
        const label = str(b.label), go = () => ctx.emit('pick', { panel: panel.id, pick: label, ev: null });
        li.classList.add('dv-pick'); li.setAttribute('data-pick', label);
        if (!li.hasAttribute('tabindex')) { li.setAttribute('tabindex', '0'); }
        li.addEventListener('click', go);
        li.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
      }
      ul.appendChild(li);
    });
    body.appendChild(ul);
    if (typeof d.total === 'string' && d.total) { body.appendChild(h(doc, 'p', { cls: 'dv-more', text: d.total })); }
    return { dispose() { while (body.firstChild) { body.removeChild(body.firstChild); } } };
  }
};

/* ---- gauge: a level out of a maximum ---- */
const gauge = {
  paint(body, panel, ctx) {
    const doc = ctx.doc, d = panel.data, v = Number(d.value), max = Number(d.max) || 0;
    const share = max > 0 && isFinite(v) ? Math.max(0, Math.min(1, v / max)) : 0;
    const text = typeof d.text === 'string' && d.text ? d.text : str(d.value);
    const meter = h(doc, 'div', { cls: 'dv-gauge', attrs: { role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': str(max), 'aria-valuenow': isFinite(v) ? str(v) : null,
      'aria-valuetext': text, 'aria-label': typeof d.label === 'string' && d.label ? d.label : (panel.title || panel.id) } },
    [h(doc, 'span', { cls: 'dv-gauge-fill' + (share >= 1 ? ' dv-t-bad' : share >= 0.8 ? ' dv-t-warn' : ' dv-t-accent'), style: { '--dv-share': String(Math.round(share * 1000) / 1000) } })]);
    const box = h(doc, 'div', { cls: 'dv-gauge-box' }, [h(doc, 'div', { cls: 'dv-gauge-text', text: text }), meter,
      typeof d.label === 'string' && d.label ? h(doc, 'div', { cls: 'dv-metric-caption', text: d.label }) : null]);
    body.appendChild(box);
    clickable(ctx, box, panel, 'point-click', 0, marksOf(panel)[0]);            // the gauge is one mark (contract 1.2)
    return { dispose() { box.remove(); } };
  }
};

/* ---- bullet (contract 1.2): one figure on a band with its bounds and warning zones, as elements ---- */
const bullet = {
  paint(body, panel, ctx) {
    const doc = ctx.doc, d = panel.data, min = Number(d.min) || 0, max = Number(d.max), span = max > min ? max - min : 1;
    const at = (v) => String(Math.round(Math.max(0, Math.min(1, (Number(v) - min) / span)) * 1000) / 1000);
    const track = h(doc, 'div', { cls: 'dv-bullet', attrs: { role: 'meter', 'aria-valuemin': str(min), 'aria-valuemax': str(max),
      'aria-valuenow': d.value === null || d.value === undefined ? null : str(d.value), 'aria-valuetext': str(d.text), 'aria-label': str(d.label || panel.title || panel.id) } },
    list(d.bands).map((b) => h(doc, 'span', { cls: 'dv-bullet-band ' + (toneClass(b && b.tone) || ''), style: { '--dv-from': at(Math.min(b.from, b.to)), '--dv-to': at(Math.max(b.from, b.to)) } }))
      .concat([d.lower, d.upper].filter((v) => v !== null && v !== undefined).map((v) => h(doc, 'span', { cls: 'dv-bullet-bound', style: { '--dv-at': at(v) } })))
      .concat(d.value === null || d.value === undefined ? [] : [h(doc, 'span', { cls: 'dv-bullet-mark ' + (toneClass(d.tone) || 'dv-t-accent'), style: { '--dv-at': at(d.value) } })]));
    const scale = h(doc, 'div', { cls: 'dv-bullet-scale' }, [h(doc, 'span', { text: str(d.lowerText) }), h(doc, 'span', { text: str(d.upperText) })]);
    const box = h(doc, 'div', { cls: 'dv-gauge-box dv-bullet-box' }, [h(doc, 'div', { cls: 'dv-gauge-text ' + (toneClass(d.tone) || ''), text: str(d.text) }), track, scale,
      d.label || d.caption ? h(doc, 'div', { cls: 'dv-metric-caption', text: str(d.caption || d.label) }) : null]);
    body.appendChild(box);
    return { dispose() { box.remove(); } };
  }
};

CHART_KINDS.forEach((k) => defineKind(k, engineKind(k)));
defineKind('bullet', bullet);
defineKind('hbar', bars);
defineKind('gauge', gauge);
