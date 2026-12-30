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
/* The one table store of the data worker (FD-2b A11): the tables a worker holds, by key, each with its kind, origin and bytes. Both worker files use it:
   the data worker keeps its query tables in it (kind `columns`: the vectors of drishti_vectors.js), the analytics worker its kernel tables (kind
   `kernel`: the columns live in a WebAssembly instance). One ledger counts both kinds.

   Origin is fixed when a table is made: `page` (the page handed the rows over; it could read them already) or `granted` (a desktop grant, a later
   release: no code path in this release makes one). The origin guard: a request naming two tables of different origins is refused, and so is a request
   for rows of a granted table. Preview is sticky: a table made from a preview answer stays preview, whoever puts it back. */

/** The origins a table may have. */
export const ORIGINS = Object.freeze(['page', 'granted']);

/** The kinds a table may have. */
export const TABLE_KINDS = Object.freeze(['columns', 'kernel']);

/** An answer refused with a code and words: `code` is AN-4xx/AN-5xx (the words lead, the code is for a log). */
export class TableStoreError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   */
  constructor(code, message) { super(message); this.name = 'TableStoreError'; this.code = code; }
}

/** The tables of one worker. */
export class TableStore {
  /**
   * @param {{maxTables: number, capped: string[]}} [o] maxTables: tables at once (default 16, the design's cap); capped: the kinds the cap counts
   *   (default every kind; the data worker counts only the analytics tables, so its own query tables keep today's behaviour)
   */
  constructor(o) { this.o = Object.assign({ maxTables: 16, capped: null }, o); this.map = new Map(); }

  /**
   * Holds a table under a key (a table put again under the same key replaces the first, keeping no part of it).
   * @param {string} key
   * @param {{kind: string, origin: string, value: *, bytes: number, rows: number, preview: boolean, name: string}} entry
   * @returns {Object} the entry held
   */
  put(key, entry) {
    if (TABLE_KINDS.indexOf(entry.kind) < 0) { throw new TableStoreError('AN-400', 'a table of kind ' + entry.kind + ' cannot be held'); }
    const origin = entry.origin || 'page';
    if (ORIGINS.indexOf(origin) < 0) { throw new TableStoreError('AN-400', 'a table of origin ' + origin + ' cannot be held'); }
    const counts = (k) => !this.o.capped || this.o.capped.indexOf(k) >= 0;
    if (!this.map.has(key) && counts(entry.kind) && Array.from(this.map.values()).filter((x) => counts(x.kind)).length >= this.o.maxTables) {     /* tables held */ throw new TableStoreError('AN-413', 'a page holds at most ' + this.o.maxTables + ' tables; drop one first'); }
    const e = Object.assign({ bytes: 0, rows: 0, preview: false, name: key }, entry, { origin: origin, key: key });
    e.preview = !!entry.preview || origin === 'granted';
    this.map.set(key, e);
    return e;
  }

  /**
   * The entry of a key, or undefined.
   * @param {string} key
   * @returns {?Object}
   */
  get(key) { return this.map.get(key); }

  /**
   * The entry of a key; refused in words when there is none.
   * @param {string} key
   * @returns {Object}
   */
  need(key) {
    const e = this.map.get(key);
    if (!e) { throw new TableStoreError('AN-410', 'the table is gone; give it again'); }
    return e;
  }

  /**
   * Forgets a table; returns the entry that was held (its owner frees what it holds).
   * @param {string} key
   * @returns {?Object}
   */
  drop(key) { const e = this.map.get(key); this.map.delete(key); return e; }

  /**
   * Whether a key is held.
   * @param {string} key
   * @returns {boolean}
   */
  has(key) { return this.map.has(key); }

  /**
   * The tables held, without their values.
   * @returns {Array<{id: string, name: string, kind: string, origin: string, rows: number, bytes: number, preview: boolean}>}
   */
  list() { return Array.from(this.map.values(), (e) => ({ id: e.key, name: e.name, kind: e.kind, origin: e.origin, rows: e.rows, bytes: e.bytes, preview: e.preview })); }

  /**
   * The bytes of every table held (the ledger's table part).
   * @returns {number}
   */
  bytes() { let n = 0; this.map.forEach((e) => { n += e.bytes || 0; }); return n; }

  /**
   * The origin guard: one request may name one origin only, and rows of a granted table are never given.
   * @param {string[]} keys the tables a request names
   * @param {{rows: boolean}} [ask] rows: the request asks for rows (not groups, a pivot or scalars)
   * @returns {void}
   */
  checkOrigins(keys, ask) {
    const entries = keys.map((k) => this.need(k));
    if (new Set(entries.map((e) => e.origin)).size > 1) { throw new TableStoreError('AN-409', 'a request may not combine tables of different origins'); }
    if (ask && ask.rows && entries.some((e) => e.origin === 'granted')) { throw new TableStoreError('AN-409', 'a granted table gives groups, a pivot or figures, never rows'); }
  }
}
