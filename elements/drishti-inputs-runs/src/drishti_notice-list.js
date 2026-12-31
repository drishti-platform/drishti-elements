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
/* <drishti-notice-list> (Elements 5.3; Rachana level 1.13, 2.21.5): a reader's notices, each with its title, time, kind, the fields its kind
   declares (typed) and an unread mark. Opening one (its title) or marking it read raises `open {key}` or `mark {key}`: the key and nothing
   else. The element calls no contract and no address, marks nothing read itself (the mark stays until the rows say unread: false) and never
   moves the reader: no navigation, no page scroll, and the focus is only kept where it was inside the list across a repaint. Keyboard: one
   Tab stop for the list (roving tabindex on the open buttons), then the active notice's Mark read; ArrowUp/ArrowDown, Home, End move
   between notices; Enter and Space press. Paints are capped (Pacer, level 1.5) and draw the newest rows. Text only (textContent), no
   address, no function option. The element contract is docs/element-contracts/drishti-notice-list.md; registration and export come with the registration. */
import { tx, rovingIndex } from '../../drishti-kernel/src/drishti_index.js';
import { InputBase, uid, button } from '../../drishti-inputs-core/src/drishti_index.js';
import { Pacer, noticeRow, plainText } from './drishti_runs-model.js';

/**
 * The settings of a notice list (docs/element-contracts/drishti-notice-list.md): text, numbers and maps of text only.
 * @typedef {Object} NoticeListOptions
 * @property {Array<Object>} [rows] the reader's notices: {key, title, at, kind, unread, and the fields of its kind}
 * @property {string} [keyField='key'] the field of a row that is its key (the open and mark events carry it)
 * @property {Object<string, {title: string, fields: Array<{id: string, label: string, type: string}>}>} [kinds] the application's kinds, each with its title and the fields drawn
 * @property {string} [label='Notices'] the name of the list
 * @property {string} [empty='No notices'] the words while there is no notice
 * @property {number} [every=0] the least milliseconds between paints; 0: one animation frame
 */

/**
 * A reader's notices. Events: open {key}, mark {key}.
 */
export class NoticeList extends InputBase {
  /**
   * @param {HTMLElement} host
   * @param {NoticeListOptions} options
   */
  constructor(host, options) {
    super(host, options, 'di-notices');
    this.id = uid('notices');
    this.active = 0;                                          // the notice that holds the list's Tab stop
    this.items = [];                                          // [{key, open, mark}] as drawn
    this.pacer = new Pacer(this.win, this.o.every, () => this.paint());
    this.paint();
  }

  /** @private the rows as drawn */
  notices() {
    const o = { keyField: plainText(this.o.keyField) || 'key', kinds: this.o.kinds, yes: tx('Yes'), no: tx('No') };
    return (Array.isArray(this.o.rows) ? this.o.rows : []).map((r) => noticeRow(r, o));
  }

  /** @private where the focus is inside the list: the notice's key and which button */
  focused() {
    const a = this.doc.activeElement;
    for (const it of this.items) {
      if (a && a === it.open) { return { key: it.key, which: 'open' }; }
      if (a && a === it.mark) { return { key: it.key, which: 'mark' }; }
    }
    return null;
  }

  /** @private draws the newest rows */
  paint() {
    const host = this.host, had = this.focused(), keyOfActive = this.items[this.active] ? this.items[this.active].key : null;
    host.textContent = '';
    this.items = [];
    const rows = this.notices();
    if (!rows.length) { host.appendChild(this.el('p', { cls: 'di-notice-empty', text: plainText(this.o.empty) || tx('No notices') })); return; }
    const list = this.el('ul', { cls: 'di-notice-list', attrs: { 'aria-label': plainText(this.o.label) || tx('Notices'), id: this.id } });
    rows.forEach((n, i) => list.appendChild(this.drawRow(n, i)));
    host.appendChild(list);
    const keep = had ? had.key : keyOfActive, at = keep === null ? -1 : this.items.findIndex((it) => it.key === keep);
    this.active = at >= 0 ? at : Math.min(this.active, this.items.length - 1);
    this.applyTabStops();
    if (had && at >= 0) { const it = this.items[at]; (had.which === 'mark' && it.mark ? it.mark : it.open).focus(); }   // inside the list only
  }

  /** @private one notice: the open button (unread word + title), kind and time, the typed fields, Mark read when unread */
  drawRow(n, i) {
    const did = this.id + '-d' + i;
    const li = this.el('li', { cls: 'di-notice' + (n.unread ? ' di-notice-unread' : ''), data: { unread: n.unread ? 'true' : 'false' } });
    const open = button(this.doc, { label: '', variant: 'bare', cls: 'di-notice-open', attrs: { 'aria-describedby': did },
      onClick: () => { this.active = i; this.emit('open', { key: n.key }); } });
    if (n.unread) {
      open.appendChild(this.el('span', { cls: 'di-notice-dot', attrs: { 'aria-hidden': 'true' } }));
      open.appendChild(this.el('span', { cls: 'drishti-visually-hidden', text: tx('Unread') + ': ' }));
    }
    open.appendChild(this.el('span', { cls: 'di-notice-title', text: n.title || tx('(no title)') }));
    const meta = this.el('div', { cls: 'di-notice-meta', attrs: { id: did } }, [
      n.kindTitle ? this.el('span', { cls: 'di-notice-kind', text: n.kindTitle }) : null,
      n.at.text ? this.el('time', { cls: 'di-notice-at', text: n.at.text, attrs: { datetime: n.at.iso || null } }) : null,
    ]);
    if (n.fields.length) {
      const dl = this.el('dl', { cls: 'di-notice-fields' });
      n.fields.forEach((f) => dl.appendChild(this.el('div', { cls: 'di-notice-field' }, [
        this.el('dt', { text: f.label }), this.el('dd', { text: f.text }),
      ])));
      meta.appendChild(dl);
    }
    let mark = null;
    if (n.unread) {
      mark = button(this.doc, { label: tx('Mark read'), cls: 'di-notice-mark', attrs: { 'aria-label': tx('Mark read: {title}', { title: n.title || tx('(no title)') }) },
        onClick: () => { this.active = i; this.emit('mark', { key: n.key }); } });
    }
    [open, mark].forEach((b) => { if (b) { b.addEventListener('keydown', (e) => this.onKey(e, i)); } });
    this.items.push({ key: n.key, open: open, mark: mark });
    li.append(open, meta);
    if (mark) { li.appendChild(mark); }
    return li;
  }

  /** @private one Tab stop: the active notice's open button (and its Mark read), every other button -1 */
  applyTabStops() {
    this.items.forEach((it, i) => {
      it.open.setAttribute('tabindex', i === this.active ? '0' : '-1');
      if (it.mark) { it.mark.setAttribute('tabindex', i === this.active ? '0' : '-1'); }
    });
  }

  /** @private ArrowUp/ArrowDown, Home, End move between notices; Enter and Space are the buttons' own */
  onKey(e, i) {
    const n = rovingIndex(i, this.items.length, e.key, { orientation: 'vertical' });
    if (n === null) { return; }
    e.preventDefault();
    this.active = n;
    this.applyTabStops();
    this.items[n].open.focus();
  }

  /**
   * Takes new rows (the live path); the paint follows within the cap.
   * @param {Array<Object>} rows the reader's notices
   * @returns {void}
   */
  setRows(rows) { this.o.rows = rows; this.pacer.request(); }

  /**
   * The rows last given.
   * @returns {Array<Object>}
   */
  getValue() { return Array.isArray(this.o.rows) ? this.o.rows : []; }

  /**
   * Same as setRows (the element's value property).
   * @param {Array<Object>} rows
   * @returns {void}
   */
  setValue(rows) { this.setRows(rows); }

  /**
   * Moves the focus to the active notice (the reader's own request; the list never takes the focus by itself).
   * @returns {void}
   */
  focus() { const it = this.items[this.active]; if (it) { it.open.focus(); } }

  /**
   * Takes the component out of its element and drops a pending paint.
   * @returns {void}
   */
  destroy() { this.pacer.cancel(); super.destroy(); }
}

/**
 * A reader's notices, each with its title, time, kind, its kind's fields and an unread mark; it opens nothing and marks nothing itself.
 * @element drishti-notice-list
 * @fires drishti:open {{ key: string }} The reader opened a notice (its title, by a click, Enter or Space): the host shows it.
 * @fires drishti:mark {{ key: string }} The reader pressed Mark read on an unread notice: the host marks it and sends the rows again.
 * @prop disabled Reads and sets whether the list is off.
 * @prop value The notices last given; setting them is the live path (setRows).
 */
