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
/* The columnar row model: a grid's rows held by column (typed arrays, dictionary-encoded words), never as one object per row. It is the client row
   model with the rows' storage swapped: the data's row number stands for a row (the model's `rows` is only the numbers 0..n-1), a value is read
   from its column's vector, and the three steps that cost a million rows an object each are done by the kernels of drishti-data over the vectors,
   the same functions a worker runs: the filter (a bitmap per column, a word column tested once per distinct word, the bitmaps anded), the sort keys
   (a number's own value, a word's rank) and the ids (found only when asked). Groups, aggregates, open state, ids and events are the client model's,
   so the answers equal its answers on the same data. The row the grid draws is a view: a small object over the columns, made for the rows in view. */
import { ClientRowModel, getValue } from '../../drishti-grid-model/src/drishti_index.js';
import { compareValues, rowFilter, searchWords, provide } from '../../drishti-core/src/drishti_index.js';
import { ColumnTable, columnBits, sortKeyOf, BitSet } from '../../drishti-data-columnar/src/drishti_index.js';

/** @private a column's vector, or null when the column is not read straight from one (a value getter, a restricted column, a field that is not there) */
function vectorFor(table, col) {
  if (col.valueGetter || col.restricted) { return null; }
  return table.vector(col.field) || null;
}

/**
 * The columnar row model.
 */
export class ColumnarRowModel extends ClientRowModel {
  /**
   * @param {{columns: Object, table: ColumnTable, frame: Object, rows: Object[], getRowId: function(Object, number): string, idField: string,
   *   groupDefaultExpanded: number, clientAggregation: boolean}} o the data as a ColumnTable, as a frame of drishti-data (typed arrays kept, words
   *   encoded), or as row objects (copied by column, then dropped); idField names the column that identifies a row
   */
  constructor(o) {
    if (o.treeData) { throw new Error('the columnar row model has no tree data: use the client row model'); }
    const table = o.table || (o.frame ? ColumnTable.fromFrame(o.frame) : ColumnTable.fromRows(o.rows || []));
    const ident = new Uint32Array(table.length);
    for (let i = 0; i < ident.length; i++) { ident[i] = i; }
    super(Object.assign({}, o, { rows: ident, treeData: false, table: table }));
    this.capabilities = Object.freeze(Object.assign({}, this.capabilities, { tree: false, live: false, write: false }));
    this.applyTransaction = undefined;                                           // read-only (write is not a capability): replace the table with setTable
  }

  /**
   * Sets the table before the first refresh; ids come from idField or getRowId, else the row's number.
   * @protected
   * @param {Object} o the options as given
   * @returns {void}
   */
  init(o) {
    this.table = o.table;
    const user = o.getRowId, field = o.idField, ids = field ? this.table.vector(field) : null;
    this.getRowId = (r, i) => {
      if (ids) { const v = ids.get(typeof r === 'number' ? r : i); return v === null || v === undefined ? String(i) : String(v); }
      const row = typeof r === 'number' ? this.table.rowView(r) : r;
      if (user) { return user(row, i); }
      return row && row.id !== undefined && row.id !== null ? String(row.id) : String(i);
    };
    this.idsBuilt = null;
  }

  /**
   * The ids, found when asked (a million strings are not held for a grid that never looks one up).
   * @returns {Map<string, number>}
   */
  get idIndex() {
    if (!this.idsBuilt) {
      const m = new Map();
      for (let i = 0; i < this.rows.length; i++) { m.set(this.getRowId(i, i), i); }
      this.idsBuilt = m;
    }
    return this.idsBuilt;
  }

  set idIndex(m) { this.idsBuilt = m; }

  /**
   * Forgets the ids found so far (they are found again when one is asked).
   * @protected
   * @returns {void}
   */
  reindexIds() { this.idsBuilt = null; }

  /**
   * The row's view (a small object over the columns, made now, not kept).
   * @protected
   * @param {number} i
   * @returns {Object}
   */
  rowOf(i) { return this.table.rowView(i); }

  /**
   * A row's value in a column: from its vector (the row is its number here); a value getter reads the row's view.
   * @protected
   * @param {(number|Object)} row the row's number (or a view)
   * @param {Object} col
   * @returns {*}
   */
  value(row, col) {
    if (typeof row !== 'number') { return getValue(row, col); }
    const vec = vectorFor(this.table, col);
    return vec ? vec.get(row) : getValue(this.table.rowView(row), col);
  }

  /**
   * The rows that pass the filters: a bitmap per filtered column, anded; the quick filter, which reads every shown column, on what is left.
   * @protected
   * @returns {Uint32Array}
   */
  matching() {
    const n = this.rows.length, model = this.filterModel || {};
    const ids = Object.keys(model).filter((k) => model[k]);
    let bits = null, generic = null;
    ids.forEach((id) => {
      const col = this.columns.get(id);
      if (!col) { throw new Error('a filter on ' + id + ', which is not a column'); }
      const vec = vectorFor(this.table, col);
      if (vec) {
        const keep = rowFilter({ [id]: model[id] }, '', [col], (v) => v);                                      // the value itself stands for the row
        const mask = columnBits(vec, keep);
        bits = bits ? bits.and(mask) : mask;
      } else { generic = generic || {}; generic[id] = model[id]; }
    });
    let idx = (bits || new BitSet(n, true)).toIndex();
    const quick = this.quickFilter;
    if (generic || searchWords(quick).length) {
      const test = rowFilter(generic || {}, quick, quick ? this.columns.visible() : this.columns.all(), (r, c) => this.value(r, c));
      if (test) {
        let k = 0;
        for (let i = 0; i < idx.length; i++) { if (test(idx[i])) { idx[k++] = idx[i]; } }
        idx = idx.slice(0, k);
      }
    }
    return idx;
  }

  /**
   * One typed key per row: a number column's values, a text column's words ranked once; anything else the client model's way.
   * @protected
   * @param {Uint32Array} idx the rows to order
   * @param {Object} col
   * @returns {Float64Array}
   */
  sortKeys(idx, col) {
    const vec = vectorFor(this.table, col);
    if (vec && (vec.kind === 'number' || vec.kind === 'text' || vec.kind === 'boolean') && (col.type === 'number') === (vec.kind === 'number')) {
      return sortKeyOf(vec, compareValues);
    }
    return super.sortKeys(idx, col);
  }

  /**
   * The bytes the columns hold.
   * @returns {number}
   */
  bytes() { return this.table.bytes(); }

  /**
   * Replaces the data.
   * @param {ColumnTable} table
   * @returns {void}
   */
  setTable(table) {
    this.table = table;
    const ident = new Uint32Array(table.length);
    for (let i = 0; i < ident.length; i++) { ident[i] = i; }
    this.setRows(ident);
  }
}

provide('grid.rowModel', 'columnar', {
  name: 'columnar',
  title: 'The rows held by column (typed arrays, dictionary-encoded words)',
  priority: 20,
  match: (o) => !!(o.table || o.frame),
  create: (o, columns) => new ColumnarRowModel({ columns: columns, table: o.table, frame: o.frame, rows: o.rows, idField: o.idField, getRowId: o.getRowId,
    clientAggregation: o.clientAggregation, groupDefaultExpanded: o.groupDefaultExpanded })
}, { replace: true });
