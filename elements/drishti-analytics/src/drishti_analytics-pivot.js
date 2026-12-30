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
/* The pivot binding of AN-E (FD-2b section 7, the "second cut" variant): an adapter that answers the grid's pivot (its `serverPivot` option) from a
   page-held table in the analytics worker. It is a source adapter only: no pivot option, no change to the pivot worker or to runQuery. Each cell
   level (a prefix of the row dimensions by a prefix of the column dimensions) is one plan the kernel answers by groups; this file only lays the
   answers out in the pivot's own answer shape (row and column entries, grand, header, node and total kinds, the open state, one cell per pair),
   member text and member order as the pivot component's own engine gives them. What a preview pivot does not do is refused in words (AN-422):
   top N, value filters, a measure other than sum, count, avg, min and max of a column, and a measure the server must compute. */
import { AnalyticsError } from './drishti_index.js';

const SEP = '\u001f', BLANK = '(blank)';
const FUNCS = { sum: 'sum', count: 'count', avg: 'mean', mean: 'mean', min: 'min', max: 'max' };

/** @private a word as a member's text, as the pivot writes it ((blank) for a missing word) */
function member(w) { return w === null || w === undefined || w === '' ? BLANK : typeof w === 'boolean' ? (w ? 'true' : 'false') : String(w); }

/** @private a member's text back as a plan word (null for (blank)) */
function word(t) { return t === BLANK ? null : t; }

/** @private the view's measures: {label, op, col, func} (AN-422 for one the preview does not compute) */
function measuresOf(view) {
  return view.values.map((x, i) => { /* plan */
    const m = /^\s*([A-Za-z_]\w*)\s*\(\s*([A-Za-z_][\w.]*)?\s*\)\s*$/.exec(String(x.measure || ''));
    const op = m && FUNCS[m[1].toLowerCase()];
    if (!op || (op !== 'count' && !m[2])) { throw new AnalyticsError('AN-422', 'the measure ' + x.measure + ' is not in this preview pivot: sum, count, avg, min and max of a column are'); }
    if (x.showAs) { throw new AnalyticsError('AN-422', 'show as (' + x.showAs + ') is not in this preview pivot: its figures would be the plain ones'); }
    return { index: i, id: x.measure, label: x.as || x.measure, op: op, col: m[2] || null, func: m[1].toLowerCase() === 'mean' ? 'avg' : m[1].toLowerCase() };
  });
}

/** @private the member filters as one plan filter (in, and not in as the negation, which keeps a missing word); a true/false column's members as
    booleans */
function filterOf(filters, kinds) {
  const parts = [];
  Object.keys(filters || {}).forEach((d) => { /* plan */
    const f = filters[d], bool = kinds[d] === 'bool';
    const words = (list) => list.map((t) => (bool && (t === 'true' || t === 'false') ? t === 'true' : word(t))); /* plan */
    if (f.in && f.in.length) { parts.push({ col: d, in: words(f.in) }); }
    if (f.notIn && f.notIn.length) { parts.push({ not: { col: d, in: words(f.notIn) } }); }
  });
  return parts.length === 0 ? undefined : parts.length === 1 ? parts[0] : { and: parts };
}

/**
 * The grid's `serverPivot` over a page-held table in the analytics worker: `(request) => Promise<answer>`, the answer in the pivot's own shape
 * (computedBy 'browser', every figure a preview). A grid pivots its rows with it when its rows are server-side (rowModel 'server' over
 * analyticsSource) or its clientAggregation is off.
 * @param {{query: function(Object, Object): Promise<Object>}} an an AnalyticsRunner
 * @param {{id: string, origin: string}} table a page-held table
 * @returns {function({view: Object}, AbortSignal=): Promise<Object>} the signal ends the pivot between its plans (an AbortError)
 */
export function analyticsPivot(an, table) {
  if (table.origin === 'granted') { throw new AnalyticsError('AN-409', 'a granted table gives no rows to a page: its pivot is the server\'s'); }
  const kinds = {};
  (table.columns || []).forEach((c) => { kinds[c.name] = c.kind; }); /* plan */
  return (request, signal) => pivotOf(an, table, request && request.view ? request.view : request, kinds, signal);
}

/** @private one pivot: a plan per cell level, then the answer laid out */
async function pivotOf(an, table, view, kinds, signal) {
  const v = Object.assign({ rows: [], columns: [], values: [], filters: {}, expanded: [], expandTo: { rows: 1, columns: 1 }, sort: {}, top: {}, subtotals: 'below', valueFilters: [] }, view);
  if (Object.keys(v.top || {}).length) { throw new AnalyticsError('AN-422', 'top N is not in this preview pivot'); }
  if ((v.valueFilters || []).length) { throw new AnalyticsError('AN-422', 'value filters are not in this preview pivot'); }
  if (!v.values.length) { throw new AnalyticsError('AN-400', 'a pivot needs at least one value: {measure: "sum(NOTIONAL)"}'); }
  const ms = measuresOf(v), R = v.rows.length, C = v.columns.length, filter = filterOf(v.filters, kinds);
  // each measure as states that merge (a sum and its count, a minimum, a maximum): two groups with one member text (a missing word and an empty
  // one are both "(blank)") are one cell, as in the pivot's own engine
  const aggregates = [{ as: '_an_n', op: 'count' }];
  ms.forEach((m) => { /* plan */
    if (m.op === 'count') { aggregates.push({ as: '_an_c' + m.index, op: 'count', col: m.col || undefined }); return; }
    if (m.op === 'min' || m.op === 'max') { aggregates.push({ as: '_an_x' + m.index, op: m.op, col: m.col }); return; }
    aggregates.push({ as: '_an_s' + m.index, op: 'sum', col: m.col }, { as: '_an_c' + m.index, op: 'count', col: m.col });
  });
  const aborted = () => { if (signal && signal.aborted) { const e = new Error('aborted'); e.name = 'AbortError'; throw e; } };
  const cells = new Map(), rowsAxis = axis(), colsAxis = axis();
  for (let i = 0; i <= R; i++) { /* plan: one plan per cell level */
    for (let j = 0; j <= C; j++) { /* plan */
      const dims = v.rows.slice(0, i).concat(v.columns.slice(0, j));
      const plan = { v: 1, aggregates: aggregates };
      if (filter) { plan.filter = filter; }
      if (dims.length) { plan.groupBy = dims; }
      aborted();
      const t = (await an.query(table, plan, { signal: signal })).table;
      aborted();
      for (let g = 0; g < t.length; g++) { /* groups: the answer's groups */
        const rv = v.rows.slice(0, i).map((d) => member(t.value(d, g))), cv = v.columns.slice(0, j).map((d) => member(t.value(d, g))); /* plan */
        if (i === R && j === C) { touch(rowsAxis, rv); touch(colsAxis, cv); }
        const key = rv.join(SEP) + '|' + cv.join(SEP), was = cells.get(key);
        const st = ms.map((m) => { /* plan */
          const x = m.op === 'min' || m.op === 'max' ? t.value('_an_x' + m.index, g) : null;
          const c = m.op === 'min' || m.op === 'max' ? 0 : Number(t.value('_an_c' + m.index, g));
          return { s: c && (m.op === 'sum' || m.op === 'mean') ? t.value('_an_s' + m.index, g) : 0, c: c, x: typeof x === 'number' && isFinite(x) ? x : null };
        });
        const members = Number(t.value('_an_n', g));
        if (!was) { cells.set(key, { members: members, st: st }); continue; }
        was.members += members;
        ms.forEach((m, k) => { /* plan */
          const a = was.st[k], b = st[k];
          a.s += b.s; a.c += b.c;
          a.x = a.x === null ? b.x : b.x === null ? a.x : m.op === 'min' ? Math.min(a.x, b.x) : Math.max(a.x, b.x);
        });
      }
    }
  }
  cells.forEach((c) => { /* groups: the answer's cells */
    c.values = {};
    ms.forEach((m, k) => { /* plan */
      const a = c.st[k];
      c.values[m.label] = m.op === 'count' ? a.c : m.op === 'min' || m.op === 'max' ? a.x : !a.c ? null : m.op === 'mean' ? a.s / a.c : a.s;
    });
  });
  return layout(v, ms, cells, rowsAxis, colsAxis);
}

/** @private an axis's tree */
function axis() { const root = { key: '', path: [], depth: 0, children: [], childKeys: new Set() }; return { root: root, nodes: new Map([['', root]]) }; }

/** @private a member path into an axis's tree (first-seen order) */
function touch(ax, values) {
  let parent = ax.root, key = '';
  values.forEach((x, i) => { /* plan */
    key = i === 0 ? x : key + SEP + x;
    let n = ax.nodes.get(key);
    if (!n) { n = { key: key, path: values.slice(0, i + 1), depth: i + 1, children: [], childKeys: new Set() }; ax.nodes.set(key, n); }
    if (!parent.childKeys.has(key)) { parent.childKeys.add(key); parent.children.push(n); }
    parent = n;
  });
}

/** @private the answer in the pivot's shape (the same entries, kinds, labels, member order and open state as its own engine) */
function layout(v, ms, cells, rowsAxis, colsAxis) {
  const expandTo = { rows: Math.max(1, (v.expandTo && v.expandTo.rows) || 1), columns: Math.max(1, (v.expandTo && v.expandTo.columns) || 1) };
  const open = { rows: new Set(), columns: new Set() };
  (v.expanded || []).forEach((e) => open[e.axis === 'columns' ? 'columns' : 'rows'].add(e.path.map((p) => p[1]).join(SEP))); /* plan */
  const isOpen = (ax, path) => path.length < expandTo[ax] || open[ax].has(path.join(SEP));
  const figure = (rk, ck, label) => { const c = cells.get(rk + '|' + ck); return c ? c.values[label] : null; };
  const coll = typeof Intl !== 'undefined' ? new Intl.Collator(undefined, { numeric: true }) : null;
  const order = (ax, dims, name) => ax.nodes.forEach((n) => { /* groups */
    if (n.depth >= dims.length) { return; }
    const s = (v.sort || {})[dims[n.depth]], byLabel = !s || !s.by || s.by === 'label';
    n.children.sort((a, b) => { /* groups */
      let c;
      if (byLabel) {
        const x = a.path[a.path.length - 1], y = b.path[b.path.length - 1];
        c = x === BLANK ? (y === BLANK ? 0 : 1) : y === BLANK ? -1 : coll ? coll.compare(x, y) : x < y ? -1 : x > y ? 1 : 0;
      } else {
        const x = name === 'rows' ? figure(a.key, '', s.by) : figure('', a.key, s.by), y = name === 'rows' ? figure(b.key, '', s.by) : figure('', b.key, s.by);
        c = x === null ? (y === null ? 0 : 1) : y === null ? -1 : x - y;
      }
      return s && s.desc ? -c : c;
    });
  });
  order(rowsAxis, v.rows, 'rows');
  order(colsAxis, v.columns, 'columns');
  const pairs = (dims, path) => path.map((x, i) => [dims[i], x]); /* plan */
  const coords = (dims, path) => { const c = {}; path.forEach((x, i) => { c[dims[i]] = x; }); return c; }; /* plan */
  const entry = (dims, n, kind, name) => {
    const value = n.path.length ? n.path[n.path.length - 1] : null, deeper = n.path.length > 0 && n.depth < dims.length;
    return { key: n.key, kind: kind, depth: n.depth, label: !n.path.length ? 'Grand total' : kind === 'total' ? value + ' total' : value, dim: n.path.length ? dims[n.path.length - 1] : null,
      value: value, path: pairs(dims, n.path), coords: coords(dims, n.path), expandable: deeper, expanded: deeper && isOpen(name, n.path), others: undefined };
  };
  const rows = [], cols = [], above = v.subtotals === 'above';
  const emitRows = (n) => {
    if (!n.path.length) {
      if (above || !n.children.length) { rows.push(entry(v.rows, n, 'grand', 'rows')); }
      n.children.forEach(emitRows); /* groups */
      if (!above && n.children.length) { rows.push(entry(v.rows, n, 'grand', 'rows')); }
      return;
    }
    if (n.children.length && isOpen('rows', n.path)) {
      if (above) { rows.push(entry(v.rows, n, 'node', 'rows')); n.children.forEach(emitRows); } /* groups */
      else { rows.push(entry(v.rows, n, 'header', 'rows')); n.children.forEach(emitRows); rows.push(entry(v.rows, n, 'total', 'rows')); } /* groups */
    } else { rows.push(entry(v.rows, n, 'node', 'rows')); }
  };
  const emitCols = (n) => {
    if (!n.path.length) { n.children.forEach(emitCols); cols.push(entry(v.columns, n, 'grand', 'columns')); return; } /* groups */
    if (n.children.length && isOpen('columns', n.path)) { n.children.forEach(emitCols); cols.push(entry(v.columns, n, 'total', 'columns')); } /* groups */
    else { cols.push(entry(v.columns, n, 'node', 'columns')); }
  };
  emitRows(rowsAxis.root);
  emitCols(colsAxis.root);
  const out = {};
  rows.forEach((r) => { /* groups: the answer's entries */
    if (r.kind === 'header') { return; }
    cols.forEach((c) => { /* groups */
      const cell = cells.get(r.key + '|' + c.key);
      if (cell) { out[r.key + '|' + c.key] = { values: cell.values, members: cell.members, coords: Object.assign({}, r.coords, c.coords) }; }
    });
  });
  return { measures: ms.map((m) => ({ index: m.index, id: m.id, label: m.label, kind: 'mergeable', plainSum: m.func === 'sum', exact: true, server: false })), /* plan */
    rowDimensions: v.rows, columnDimensions: v.columns, rows: rows, columns: cols, cells: out, pending: [], computedBy: 'browser',
    notes: ['computed in the browser by the analytics preview: every figure is a preview'] };
}
