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
/* TEST REFERENCE of Rūpaka's bridge kind `rupaka.report` (the painter the report page registers over drishti-chart's public report part; it is NOT a published Elements kind and
   retires with the old painter, when DataChart draws these types, contract 1.7). Kept here so the per-kind node tests hold until they become DataChart parity tests.
   Was: the host kind `report` (contract 1.5, HostPanel.kind): a report visual drawn from the server's own answer. The ViewModel has no panel kind for a combo, a funnel, a box plot or a calendar, and
   no place for the format-rich charts of a report (small multiples, a colour per point, the highlighted part over the faded whole, the second axis, a map that
   opens its regions). A host panel `{ kind: 'report', options: { visual, answer, marks, selected, formats }, alt }` is drawn by drishti-chart's report part from
   `answer` ({columns, rows, meta, highlight}); every figure, bin, box value and colour is the server's: the browser formats and draws, it never adds. A click on
   a mark (or the keyboard's Enter) fires `point-click` on the mark of `options.marks` with that value, whose `set` and `on` the server evaluated (contract 1.2);
   a brush emits `select` with the range. Without the chart library or the engine the panel says so in words. */
import { h, asList as list } from '../../elements/drishti-kernel/src/drishti_index.js';
import { say } from '../../elements/drishti-views-core/src/drishti_index.js';

const CLASSES = { chart: 'dv-report-chart', empty: 'dv-vis-empty', live: 'dv-visually-hidden', crumb: 'dv-report-crumb', up: 'dv-report-up', here: 'dv-report-here', note: 'dv-report-note', cut: 'dv-report-cut' };

/**
 * The report part's adapter over a view: the theme's tokens and palette, the formats by name, the options the server's marks and selection give.
 * @param {Object} C drishti-chart
 * @param {Object} ctx the painter's context
 * @param {Object} o the panel's options
 * @param {Object} on the callbacks {mark, brush, hover}
 * @returns {Object} the ReportEnv (drishti-chart's report part)
 */
export function reportEnv(C, ctx, o, on) {
  const th = C.chartTheme({ element: ctx.root, density: ctx.density || 'compact' });
  const t = Object.assign({ mono: 'monospace', 'surface-2': th.tokens.surface || '#fff', 'accent-soft': 'rgba(127,127,127,0.18)' }, th.tokens);
  const formats = o.formats && typeof o.formats === 'object' ? o.formats : {};
  const column = (n) => { const c = list(o.answer && o.answer.columns).find((x) => x && x.name === n); return (c && c.format) || null; };
  const fmt = (v, name, masked) => (v === null || v === undefined ? (masked ? '•••' : '–') : C.formatterFor(name || undefined)(v));
  const win = ctx.doc.defaultView;
  return { t, palette: th.palette, fmt, compact: (v) => C.formatterFor('compact')(v), numFmt: (m) => formats[m] || column(m), label: (f) => String(f), interactive: true,
    selected: o.selected && typeof o.selected === 'object' ? o.selected : null, rolling: {}, classes: CLASSES, echarts: win && win.echarts, update: !!on.update,
    onMark: on.mark, onBrush: on.brush, geo: o.visual && o.visual.type === 'map' && typeof on.geo === 'function' ? on.geo() : null };
}

/** The calendar heatmap is drishti-chart's own Chart (kind calendar) over the answer's rows, not a report-part kind; a click on a day is the mark's value. */
function calendar(C, host, spec, answer, env) {
  const names = answer.columns.map((c) => c.name), xf = list(spec.wells && spec.wells.axis)[0], vf = list(spec.wells && spec.wells.values)[0];
  const xi = names.indexOf(xf), vi = names.indexOf(vf), doc = host.ownerDocument;
  const box = h(doc, 'div', { cls: CLASSES.chart });
  host.appendChild(box);
  const rows = answer.rows.map((r) => ({ [xf]: r[xi], [vf]: r[vi] }));
  const c = new C.Chart(box, { kind: 'calendar', x: { field: xf }, value: { field: vf, format: env.numFmt(vf) || undefined }, title: spec.title || '', onClick: 'none' }, { rows, height: host.clientHeight || 240 });
  if (env.onMark) { c.on('markClicked', (m) => env.onMark({ visual: spec.id, field: xf, value: m.category, label: m.category }, { el: box })); }
  return { dispose() { if (c.destroy) { c.destroy(); } else { c.dispose(); } }, resize() { if (c.resize) { c.resize(); } } };
}

/**
 * Draws a report visual from a host panel's options.
 * @param {HTMLElement} body
 * @param {Object} panel
 * @param {Object} ctx the painter's context
 * @returns {{update: function(Object): Promise, dispose: function(): void}}
 */
export function paintReport(body, panel, ctx) {
  const doc = ctx.doc, id = String(panel.id);
  let cur = panel, gone = false, handle = null, updating = false;
  const host = h(doc, 'div', { cls: 'dv-report', attrs: { 'data-r-report': '', 'aria-label': panel.title || id } });
  body.appendChild(host);
  const words = (key, vars) => { host.textContent = ''; host.appendChild(h(doc, 'p', { cls: 'dv-muted', attrs: { role: 'status' }, text: say(ctx.messages, key, vars) })); };
  const opts = (p) => { const d = p.data || p; return d.options && typeof d.options === 'object' ? d.options : {}; };
  const markAt = (o, value) => list(o.marks).findIndex((m) => m && String(m.value) === String(value));
  const draw = () => {
    const o = opts(cur), spec = o.visual;
    if (!spec || !o.answer || !Array.isArray(o.answer.columns) || !Array.isArray(o.answer.rows)) { words('noDataset', { name: String(spec && spec.id || id) }); return Promise.resolve(); }
    return Promise.all([ctx.library('drishti-chart-core'), ctx.library('drishti-chart-report'), ctx.charts()]).then(([C, R]) => {
      if (gone) { return; }
      const env = reportEnv(C, ctx, o, { update: updating,
        mark: (m) => {
          ctx.emit('point', { panel: id, field: m.field, value: m.value, label: m.label });
          const ix = markAt(o, m.value);
          if (ix >= 0) { ctx.fire(id, 'point-click', ix); }
        },
        brush: (sel) => ctx.emit('select', { panel: id, field: sel.field, values: sel.values, range: sel.range === true }),
        geo: () => { const E = doc.defaultView && doc.defaultView.Drishti && doc.defaultView.Drishti.elements, G = E && E.chart_geo; return G ? G.geoHelper({ base: o.mapsBase || E.kernel.staticUrl('vendor/echarts/maps/') }) : null; } });
      if (handle) { handle.dispose(); handle = null; }
      host.textContent = '';
      handle = spec.type === 'calendar' ? calendar(C, host, spec, o.answer, env) : R.drawReport(host, spec, o.answer, env) || null;
      host.setAttribute('data-type', String(spec.type));
      host.setAttribute('data-rows', String(o.answer.rows.length));
    }).catch((e) => { if (!gone) { words('partFailed', { reason: (e && e.message) || 'unknown' }); ctx.emit('error', { code: 'view.report', panel: id, error: e }); } });
  };
  draw();
  return {
    update(p) { cur = p; updating = true; return draw().then(() => { updating = false; }); },
    dispose() { gone = true; if (handle) { handle.dispose(); } host.remove(); }
  };
}
