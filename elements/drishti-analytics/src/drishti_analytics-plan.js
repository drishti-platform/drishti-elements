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
/* The plan of drishti-analytics (FD-2b section 3): plain JSON, version 1, one table. This file is pure (no worker, no kernel): the page checks a plan
   before it is posted and the worker checks it again before it runs, with the same function. A plan with an unknown key or another `v` is refused whole
   (AN-400), never partly run. The order of the steps is fixed, not written: whatIf, filter, window, one output form, sort, limit.

   Output forms: rows (`select`, default every column), groups (`groupBy` + `aggregates`), scalars (`aggregates` alone), pivot. `window` is allowed with
   rows only. Columns are checked against the table by the executor (AN-404, AN-422); this file checks the plan's shape alone.

   Refusals lead with words; the code is for a log: AN-400 plan not understood (names the key), AN-404 no such table or column, AN-409 origin, AN-410
   table gone, AN-413 over a cap (names the cap and the figure), AN-422 not defined for the column's kind or not in this kernel file, AN-408 time
   limit, AN-500 the kernel answered a malformed block, AN-503 unavailable here (the preview off, no worker, WebAssembly refused or the kernel file
   not fetched): a component keeps its server source. */

/** A refusal of drishti-analytics: `code` (AN-4xx, AN-5xx) and words. */
export class AnalyticsError extends Error {
  /**
   * @param {string} code
   * @param {string} message words first; the code is for a log
   * @param {string} [detail] the kernel's own words, after ours
   */
  constructor(code, message, detail) { super(message + (detail ? ' (' + detail + ')' : '')); this.name = 'AnalyticsError'; this.code = code; this.detail = detail || ''; }
}

/**
 * Throws a refusal.
 * @param {string} code
 * @param {string} message
 * @param {string} [detail]
 * @returns {never}
 */
export function refuse(code, message, detail) { throw new AnalyticsError(code, message, detail); }

/** The plan version this library runs. */
export const PLAN_VERSION = 1;
/** The leaf comparisons of a filter. */
export const FILTER_OPS = Object.freeze(['eq', 'ne', 'lt', 'le', 'gt', 'ge', 'between', 'in', 'present', 'contains', 'startsWith']);
/** The aggregates. */
export const AGGREGATE_OPS = Object.freeze(['count', 'sum', 'mean', 'min', 'max', 'wsum', 'var', 'quantile', 'hist', 'vsum', 'tail', 'componentTail']);
/** The aggregates over a matrix column. */
export const MATRIX_OPS = Object.freeze(['vsum', 'tail', 'componentTail']);
/** The window operations. */
export const WINDOW_OPS = Object.freeze(['cumsum', 'cummin', 'cummax', 'rolling', 'diff', 'lag', 'rank']);
/** The nine quantile rules (Hyndman and Fan), as the server names them. */
export const QUANTILE_RULES = Object.freeze(['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9']);
/** The fixed caps of a plan. */
export const PLAN_CAPS = Object.freeze({ depth: 8, keys: 4, sortKeys: 4, inList: 1048576, bins: 4096, pivotRows: 2 });

const TOP = ['v', 'whatIf', 'filter', 'window', 'groupBy', 'aggregates', 'pivot', 'select', 'sort', 'limit'];
const AGG_KEYS = ['as', 'op', 'col', 'weight', 'p', 'rule', 'bins', 'lo', 'hi', 'matrix', 'level'];
const WINDOW_KEYS = ['as', 'op', 'col', 'fn', 'size', 'lag', 'ties', 'partitionBy', 'orderBy'];

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const isName = (x) => typeof x === 'string' && x.length > 0 && x.length <= 256;
const isNum = (x) => typeof x === 'number' && isFinite(x);                     // NaN and the infinities are no plan number (AN-400)
const isInt = (x) => Number.isInteger(x) && x >= 0;

/** @private refuses a key not in the list */
function only(o, keys, where) {
  if (!isObj(o)) { refuse('AN-400', 'the plan is not understood: ' + where + ' must be an object'); }
  Object.keys(o).forEach((k) => { /* plan */ if (keys.indexOf(k) < 0) { refuse('AN-400', 'the plan is not understood: ' + where + ' has no key "' + k + '"'); } });
}

/** @private one leaf of a filter: {col, <op>: value} with exactly one comparison */
function leaf(f, where) {
  only(f, ['col'].concat(FILTER_OPS), where);
  if (!isName(f.col)) { refuse('AN-400', 'the plan is not understood: ' + where + ' names no column (col)'); }
  const ops = Object.keys(f).filter((k) => k !== 'col');                         /* plan */
  if (ops.length !== 1) { refuse('AN-400', 'the plan is not understood: ' + where + ' must hold exactly one comparison, not ' + (ops.join(', ') || 'none')); }
  const op = ops[0], x = f[op];
  if (op === 'between') {
    if (!Array.isArray(x) || x.length !== 2 || !isNum(x[0]) || !isNum(x[1])) { refuse('AN-400', 'the plan is not understood: ' + where + '.between takes two numbers'); }
  } else if (op === 'in') {
    if (!Array.isArray(x)) { refuse('AN-400', 'the plan is not understood: ' + where + '.in takes a list'); }
    if (x.length > PLAN_CAPS.inList) { refuse('AN-413', 'an "in" list holds at most ' + PLAN_CAPS.inList + ' values, not ' + x.length); }
    x.forEach((v) => { /* plan */ if (v !== null && !isNum(v) && typeof v !== 'string' && typeof v !== 'boolean') { refuse('AN-400', 'the plan is not understood: ' + where + '.in holds a value that is not a word, a number or a boolean'); } });
  } else if (op === 'present') {
    if (typeof x !== 'boolean') { refuse('AN-400', 'the plan is not understood: ' + where + '.present takes true or false'); }
  } else if (op === 'contains' || op === 'startsWith') {
    if (typeof x !== 'string') { refuse('AN-400', 'the plan is not understood: ' + where + '.' + op + ' takes words'); }
  } else if (op === 'eq' || op === 'ne') {
    if (!isNum(x) && typeof x !== 'string' && typeof x !== 'boolean') { refuse('AN-400', 'the plan is not understood: ' + where + '.' + op + ' takes a number, words or a boolean'); }
  } else if (!isNum(x)) { refuse('AN-400', 'the plan is not understood: ' + where + '.' + op + ' takes a number'); }
}

/**
 * Checks a filter tree (and, or, not to depth 8; leaves as `leaf`).
 * @param {Object} f
 * @param {number} depth
 * @param {string} where
 * @returns {void}
 */
function filterTree(f, depth, where) {
  if (depth > PLAN_CAPS.depth) { refuse('AN-413', 'a filter nests at most ' + PLAN_CAPS.depth + ' deep'); }
  if (isObj(f) && ('and' in f || 'or' in f)) {
    const k = 'and' in f ? 'and' : 'or';
    only(f, [k], where);
    if (!Array.isArray(f[k]) || !f[k].length) { refuse('AN-400', 'the plan is not understood: ' + where + '.' + k + ' takes a list of conditions'); }
    f[k].forEach((x, i) => filterTree(x, depth + 1, where + '.' + k + '[' + i + ']'));                     /* plan */
    return;
  }
  if (isObj(f) && 'not' in f) { only(f, ['not'], where); filterTree(f.not, depth + 1, where + '.not'); return; }
  leaf(f, where);
}

/** @private an aggregate (also a pivot's value) */
function aggregate(a, where, pivot) {
  only(a, AGG_KEYS, where);
  if (AGGREGATE_OPS.indexOf(a.op) < 0) { refuse('AN-400', 'the plan is not understood: ' + where + ' has no operation "' + a.op + '"'); }
  if (pivot && ['quantile', 'hist', 'vsum', 'tail', 'componentTail'].indexOf(a.op) >= 0) { refuse('AN-400', 'the plan is not understood: a pivot value cannot be ' + a.op); }
  if (a.as !== undefined && !isName(a.as)) { refuse('AN-400', 'the plan is not understood: ' + where + '.as must be a name'); }
  const matrix = MATRIX_OPS.indexOf(a.op) >= 0;
  if (matrix) {
    if (!isName(a.matrix)) { refuse('AN-400', 'the plan is not understood: ' + where + ' (' + a.op + ') names no matrix column'); }
    if (a.op !== 'vsum' && !(isNum(a.level) && a.level > 0 && a.level < 1)) { refuse('AN-400', 'the plan is not understood: ' + where + '.level must be between 0 and 1'); }
  } else if (a.op !== 'count' && !isName(a.col)) { refuse('AN-400', 'the plan is not understood: ' + where + ' (' + a.op + ') names no column'); }
  if (a.op === 'count' && a.col !== undefined && !isName(a.col)) { refuse('AN-400', 'the plan is not understood: ' + where + '.col must be a name'); }
  if (a.op === 'wsum' && !isName(a.weight)) { refuse('AN-400', 'the plan is not understood: ' + where + ' (wsum) names no weight column'); }
  if (a.op === 'quantile') {
    if (!(isNum(a.p) && a.p >= 0 && a.p <= 1)) { refuse('AN-400', 'the plan is not understood: ' + where + '.p must be between 0 and 1'); }
    if (a.rule !== undefined && QUANTILE_RULES.indexOf(a.rule) < 0) { refuse('AN-400', 'the plan is not understood: ' + where + '.rule must be one of R1 to R9'); }
  }
  if (a.op === 'hist') {
    if (!(isInt(a.bins) && a.bins >= 1)) { refuse('AN-400', 'the plan is not understood: ' + where + '.bins must be a whole number of 1 or more'); }
    if (a.bins > PLAN_CAPS.bins) { refuse('AN-413', 'a histogram has at most ' + PLAN_CAPS.bins + ' bins, not ' + a.bins); }
    if ((a.lo !== undefined && !isNum(a.lo)) || (a.hi !== undefined && !isNum(a.hi))) { refuse('AN-400', 'the plan is not understood: ' + where + '.lo and .hi must be numbers'); }
  }
  return Object.assign({}, a, { as: a.as || (a.op + (a.col ? '_' + a.col : a.matrix ? '_' + a.matrix : '')) });
}

/** @private names, one to `max` of them */
function names(x, max, where, min) {
  if (!Array.isArray(x) || x.length < (min === undefined ? 1 : min) || x.length > max || !x.every(isName)) { refuse('AN-400', 'the plan is not understood: ' + where + ' takes ' + (min === 0 ? '' : '1 to ') + max + ' column names'); }    /* plan */
}

/** @private sort keys (also a window's orderBy) */
function sortKeys(x, where) {
  if (!Array.isArray(x) || !x.length) { refuse('AN-400', 'the plan is not understood: ' + where + ' takes a list of keys'); }
  if (x.length > PLAN_CAPS.sortKeys) { refuse('AN-413', where + ' takes at most ' + PLAN_CAPS.sortKeys + ' keys, not ' + x.length); }
  return x.map((s, i) => {                                                             /* plan */
    only(s, ['col', 'dir', 'nulls', 'collate'], where + '[' + i + ']');
    if (!isName(s.col)) { refuse('AN-400', 'the plan is not understood: ' + where + '[' + i + '] names no column'); }
    if (s.dir !== undefined && s.dir !== 'asc' && s.dir !== 'desc') { refuse('AN-400', 'the plan is not understood: ' + where + '[' + i + '].dir is asc or desc'); }
    if (s.nulls !== undefined && s.nulls !== 'first' && s.nulls !== 'last') { refuse('AN-400', 'the plan is not understood: ' + where + '[' + i + '].nulls is first or last'); }
    if (s.collate !== undefined && !isName(s.collate)) { refuse('AN-400', 'the plan is not understood: ' + where + '[' + i + '].collate is a locale'); }
    return { col: s.col, dir: s.dir || 'asc', nulls: s.nulls || 'last', collate: s.collate };
  });
}

/** @private one window column */
function windowOp(w, where) {
  only(w, WINDOW_KEYS, where);
  if (!isName(w.as)) { refuse('AN-400', 'the plan is not understood: ' + where + ' names no new column (as)'); }
  if (WINDOW_OPS.indexOf(w.op) < 0) { refuse('AN-400', 'the plan is not understood: ' + where + ' has no operation "' + w.op + '"'); }
  if (!isName(w.col)) { refuse('AN-400', 'the plan is not understood: ' + where + ' names no column'); }
  if (w.op === 'rolling') {
    if (['sum', 'mean', 'min', 'max'].indexOf(w.fn) < 0) { refuse('AN-400', 'the plan is not understood: ' + where + '.fn is sum, mean, min or max'); }
    if (!(isInt(w.size) && w.size >= 1)) { refuse('AN-400', 'the plan is not understood: ' + where + '.size must be a whole number of 1 or more'); }
  }
  if ((w.op === 'diff' || w.op === 'lag') && w.lag !== undefined && !(isInt(w.lag) && w.lag >= 1)) { refuse('AN-400', 'the plan is not understood: ' + where + '.lag must be a whole number of 1 or more'); }
  if (w.op === 'rank' && w.ties !== undefined && ['min', 'max', 'dense', 'ordinal', 'average'].indexOf(w.ties) < 0) { refuse('AN-400', 'the plan is not understood: ' + where + '.ties is min, max, dense, ordinal or average'); }
  if (w.partitionBy !== undefined) { names(w.partitionBy, PLAN_CAPS.keys, where + '.partitionBy'); }
  return Object.assign({}, w, { lag: w.lag || 1, ties: w.ties || 'min', partitionBy: w.partitionBy || [], orderBy: w.orderBy ? sortKeys(w.orderBy, where + '.orderBy') : [] });
}

/**
 * Checks a plan's shape and gives it back with its defaults filled in and its output form named (`form`: rows, groups, scalars or pivot). Pure: the
 * page and the worker run it alike. Refuses the whole plan (AnalyticsError) at the first fault.
 * @param {Object} plan
 * @returns {Object} the checked plan (a new object; the one given is not changed)
 */
export function checkPlan(plan) {
  only(plan, TOP, 'the plan');
  if (plan.v !== PLAN_VERSION) { refuse('AN-400', 'the plan is not understood: "v" must be ' + PLAN_VERSION); }
  const out = { v: 1 };
  if (plan.whatIf !== undefined) {
    only(plan.whatIf, ['matrix', 'scale', 'drop', 'add'], 'whatIf');
    if (!isName(plan.whatIf.matrix)) { refuse('AN-400', 'the plan is not understood: whatIf names no matrix column'); }
    if (plan.whatIf.add !== undefined) { refuse('AN-422', 'whatIf.add (extra rows) is not in this preview'); }
    const w = { matrix: plan.whatIf.matrix, scale: [], drop: null };
    if (plan.whatIf.scale !== undefined) {
      if (!Array.isArray(plan.whatIf.scale) || !plan.whatIf.scale.length) { refuse('AN-400', 'the plan is not understood: whatIf.scale takes a list'); }
      w.scale = plan.whatIf.scale.map((s, i) => {                                       /* plan */
        only(s, ['where', 'by'], 'whatIf.scale[' + i + ']');
        if (!isNum(s.by)) { refuse('AN-400', 'the plan is not understood: whatIf.scale[' + i + '].by must be a number'); }
        leaf(s.where, 'whatIf.scale[' + i + '].where');
        return { where: s.where, by: s.by };
      });
    }
    if (plan.whatIf.drop !== undefined) { leaf(plan.whatIf.drop, 'whatIf.drop'); w.drop = plan.whatIf.drop; }
    out.whatIf = w;
  }
  if (plan.filter !== undefined) { filterTree(plan.filter, 1, 'filter'); out.filter = plan.filter; }
  const grouped = plan.groupBy !== undefined, pivot = plan.pivot !== undefined, aggs = plan.aggregates !== undefined;
  if (pivot && (grouped || aggs || plan.select !== undefined)) { refuse('AN-400', 'the plan is not understood: a pivot is its own output form (no groupBy, aggregates or select beside it)'); }
  if (grouped && !aggs) { refuse('AN-400', 'the plan is not understood: groupBy needs aggregates'); }
  if ((grouped || aggs) && plan.select !== undefined) { refuse('AN-400', 'the plan is not understood: select is for rows; groups and figures name their aggregates'); }
  out.form = pivot ? 'pivot' : grouped ? 'groups' : aggs ? 'scalars' : 'rows';
  if (plan.window !== undefined) {
    if (out.form !== 'rows') { refuse('AN-400', 'the plan is not understood: window is allowed with rows only'); }
    if (!Array.isArray(plan.window) || !plan.window.length) { refuse('AN-400', 'the plan is not understood: window takes a list'); }
    out.window = plan.window.map((w, i) => windowOp(w, 'window[' + i + ']'));            /* plan */
  }
  if (grouped) { names(plan.groupBy, PLAN_CAPS.keys, 'groupBy'); out.groupBy = plan.groupBy.slice(); }
  if (aggs) {
    if (!Array.isArray(plan.aggregates) || !plan.aggregates.length) { refuse('AN-400', 'the plan is not understood: aggregates takes a list'); }
    out.aggregates = plan.aggregates.map((a, i) => aggregate(a, 'aggregates[' + i + ']', false));          /* plan */
  }
  if (pivot) {
    only(plan.pivot, ['rows', 'columns', 'values'], 'pivot');
    names(plan.pivot.rows, PLAN_CAPS.pivotRows, 'pivot.rows');
    names(plan.pivot.columns, 1, 'pivot.columns');
    if (!Array.isArray(plan.pivot.values) || !plan.pivot.values.length) { refuse('AN-400', 'the plan is not understood: pivot.values takes a list'); }
    out.pivot = { rows: plan.pivot.rows.slice(), columns: plan.pivot.columns.slice(), values: plan.pivot.values.map((a, i) => aggregate(a, 'pivot.values[' + i + ']', true)) };   /* plan */
  }
  const asNames = (out.aggregates || (out.pivot ? out.pivot.values : [])).map((a) => a.as).concat((out.window || []).map((w) => w.as));       /* plan */
  if (new Set(asNames).size !== asNames.length) { refuse('AN-400', 'the plan is not understood: two results have the same name (as)'); }
  if (out.whatIf && !(out.aggregates || []).some((a) => MATRIX_OPS.indexOf(a.op) >= 0 && a.matrix === out.whatIf.matrix)) {    /* plan */ refuse('AN-400', 'the plan is not understood: whatIf applies to vsum, tail or componentTail of the same matrix, and none is asked'); }
  if (plan.select !== undefined) { names(plan.select, 4096, 'select'); out.select = plan.select.slice(); }
  if (plan.sort !== undefined) { out.sort = sortKeys(plan.sort, 'sort'); }
  if (plan.limit !== undefined) {
    only(plan.limit, ['offset', 'rows'], 'limit');
    if ((plan.limit.offset !== undefined && !isInt(plan.limit.offset)) || (plan.limit.rows !== undefined && !isInt(plan.limit.rows))) { refuse('AN-400', 'the plan is not understood: limit.offset and limit.rows are whole numbers'); }
    out.limit = { offset: plan.limit.offset || 0, rows: plan.limit.rows === undefined ? Infinity : plan.limit.rows };
  }
  return out;
}

/**
 * The canonical text of a plan (keys sorted at every level): what the answer's `plan` digest is taken over.
 * @param {*} x
 * @returns {string}
 */
export function canonicalPlan(x) {
  if (Array.isArray(x)) { return '[' + x.map(canonicalPlan).join(',') + ']'; }                    /* plan */
  if (isObj(x)) { return '{' + Object.keys(x).sort().map((k) => JSON.stringify(k) + ':' + canonicalPlan(x[k])).join(',') + '}'; }    /* plan */
  return JSON.stringify(x === undefined ? null : x);
}

const NAME = { type: 'string', minLength: 1, maxLength: 256 };
const LEAF = { type: 'object', required: ['col'], additionalProperties: false, minProperties: 2, maxProperties: 2,
  properties: { col: NAME, eq: { type: ['number', 'string', 'boolean'] }, ne: { type: ['number', 'string', 'boolean'] }, lt: { type: 'number' }, le: { type: 'number' },
    gt: { type: 'number' }, ge: { type: 'number' }, between: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 },
    in: { type: 'array', maxItems: PLAN_CAPS.inList, items: { type: ['number', 'string', 'boolean', 'null'] } }, present: { type: 'boolean' }, contains: { type: 'string' }, startsWith: { type: 'string' } } };
const AGG = { type: 'object', required: ['op'], additionalProperties: false,
  properties: { as: NAME, op: { enum: AGGREGATE_OPS.slice() }, col: NAME, weight: NAME, p: { type: 'number', minimum: 0, maximum: 1 }, rule: { enum: QUANTILE_RULES.slice() },
    bins: { type: 'integer', minimum: 1, maximum: PLAN_CAPS.bins }, lo: { type: 'number' }, hi: { type: 'number' }, matrix: NAME, level: { type: 'number', exclusiveMinimum: 0, exclusiveMaximum: 1 } } };
const SORT = { type: 'array', minItems: 1, maxItems: PLAN_CAPS.sortKeys, items: { type: 'object', required: ['col'], additionalProperties: false,
  properties: { col: NAME, dir: { enum: ['asc', 'desc'] }, nulls: { enum: ['first', 'last'] }, collate: NAME } } };

/** The plan's JSON Schema (draft 2020-12): the generated docs print it; checkPlan is the one checker that runs. */
export const PLAN_SCHEMA = Object.freeze({
  $schema: 'https://json-schema.org/draft/2020-12/schema', $id: 'drishti-analytics/plan/1', title: 'drishti-analytics plan, version 1', type: 'object',
  required: ['v'], additionalProperties: false,
  $defs: { leaf: LEAF, filter: { oneOf: [{ $ref: '#/$defs/leaf' }, { type: 'object', required: ['and'], additionalProperties: false, properties: { and: { type: 'array', minItems: 1, items: { $ref: '#/$defs/filter' } } } },
    { type: 'object', required: ['or'], additionalProperties: false, properties: { or: { type: 'array', minItems: 1, items: { $ref: '#/$defs/filter' } } } },
    { type: 'object', required: ['not'], additionalProperties: false, properties: { not: { $ref: '#/$defs/filter' } } }] } },
  properties: {
    v: { const: 1 },
    whatIf: { type: 'object', required: ['matrix'], additionalProperties: false, properties: { matrix: NAME,
      scale: { type: 'array', minItems: 1, items: { type: 'object', required: ['where', 'by'], additionalProperties: false, properties: { where: { $ref: '#/$defs/leaf' }, by: { type: 'number' } } } },
      drop: { $ref: '#/$defs/leaf' } } },
    filter: { $ref: '#/$defs/filter' },
    window: { type: 'array', minItems: 1, items: { type: 'object', required: ['as', 'op', 'col'], additionalProperties: false, properties: { as: NAME, op: { enum: WINDOW_OPS.slice() }, col: NAME,
      fn: { enum: ['sum', 'mean', 'min', 'max'] }, size: { type: 'integer', minimum: 1 }, lag: { type: 'integer', minimum: 1 }, ties: { enum: ['min', 'max', 'dense', 'ordinal', 'average'] },
      partitionBy: { type: 'array', minItems: 1, maxItems: PLAN_CAPS.keys, items: NAME }, orderBy: SORT } } },
    groupBy: { type: 'array', minItems: 1, maxItems: PLAN_CAPS.keys, items: NAME },
    aggregates: { type: 'array', minItems: 1, items: AGG },
    pivot: { type: 'object', required: ['rows', 'columns', 'values'], additionalProperties: false, properties: { rows: { type: 'array', minItems: 1, maxItems: PLAN_CAPS.pivotRows, items: NAME },
      columns: { type: 'array', minItems: 1, maxItems: 1, items: NAME }, values: { type: 'array', minItems: 1, items: AGG } } },
    select: { type: 'array', minItems: 1, items: NAME },
    sort: SORT,
    limit: { type: 'object', additionalProperties: false, properties: { offset: { type: 'integer', minimum: 0 }, rows: { type: 'integer', minimum: 0 } } }
  }
});
