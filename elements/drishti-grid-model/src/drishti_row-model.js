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
/* The row-model contract and its registry: the one small core every row model plugs into. A row model holds a grid's rows and answers
   for their order, filter, groups and open state; the grid asks it for the row at a display index and never asks where the rows live.
   Models register by name (registerRowModel) and a grid picks one by its options (rowModelFor): the option rowModel names one, else the
   registered model whose match(options) is true with the highest priority. This module imports no model, so a page loads only the models
   it uses (the client model, the columnar model, the server model ...); a model registers itself when its module loads and has no other
   side effect. What each model does itself ('here'), leaves to its source ('source') or cannot do (false) is its capabilities; the
   conformance kit (tests/elements/row-model-kit.mjs) runs the same cases over every model that declares them. The registry is the kernel's:
   the point `grid.rowModel` of provide / provided / need (a model library lists its names under `provides` in its manifest, so a page that
   names a model the page has not loaded can need() it).

   The contract (rowModelProblems lists what a model lacks):
     capabilities       { sort, filter, group, aggregate, pivot, tree, live, selectAll, write }   'here' | 'source' | false
     rowCount() · rowAt(i) · indexOfId(id) · ensureRange(first, last)   (a promise: the rows of that range are in)
     setSortModel(m) · setFilterModel(m) · setQuickFilter(q) · setGrouping({rowGroupCols}) · setExpanded(path, open) · expandToLevel(n)
     refresh(reason)
     events             an EventBus: rowsChanged {reason}
     applyTransaction(t) (when write is not false) · members(colId, limit) (when filter is not false) are optional. */

import { provide, provided, providers } from '../../drishti-kernel/src/drishti_index.js';

/** The registry point every row model is provided under (the kernel's registry). */
const POINT = 'grid.rowModel';

/** The capabilities every model states, in order. */
export const ROW_MODEL_CAPABILITIES = Object.freeze(['sort', 'filter', 'group', 'aggregate', 'pivot', 'tree', 'live', 'selectAll', 'write']);

/** The methods every model has. */
export const ROW_MODEL_METHODS = Object.freeze(['rowCount', 'rowAt', 'indexOfId', 'ensureRange', 'setSortModel', 'setFilterModel', 'setQuickFilter',
  'setGrouping', 'setExpanded', 'expandToLevel', 'refresh']);

/**
 * What a model lacks of the contract.
 * @param {Object} model
 * @returns {string[]} words, empty when the model keeps the contract
 */
export function rowModelProblems(model) {
  const out = [];
  if (!model || typeof model !== 'object') { return ['not an object']; }
  ROW_MODEL_METHODS.forEach((m) => { if (typeof model[m] !== 'function') { out.push('no method ' + m); } });
  if (!model.events || typeof model.events.on !== 'function' || typeof model.events.emit !== 'function') { out.push('no events bus'); }
  const caps = model.capabilities;
  if (!caps || typeof caps !== 'object') { out.push('no capabilities'); }
  else {
    ROW_MODEL_CAPABILITIES.forEach((k) => { if (!(k in caps) || [false, 'here', 'source'].indexOf(caps[k]) < 0) { out.push('capability ' + k + ' is not here, source or false'); } });
    if (caps.write && typeof model.applyTransaction !== 'function') { out.push('write capability without applyTransaction'); }
  }
  return out;
}

/** @private the registered spec of a name (a removed one is a null tombstone: the kernel's registry has no remove) */
function specOf(name) { const s = provided(POINT, name); return s || undefined; }

/** @private every registered spec, highest priority first (ties in the order of registration) */
function specs() { return providers(POINT).map(specOf).filter(Boolean).sort((a, b) => b.priority - a.priority); }

/**
 * Registers a row model under a name (a second registration of the name replaces the first).
 * @param {string} name
 * @param {{create: function(Object, Object): Object, match: function(Object): boolean, priority: number, title: string}} spec create(options, columns)
 *   makes the model; match(options) says this model is the one for those options (default: never, the option rowModel must name it);
 *   priority orders matches (higher first, default 0)
 * @returns {void}
 */
export function registerRowModel(name, spec) {
  if (!name || typeof name !== 'string') { throw new Error('a row model needs a name'); }
  if (!spec || typeof spec.create !== 'function') { throw new Error('row model ' + name + ' needs create(options, columns)'); }
  provide(POINT, name, { name: name, create: spec.create, match: spec.match || (() => false), priority: spec.priority || 0, title: spec.title || name }, { replace: true });
}

/**
 * Removes a registered model.
 * @param {string} name
 * @returns {boolean} whether it was registered
 */
export function unregisterRowModel(name) {
  if (!specOf(name)) { return false; }
  provide(POINT, name, null, { replace: true });
  return true;
}

/**
 * The registered models' names, highest priority first.
 * @returns {string[]}
 */
export function rowModelNames() { return specs().map((s) => s.name); }

/**
 * A grid's row model from its options: the one the option rowModel names, else the highest-priority registered model whose match(options)
 * is true (server-side rows when there is a datasource, else the rows in the page).
 * @param {Object} o the grid's options (GridOptions)
 * @param {import('./drishti_columns.js').ColumnModel} columns
 * @returns {Object} a row model
 */
export function rowModelFor(o, columns) {
  o = o || {};
  let spec = null;
  if (o.rowModel !== undefined && o.rowModel !== null) {
    spec = specOf(o.rowModel);
    if (!spec) { throw new Error('no row model "' + o.rowModel + '" is registered (registered: ' + (rowModelNames().join(', ') || 'none') + ')'); }
  } else {
    spec = specs().find((s) => s.match(o)) || null;
    if (!spec) { throw new Error('no registered row model fits these options (registered: ' + (rowModelNames().join(', ') || 'none') + '): load a row model part'); }
  }
  if (o.pagination) {                                                       // paging is a presenter over whichever model the options pick (a library that provides it)
    const pager = specOf('paged');
    if (!pager) { throw new Error('the option pagination needs the pager row model: load the library that provides it (grid.rowModel \'paged\')'); }
    if (spec !== pager) { return pager.create(o, columns); }
  }
  return spec.create(o, columns);
}
