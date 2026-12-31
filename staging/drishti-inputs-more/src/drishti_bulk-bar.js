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
/* The selection and Save bar for many rows (Elements 5.3; Rachana level 1.13, 2.21.6). The table or grid draws the cells and the ticks;
   this bar holds what is pending or selected and says so ("7 rows changed", "3 rows selected"). Save raises `save {records}` once and
   waits: nothing is forgotten or drawn as saved until the host says saved(); setProblems() and failed() keep every change. Selected rows
   go to the host's actions by key; an action is off while the selection is empty or above the limit. Text only, no address. The element
   contract is docs/element-contracts/drishti-bulk-bar.md; registration and export come with the registration. */
import { tx, announce } from '../../../elements/drishti-kernel/src/drishti_index.js';
import { InputBase, button } from '../../../elements/drishti-inputs-core/src/drishti_index.js';
import { Pending, bulkProblems, bulkMax } from './drishti_bulk-model.js';
import { plainText } from './drishti_runs-model.js';

/**
 * Pending changes and a selection of rows, with their buttons. Events: change {count}, save {records}, discard {}, action {id, keys}.
 */
export class BulkBar extends InputBase {
  /**
   * @param {HTMLElement} host
   * @param {Object} options max, actions, label (docs/element-contracts/drishti-bulk-bar.md)
   */
  constructor(host, options) {
    super(host, options, 'di-bulk');
    const o = this.o;
    this.max = bulkMax(o.max);
    this.pending = new Pending(this.max);
    this.selected = [];
    this.sent = null;                                         // the records in flight
    this.sentLast = [];
    this.notes = [];
    host.setAttribute('role', 'region');
    host.setAttribute('aria-label', plainText(o.label) || tx('Changes to many rows'));
    this.status = this.el('p', { cls: 'di-bulk-status', attrs: { role: 'status' } });
    this.noteList = this.el('ul', { cls: 'di-bulk-notes' });
    this.actions = (Array.isArray(o.actions) ? o.actions : []).filter((a) => a && a.id).map((a) => ({ id: String(a.id),
      el: button(this.doc, { label: plainText(a.label) || String(a.id), cls: 'di-bulk-action', onClick: () => this.act(String(a.id)) }) }));
    this.saveEl = button(this.doc, { label: tx('Save'), cls: 'di-bulk-save', onClick: () => this.save() });
    this.discardEl = button(this.doc, { label: tx('Discard'), cls: 'di-bulk-discard', onClick: () => this.discard() });
    host.append(this.status, this.noteList, this.el('div', { cls: 'di-bulk-buttons' }, this.actions.map((a) => a.el).concat([this.saveEl, this.discardEl])));
    this.paint();
  }

  /** @private whether the selection may be sent */
  selectionFits() { return this.selected.length > 0 && this.selected.length <= this.max; }

  /** @private draws the counts, the notes and which buttons stand */
  paint() {
    const changed = this.pending.count, chosen = this.selected.length, words = [];
    if (changed) { words.push(changed === 1 ? tx('1 row changed') : tx('{n} rows changed', { n: changed })); }
    if (chosen && this.actions.length) { words.push(chosen === 1 ? tx('1 row selected') : tx('{n} rows selected', { n: chosen })); }
    if (this.sent) { words.push(tx('Saving')); }
    this.status.textContent = words.join(', ');
    const notes = chosen > this.max && this.actions.length ? [tx('Choose at most {n} rows', { n: this.max })].concat(this.notes) : this.notes;
    this.noteList.textContent = '';
    notes.forEach((n) => this.noteList.appendChild(this.el('li', { text: n })));
    this.actions.forEach((a) => { a.el.hidden = !chosen; a.el.disabled = !this.selectionFits() || !!this.sent; });
    this.saveEl.hidden = this.discardEl.hidden = !changed;
    this.saveEl.disabled = this.discardEl.disabled = !!this.sent;
    this.host.hidden = !changed && !(chosen && this.actions.length) && !notes.length;
  }

  /** @private shows words and says them */
  say(words) { this.notes = words; this.paint(); words.forEach((w) => announce(w, { document: this.doc })); }

  /**
   * A cell changed (typed, pasted or filled). False when it is not taken: a save is in flight, or a new row past the limit.
   * @param {string} key
   * @param {string} field
   * @param {*} value
   * @param {{original: *, version: *}} [o]
   * @returns {boolean}
   */
  change(key, field, value, o) {
    if (this.sent) { return false; }
    if (!this.pending.change(key, field, value, o)) {
      if (this.pending.count >= this.max) { this.say([tx('No more than {n} rows can be changed at once', { n: this.max })]); }
      return false;
    }
    this.notes = [];
    this.paint();
    this.emit('change', { count: this.pending.count });
    return true;
  }

  /**
   * The rows ticked in the table or grid.
   * @param {string[]} keys
   * @returns {void}
   */
  setSelection(keys) { this.selected = Array.from(new Set((Array.isArray(keys) ? keys : []).map(String))); this.paint(); }

  /** @private raises save once; the changes stay until the host answers */
  save() {
    if (this.sent || !this.pending.count) { return; }
    this.sent = this.sentLast = this.pending.records();
    this.notes = [];
    this.paint();
    this.emit('save', { records: this.sent });
  }

  /**
   * The server took the save: the changes are forgotten.
   * @returns {void}
   */
  saved() { if (!this.sent) { return; } this.sent = null; this.pending.clear(); this.notes = []; this.paint(); this.emit('change', { count: 0 }); }

  /**
   * The save did not happen (refused, or not confirmed): every change stays.
   * @param {string} [words] the server's words
   * @returns {void}
   */
  failed(words) { this.sent = null; this.say(plainText(words) ? [plainText(words)] : []); }

  /**
   * The server's problems by `records[i].<field>`: every change stays. Returns the cells for the table or grid to mark.
   * @param {Object<string, string>} problems
   * @returns {{cells: Array<{key: string, field: string, words: string}>, general: string[]}}
   */
  setProblems(problems) {
    const res = bulkProblems(problems, this.sentLast), n = res.cells.length;
    this.sent = null;
    this.say((n ? [n === 1 ? tx('1 cell was not accepted') : tx('{n} cells were not accepted', { n: n })] : []).concat(res.general));
    return res;
  }

  /** @private forgets the changes */
  discard() { if (this.sent) { return; } this.pending.clear(); this.notes = []; this.paint(); this.emit('discard', {}); this.emit('change', { count: 0 }); }

  /** @private hands the selected keys to the host */
  act(id) { if (!this.sent && this.selectionFits()) { this.emit('action', { id: id, keys: this.selected.slice() }); } }

  /**
   * The pending records.
   * @returns {Array<Object>}
   */
  getValue() { return this.pending.records(); }

  /**
   * The cells not saved yet ([{key, field}]), for the table or grid to draw its "not saved" marks; they follow every change event.
   * @returns {Array<{key: string, field: string}>}
   */
  unsaved() { return this.pending.cells(); }

  /**
   * Whether a cell (or, without a field, any cell of the row) is not saved yet.
   * @param {string} key
   * @param {string} [field]
   * @returns {boolean}
   */
  isUnsaved(key, field) { return this.pending.has(key, field); }

  /**
   * Moves the focus to the first button that stands.
   * @returns {void}
   */
  focus() { const b = this.actions.map((a) => a.el).concat([this.saveEl, this.discardEl]).find((x) => !x.hidden && !x.disabled); if (b) { b.focus(); } }
}
