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
/* A panel's download (handle.export), made in the browser from what the view holds: CSV (the rows a table matches, what a grid holds,
   a chart's data table, a dataset's rows, a list of fields), JSON (the panel's data, or a dataset's rows) and a picture of what is drawn
   (PNG of a chart or a canvas, SVG of a chart drawn as SVG). A restricted value is written as its words ("Restricted"). */
import { asList as list } from '../../drishti-kernel/src/drishti_index.js';
import { toCsv, isMasked, maskText } from '../../drishti-values/src/drishti_index.js';
import { CHART_KINDS, chartTable, cellText } from '../../drishti-views-kinds/src/drishti_index.js';

const TYPES = { csv: 'text/csv;charset=utf-8', json: 'application/json', png: 'image/png', svg: 'image/svg+xml' };

/* a cell of a view: its text, or the words of a restricted value */
const words = (c) => (c && isMasked(c.masked) ? maskText(c.masked) : cellText(c));

const csvOf = (columns, rows) => toCsv({ columns: columns.map((c) => ({ header: c, type: 'text' })), rows: rows });

/* a table's rows as drawn (its order, its filter, the columns it hides), children after their parent */
function tableCsv(d, view) {
  const columns = list(d.columns).map(String), keep = columns.map((c, i) => i).filter((i) => !(view && view.hide && view.hide.has(i)));
  const rows = [];
  const walk = (some) => {
    const own = list(some).filter((r) => r && typeof r === 'object');
    (view && view.ordered ? view.ordered(own) : own).filter((r) => !view || !view.matches || view.matches(r)).forEach((r) => {
      rows.push(keep.map((i) => words(list(r.cells)[i])));
      walk(r.children);
    });
  };
  walk(d.rows);
  return csvOf(keep.map((i) => columns[i]), rows);
}

/* a dataset's rows, restricted values as their words */
function datasetRows(ds) {
  return Promise.resolve(ds.held || ds.rows()).then((rows) => list(rows).map((r) => {
    const o = {};
    Object.keys(r).forEach((k) => { o[k] = isMasked(r[k]) ? maskText(r[k]) : r[k]; });
    return o;
  }));
}

function text(ctx, frame, format) {
  const panel = frame.panel, d = panel.data || {}, json = (v) => JSON.stringify(v);
  const ds = d.dataset ? ctx.dataset(d.dataset) : null;
  if (format === 'csv') {
    const made = frame.instance && typeof frame.instance.component === 'function' ? frame.instance.component() : null;
    if (made && made.model && typeof made.model.exportCsv === 'function') { return made.model.exportCsv(); }
  }
  if (ds) {
    return datasetRows(ds).then((rows) => {
      if (format === 'json') { return json(rows); }
      const names = ds.fields.map((f) => f.name);
      return csvOf(ds.fields.map((f) => f.label || f.name), rows.map((r) => names.map((n) => r[n])));
    });
  }
  if (format === 'json') { return json(d); }
  if (Array.isArray(d.columns) && Array.isArray(d.rows)) { return tableCsv(d, frame.instance); }
  if (CHART_KINDS.indexOf(panel.kind) >= 0 || panel.kind === 'hbar') { const t = chartTable(panel.kind, d, ctx.messages); return csvOf(t.columns, t.rows); }
  if (Array.isArray(d.fields)) { return csvOf(['', ''], d.fields.map((f) => [String((f && f.label) || ''), words(f)])); }
  throw new Error('the panel "' + panel.id + '" has nothing to write as csv');
}

/* the SVG drawn as a PNG, through an image of it (a data: address, which the strict CSP allows) */
function rasterize(win, doc, svg, text) {
  const box = svg.getBoundingClientRect(), scale = win.devicePixelRatio || 1, img = new win.Image();
  return new Promise((resolve, reject) => {
    img.onload = () => {
      const canvas = doc.createElement('canvas');
      canvas.width = Math.max(1, Math.round(box.width * scale));
      canvas.height = Math.max(1, Math.round(box.height * scale));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('the picture could not be made'))), TYPES.png);
    };
    img.onerror = () => reject(new Error('the picture could not be made'));
    img.src = 'data:' + TYPES.svg + ';charset=utf-8,' + win.encodeURIComponent(text);
  });
}

/* what the panel's plot draws: its SVG, else (for a PNG) its canvas */
function picture(ctx, frame, format) {
  const doc = ctx.doc, win = doc.defaultView, plot = frame.body.querySelector('[data-dv-plot]') || frame.body;
  const svg = plot.querySelector('svg[xmlns], [data-dv-plot] svg, svg[width]');
  if (svg) {
    const text = new win.XMLSerializer().serializeToString(svg);
    return format === 'svg' ? new win.Blob([text], { type: TYPES.svg }) : rasterize(win, doc, svg, text);
  }
  const canvas = format === 'png' ? plot.querySelector('canvas') : null;
  if (!canvas) { throw new Error('the panel "' + frame.panel.id + '" draws no picture as ' + format); }
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('the picture could not be made'))), TYPES.png));
}

/**
 * One panel's download.
 * @param {Object} ctx the painter's context (doc, dataset, messages)
 * @param {Object} frame the panel's frame (panel, element, body, instance)
 * @param {('csv'|'json'|'png'|'svg')} format
 * @returns {Promise<Blob>}
 * @deprecated internal; will be removed at the next major
 */
export function exportPanel(ctx, frame, format) {
  return Promise.resolve().then(() => {
    if (!TYPES[format]) { throw new Error('export: the formats are ' + Object.keys(TYPES).join(', ')); }
    const state = frame.element.getAttribute('data-state');
    if (state && state !== 'ready' && state !== 'stale' && state !== 'empty') { throw new Error('the panel "' + frame.panel.id + '" is ' + state + ': there is nothing to export'); }
    if (format === 'png' || format === 'svg') { return picture(ctx, frame, format); }
    const win = ctx.doc.defaultView;
    return Promise.resolve(text(ctx, frame, format)).then((s) => new win.Blob([s], { type: TYPES[format] }));
  });
}
