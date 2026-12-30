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
/* The file list of an upload (Elements 5.3; Rachana level 1.13, 2.21.4): drishti-inputs' FileDrop zone, then one line per chosen file with
   its progress, the server's check words and Remove. The element holds no address and sends no byte: a chosen file raises `send {id, file}`
   and the host sends it to the contract's door, reporting back with setProgress, setReply and setRefused. Only a reply the server accepted
   (a handle, every check ok) becomes a value; `files {files}` says the accepted replies (handle, name, bytes, mediaType, checks: nothing
   else of a reply is kept, so a hash never reaches the page). Remove raises `remove {id, handle}` and drops the line; while a file goes up,
   that is also how it is cancelled. Text only (textContent). The element contract is docs/element-contracts/drishti-upload-list.md;
   registration, export and the el.file-drop offer come with S16. */
import { tx, announce } from '../../../elements/drishti-kernel/src/drishti_index.js';
import { InputBase, uid, button, FileDrop } from '../../../elements/drishti-inputs-core/src/drishti_index.js';
import { replyFacts, refusedWords, maxFiles, endings, sizeText } from './drishti_upload-model.js';

/**
 * Chosen files on their way to the server. Events: send {id, file}, remove {id, handle}, files {files}, refused {name, reason}.
 */
export class UploadList extends InputBase {
  /**
   * @param {HTMLElement} host
   * @param {Object} options accept, multiple, label, hint, disabled (docs/element-contracts/drishti-upload-list.md)
   */
  constructor(host, options) {
    super(host, options, 'di-upload');
    const o = this.o;
    this.id = uid('upload');
    this.max = maxFiles(o.multiple);
    this.items = [];                                  // {id, file, name, bytes, state: 'sending'|'done'|'refused', percent, reply, words, checks}
    this.seq = 0;
    this.sent = '';                                   // the handles last said by `files`
    host.setAttribute('role', 'group');
    host.setAttribute('aria-label', o.label || tx('Files'));
    const zone = this.el('div', { cls: 'di-upload-drop' });
    this.list = this.el('ul', { cls: 'di-upload-files', attrs: { 'aria-label': tx('Chosen files') } });
    this.note = this.el('p', { cls: 'di-upload-note', attrs: { role: 'alert' } });
    this.note.hidden = true;
    host.append(zone, this.note, this.list);
    this.drop = new FileDrop(zone, { label: o.label, hint: o.hint, accept: endings(o.accept), multiple: this.max > 1, disabled: !!o.disabled });
    if (this.drop.folderBtn) { this.drop.folderBtn.hidden = true; }                   // an upload contract takes files, not folders
    ['pick', 'refused'].forEach((n) => zone.addEventListener('drishti:' + n, (e) => e.stopPropagation()));
    this.drop.on('pick', (d) => this.add(d.files ? d.files.map((x) => x.file) : [d.file]));
    this.drop.on('refused', (d) => this.refuse(d.name, d.reason));
  }

  /** @private a file not taken at all: said once, and as an event */
  refuse(name, reason) {
    this.note.textContent = reason;
    this.note.hidden = false;
    this.emit('refused', { name: name, reason: reason });
  }

  /**
   * Takes chosen files (a drop does this). With one file allowed the new one replaces the old; above the most, the rest are refused.
   * @param {File[]} files
   * @returns {void}
   */
  add(files) {
    if (this.o.disabled) { return; }
    this.note.hidden = true;
    files.forEach((file) => {
      if (this.max === 1) { this.items.slice().forEach((it) => this.remove(it.id)); }
      else if (this.items.filter((it) => it.state !== 'refused').length >= this.max) {
        this.refuse(file.name, tx('{name} was not taken: at most {max} files', { name: file.name, max: this.max }));
        return;
      }
      const it = { id: this.id + '-' + (++this.seq), file: file, name: String(file.name), bytes: file.size, state: 'sending', percent: 0, reply: null, words: '', checks: [] };
      this.items.push(it);
      this.draw(it);
      this.emit('send', { id: it.id, file: file });
    });
  }

  /** @private the line of an id */
  item(id) { return this.items.find((it) => it.id === id); }

  /** @private one file's line, new or drawn again in its place; the focus on its Remove is kept */
  draw(it) {
    const had = it.line && this.doc.activeElement === it.removeBtn;
    const li = this.el('li', { cls: 'di-upload-file', data: { state: it.state } });
    li.appendChild(this.el('span', { cls: 'di-upload-name', text: it.name }));
    li.appendChild(this.el('span', { cls: 'di-upload-size', text: sizeText(it.bytes) }));
    it.bar = null;
    if (it.state === 'sending') {
      it.bar = this.el('div', { cls: 'di-upload-bar', attrs: { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-label': tx('Upload of {name}', { name: it.name }) } });
      it.fill = this.el('div', { cls: 'di-upload-fill', attrs: { 'aria-hidden': 'true' } });
      it.said = this.el('span', { cls: 'di-upload-pct' });
      it.bar.appendChild(it.fill);
      li.append(it.bar, it.said);
      this.fillBar(it);
    } else {
      li.appendChild(this.el('span', { cls: 'di-upload-state', text: it.state === 'done' ? tx('Uploaded') : tx('Refused') }));
    }
    if (it.words) { li.appendChild(this.el('p', { cls: 'di-upload-words', text: it.words })); }
    if (it.checks.length) {
      li.appendChild(this.el('ul', { cls: 'di-upload-checks', attrs: { 'aria-label': tx('Checks of {name}', { name: it.name }) } }, it.checks.map((c) => this.el('li', { data: { ok: String(c.ok) } }, [
        this.el('span', { cls: 'di-upload-verdict', text: c.ok ? tx('Passed') : tx('Failed') }),
        this.el('span', { text: [c.name, c.words].filter(Boolean).join(': ') }),
      ]))));
    }
    it.removeBtn = button(this.doc, { label: tx('Remove'), cls: 'di-upload-remove', disabled: !!this.o.disabled, attrs: { 'aria-label': tx('Remove {name}', { name: it.name }) },
      onClick: () => this.remove(it.id, true) });
    li.appendChild(it.removeBtn);
    if (it.line) { it.line.replaceWith(li); } else { this.list.appendChild(li); }
    it.line = li;
    if (had) { it.removeBtn.focus(); }
  }

  /** @private the bar of a file on its way */
  fillBar(it) {
    it.fill.style.setProperty('--di-pct', it.percent + '%');
    it.bar.setAttribute('aria-valuenow', String(it.percent));
    it.said.textContent = tx('{n} %', { n: it.percent });
  }

  /**
   * The host's report of bytes sent; ignored for a line that is gone or finished.
   * @param {string} id
   * @param {number} loaded
   * @param {number} [total] the file's size when not given
   * @returns {void}
   */
  setProgress(id, loaded, total) {
    const it = this.item(id);
    if (!it || it.state !== 'sending') { return; }
    const all = total > 0 ? total : it.bytes;
    it.percent = all > 0 ? Math.max(0, Math.min(100, Math.round(loaded * 100 / all))) : 0;
    this.fillBar(it);
  }

  /**
   * The server's typed reply. A failed check or no handle refuses the file.
   * @param {string} id
   * @param {Object} reply {handle, name, bytes, mediaType, checks: [{name, ok, words}]}
   * @returns {boolean} true when the file became a value
   */
  setReply(id, reply) {
    const it = this.item(id);
    if (!it || it.state !== 'sending') { return false; }
    const facts = replyFacts(reply);
    const why = refusedWords(facts);
    if (why !== null) { this.setRefused(id, why, facts.checks); return false; }
    it.state = 'done';
    it.reply = facts;
    it.checks = facts.checks;
    this.draw(it);
    announce(tx('{name} uploaded', { name: it.name }), { document: this.doc });
    this.say();
    return true;
  }

  /**
   * The server (or the host) refused the file: its words are shown and it is never a value.
   * @param {string} id
   * @param {string} [words]
   * @param {Array<{name: string, ok: boolean, words: string}>} [checks]
   * @returns {void}
   */
  setRefused(id, words, checks) {
    const it = this.item(id);
    if (!it || it.state !== 'sending') { return; }
    it.state = 'refused';
    it.words = String(words || tx('The file was refused'));
    it.checks = replyFacts({ checks: checks }).checks;
    this.draw(it);
    announce(it.name + ': ' + it.words, { document: this.doc });
  }

  /**
   * Drops a line and raises remove {id, handle} (handle '' while it was still going up: the host stops the send).
   * @param {string} id
   * @param {boolean} [refocus] the reader pressed Remove: the focus moves to the next Remove, else to the zone
   * @returns {void}
   */
  remove(id, refocus) {
    const at = this.items.findIndex((it) => it.id === id);
    if (at < 0) { return; }
    const it = this.items[at];
    this.items.splice(at, 1);
    it.line.remove();
    this.emit('remove', { id: id, handle: it.reply ? it.reply.handle : '' });
    this.say();
    if (refocus) { const next = this.items[Math.min(at, this.items.length - 1)]; (next ? next.removeBtn : this.drop.zone).focus(); }
  }

  /** @private raises files {files} when the accepted set changed */
  say() {
    const files = this.getValue(), key = files.map((f) => f.handle).join('\n');
    if (key === this.sent) { return; }
    this.sent = key;
    this.emit('files', { files: files });
  }

  /**
   * Whether a file is still going up (a form holds its submit meanwhile).
   * @returns {boolean}
   */
  get busy() { return this.items.some((it) => it.state === 'sending'); }

  /**
   * The accepted replies, in the order of the files.
   * @returns {Array<{handle: string, name: string, bytes: number, mediaType: string, checks: Array}>}
   */
  getValue() { return this.items.filter((it) => it.state === 'done').map((it) => Object.assign({}, it.reply, { checks: it.reply.checks.map((c) => Object.assign({}, c)) })); }

  /**
   * Only empty can be set (a handle is the server's to give): drops every line.
   * @returns {void}
   */
  clear() { this.items.slice().forEach((it) => this.remove(it.id)); this.note.hidden = true; }

  /**
   * Turns the zone and every Remove off or on.
   * @param {boolean} off
   * @returns {void}
   */
  setDisabled(off) { this.o.disabled = !!off; this.drop.setDisabled(!!off); this.items.forEach((it) => this.draw(it)); }

  /**
   * Focuses the drop zone.
   * @returns {void}
   */
  focus() { this.drop.zone.focus(); }

  /**
   * Takes the component out of its element.
   * @returns {void}
   */
  destroy() { this.drop.destroy(); super.destroy(); }
}
