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
/* A job's run card (Elements 5.3; Rachana level 1.13, 2.21.2): a titled card over drishti-progress (one way per job: the state, the bar,
   the steps and the once-per-run events are Progress's) with Cancel carried to the host's hook. The hook confirms and runs the contract's
   cancel; the card draws nothing as cancelled until a row says so, and offers Cancel again with the server's words when the host refuses.
   The element contract is docs/element-contracts/drishti-job.md; registration and export come with the registration. */
import { tx } from '../../../elements/drishti-kernel/src/drishti_index.js';
import { InputBase, uid } from '../../../elements/drishti-inputs-core/src/drishti_index.js';
import { Progress } from './drishti_progress.js';
import { plainText } from './drishti_runs-model.js';

/**
 * One job's newest run as a card. Events: cancel {id} (only without a cancel hook); done, failed, cancelled {run} come from the progress
 * inside and bubble.
 */
export class JobCard extends InputBase {
  /**
   * @param {HTMLElement} host
   * @param {Object} options rows, title, steps, states, cancel, every, hooks.cancel (docs/element-contracts/drishti-job.md)
   */
  constructor(host, options) {
    super(host, options, 'di-job');
    const o = this.o, title = plainText(o.title) || tx('Job'), hid = uid('job') + '-title';
    this.live = true;
    host.setAttribute('role', 'group');
    host.setAttribute('aria-labelledby', hid);
    host.appendChild(this.el('h3', { cls: 'di-job-title', text: title, attrs: { id: hid } }));
    const inner = this.el('div', {});
    this.note = this.el('p', { cls: 'di-job-note', attrs: { role: 'alert' } });
    host.append(inner, this.note);
    inner.addEventListener('drishti:cancel', (e) => e.stopPropagation());        // the card answers for Cancel
    this.progress = new Progress(inner, Object.assign({}, o, { label: title, last: 1 }));
    this.progress.on('cancel', (d) => this.ask(d.id));
  }

  /** @private hands the cancel to the host: false withdraws; {refused: words} or a rejection shows the words */
  ask(id) {
    const hook = this.o.hooks && this.o.hooks.cancel;
    this.note.textContent = '';
    if (typeof hook !== 'function') { this.emit('cancel', { id: id }); return; }
    const answer = (words) => { if (!this.live) { return; } this.progress.cancelRefused(id); this.note.textContent = words; };
    const failed = (e) => answer(plainText(e && e.message) || tx('The run could not be cancelled'));
    let res;
    try { res = hook(id); } catch (e) { failed(e); return; }
    Promise.resolve(res).then((r) => {
      if (r === false) { answer(''); } else if (r && r.refused) { answer(plainText(r.refused) || tx('The run could not be cancelled')); }
    }, failed);
  }

  /**
   * Takes new rows (the live path).
   * @param {Array<Object>} rows run rows, newest first
   * @returns {void}
   */
  setRows(rows) { this.progress.setRows(rows); }

  /**
   * The rows last given.
   * @returns {Array<Object>}
   */
  getValue() { return this.progress.getValue(); }

  /**
   * Same as setRows (the element's value property).
   * @param {Array<Object>} rows
   * @returns {void}
   */
  setValue(rows) { this.setRows(rows); }

  /**
   * Moves the focus to Cancel when it is offered.
   * @returns {void}
   */
  focus() { this.progress.focus(); }

  /**
   * Takes the component out of its element; a late hook answer is ignored.
   * @returns {void}
   */
  destroy() { this.live = false; this.progress.destroy(); super.destroy(); }
}
