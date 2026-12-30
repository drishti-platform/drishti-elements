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
/* A grid and a chart over a table in the analytics worker (AN-E, FD-2b section 7). Code the host writes: no option is added to the grid's or the
   chart's schema, so a Sutra cannot name either.

   analyticsSource(an, table, o): a DataSource of drishti-data-core, so the grid uses its existing server-side row model with the worker as the server.
   sortModel -> sort; filterModel -> filter (a filter kind with no plan form is refused, AN-422, and the grid shows its error state); quickFilter ->
   `contains` over the text columns (numbers are not searched); a group level -> a filter on the groupKeys, groupBy the next column, the valueCols as
   aggregates and childCount. Rows are the answered window's row views. It never calls the grid's own JavaScript queries (runQuery) and never starts the
   pivot worker. A granted table is refused (it gives no rows).

   chartFeed(an, table, plan, chart): runs a plan and gives the chart its existing data form ({columns, values}); again when the plan or the table
   changes; stops when stop() is called or the chart's element has left the page. */
import { rowRequest } from '../../drishti-data-core/src/drishti_index.js';
import { searchWords } from '../../drishti-values/src/drishti_index.js';
import { AnalyticsError } from './drishti_analytics-plan.js';

const NUMBER = { equals: 'eq', notEquals: 'ne', lt: 'lt', lte: 'le', gt: 'gt', gte: 'ge' };
const TEXT = { equals: 'eq', notEquals: 'ne', contains: 'contains', startsWith: 'startsWith' };
const AGG = { sum: 'sum', avg: 'mean', mean: 'mean', min: 'min', max: 'max', count: 'count' };

/**
 * One column's grid filter as a plan filter (AN-422 for a kind with no plan form).
 * @param {string} col
 * @param {Object} f the grid's filter of the column (drishti-values ColumnFilter)
 * @returns {Object}
 */
export function planFilter(col, f) {
  const no = () => { throw new AnalyticsError('AN-422', 'the filter "' + (f.op || f.type) + '" on ' + col + ' has no form in an analytics plan'); };
  if (f.type === 'compound') {
    const parts = (f.conditions || []).filter(Boolean).map((x) => planFilter(col, x));       /* plan */
    return parts.length === 1 ? parts[0] : { [f.join === 'or' ? 'or' : 'and']: parts };
  }
  if (f.op === 'blank' || f.op === 'notBlank' || f.type === 'blank') { return { col: col, present: f.op === 'notBlank' }; }
  if (f.type === 'set') {
    if (f.values) { return { col: col, in: f.values.slice() }; }
    if (f.excluded) { return { not: { col: col, in: f.excluded.slice() } }; }
    return no();
  }
  if (f.type === 'number') {
    if (f.op === 'between') { return { col: col, between: [Number(f.value), Number(f.valueTo)] }; }
    const op = NUMBER[f.op || 'equals'];
    return op ? { col: col, [op]: Number(f.value) } : no();
  }
  if (f.type === undefined || f.type === 'text') {
    const op = TEXT[f.op || 'contains'];
    return op ? { col: col, [op]: String(f.value === undefined || f.value === null ? '' : f.value) } : no();
  }
  return no();
}

/**
 * A grid's request as a plan over a table (exported for the tests and for a host that shows the plan).
 * @param {Object} req a RowRequest
 * @param {{columns: Array<{name: string, kind: string}>}} t the table (what AnalyticsRunner.table gave)
 * @returns {{plan: Object, grouped: ?string}} grouped: the column of the group level asked, or null for leaf rows
 */
export function planOf(req, t) {
  req = rowRequest(req);
  const and = [];
  Object.keys(req.filterModel).forEach((k) => { if (req.filterModel[k]) { and.push(planFilter(k, req.filterModel[k])); } });      /* plan */
  req.groupKeys.forEach((key, i) => { and.push(key === null || key === '' ? { col: req.rowGroupCols[i], present: false } : { col: req.rowGroupCols[i], eq: key }); });   /* plan */
  const texts = t.columns.filter((c) => c.kind === 'text').map((c) => c.name);        /* plan */
  searchWords(req.quickFilter).forEach((w) => {                                        /* plan */
    if (!texts.length) { throw new AnalyticsError('AN-422', 'the quick filter searches text columns, and this table has none'); }
    and.push(texts.length === 1 ? { col: texts[0], contains: w } : { or: texts.map((c) => ({ col: c, contains: w })) });    /* plan */
  });
  const plan = { v: 1 };
  if (and.length) { plan.filter = and.length === 1 ? and[0] : { and: and }; }
  const rows = Math.max(0, req.endRow - req.startRow);
  if (req.groupKeys.length < req.rowGroupCols.length) {
    const g = req.rowGroupCols[req.groupKeys.length];
    plan.groupBy = [g];
    plan.aggregates = [{ as: 'childCount', op: 'count' }].concat(req.valueCols.map((v) => {     /* plan */
      const a = AGG[v.agg || 'sum'];
      if (!a) { throw new AnalyticsError('AN-422', 'the figure "' + v.agg + '" of ' + v.colId + ' has no form in an analytics plan'); }
      return a === 'count' ? { as: v.colId, op: 'count', col: v.colId } : { as: v.colId, op: a, col: v.colId };
    }));
    const keys = req.sortModel.filter((s) => s.colId === g || req.valueCols.some((v) => v.colId === s.colId));        /* plan */
    plan.sort = (keys.length ? keys : [{ colId: g, sort: 'asc' }]).map((s) => ({ col: s.colId, dir: s.sort === 'desc' ? 'desc' : 'asc' }));    /* plan */
    plan.limit = { offset: req.startRow, rows: rows };
    return { plan: plan, grouped: g };
  }
  if (req.sortModel.length) { plan.sort = req.sortModel.map((s) => ({ col: s.colId, dir: s.sort === 'desc' ? 'desc' : 'asc' })); }    /* plan */
  plan.limit = { offset: req.startRow, rows: rows };
  return { plan: plan, grouped: null };
}

/** @private the rows of an answer: the answered window's row views (no copy) */
function rowsOf(table) {
  const out = new Array(table.length);
  for (let i = 0; i < table.length; i++) { out[i] = table.rowView(i); }                   /* shape: the answered window */
  return out;
}

/**
 * A grid's data source over a page-held table in the analytics worker.
 * @param {import('./drishti_analytics-runner.js').AnalyticsRunner} an
 * @param {{id: string, origin: string, columns: Array<{name: string, kind: string}>}} table what an.table gave
 * @param {{plans: function(Object, Object): void}} [o] plans: called with each plan and its answer's metadata (a host's log)
 * @returns {{getRows: function(Object): Promise<{rows: Object[], rowCount: number}>, capabilities: Object}} a DataSource of drishti-data-core
 */
export function analyticsSource(an, table, o) {
  o = o || {};
  if (table.origin === 'granted') { throw new AnalyticsError('AN-409', 'a granted table gives groups, a pivot or figures, never rows: it cannot feed a grid'); }
  return {
    capabilities: { sort: true, filter: true, group: true, pivot: false, live: false },
    getRows(req) {
      let q;
      try { q = planOf(req, table); } catch (e) { return Promise.reject(e); }               // a refusal is the request's failure: the grid shows its error state
      return an.query(table, q.plan, { signal: req && req.signal }).then((r) => {
        if (r.meta.cancelled) { const e = new Error('aborted'); e.name = 'AbortError'; e.aborted = true; throw e; }
        if (o.plans) { o.plans(q.plan, r.meta); }
        return { rows: rowsOf(r.table), rowCount: r.meta.total };
      });
    }
  };
}

/** @private the feeds made: each one's consumer name (its newer plan cancels its older one, never another component's) */
let feeds = 0;

/**
 * Feeds a chart from a plan: its answer as the chart's {columns, values} data. Runs now, again on update(), and stops on stop() or when the
 * chart's element has left the page.
 * @param {import('./drishti_analytics-runner.js').AnalyticsRunner} an
 * @param {{id: string}} table
 * @param {Object} plan
 * @param {{spec: Object, setSpec: function(Object): void, el: Element}} chart a drishti-chart (or anything with spec and setSpec)
 * @param {{onError: function(Error): void}} [o]
 * @returns {{update: function(Object=, Object=): Promise<void>, stop: function(): void, ready: Promise<void>}}
 */
export function chartFeed(an, table, plan, chart, o) {
  o = o || {};
  let stopped = false, current = { table: table, plan: plan }, seq = 0;
  const consumer = 'chart:' + (++feeds);
  const gone = () => stopped || (chart.el && chart.el.isConnected === false);
  const run = () => {
    const mine = ++seq;
    return an.query(current.table, current.plan, { consumer: consumer }).then((r) => {
      if (gone() || mine !== seq || r.meta.cancelled) { return; }
      const t = r.table, values = new Array(t.length);
      for (let i = 0; i < t.length; i++) { values[i] = t.names.map((n) => t.value(n, i)); }       /* shape: the answer's rows */
      chart.setSpec(Object.assign({}, chart.spec, { data: { columns: t.names.slice(), values: values } }));
    }, (e) => { if (!gone() && o.onError) { o.onError(e); } });
  };
  const ready = run();
  return {
    ready: ready,
    update(nextPlan, nextTable) { if (gone()) { return Promise.resolve(); } current = { table: nextTable || current.table, plan: nextPlan || current.plan }; return run(); },
    stop() { stopped = true; }
  };
}
