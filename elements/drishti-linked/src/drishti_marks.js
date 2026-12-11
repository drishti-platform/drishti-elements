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
/* The marks an answer carries: {version: {epoch, seq}, partial, cap, rowsSeen, thinned, rule, historical, stale}, read as given (the server says; the
   browser never infers a mark from the rows it holds). A panel shows them in its status line, in words. An official or sign-off figure is refused when
   an answer is partial or thinned, never cut (C1). Pure functions. */

/**
 * The marks of an answer, normalised and frozen.
 * @param {?Object} a an answer ({version, partial, cap, rowsSeen, thinned, rule, historical, stale, asOfNotices?, liveOnly?})
 * @returns {Readonly<{version: ?{epoch: number, seq: number}, partial: boolean, cap: ?number, rowsSeen: ?number, thinned: boolean, rule: ?string, historical: boolean, stale: boolean, liveOnly: boolean, notices: string[]}>}
 */
export function marksOf(a) {
  a = a || {};
  const v = a.version && typeof a.version === 'object' ? { epoch: a.version.epoch, seq: a.version.seq } : null;
  return Object.freeze({
    version: v,
    partial: !!a.partial,
    cap: typeof a.cap === 'number' ? a.cap : null,
    rowsSeen: typeof a.rowsSeen === 'number' ? a.rowsSeen : null,
    thinned: !!a.thinned,
    rule: typeof a.rule === 'string' ? a.rule : null,
    historical: !!a.historical,
    stale: !!a.stale,
    liveOnly: !!a.liveOnly,
    notices: Array.isArray(a.asOfNotices) ? a.asOfNotices.map(String) : []
  });
}

/**
 * The marks with some fields changed (a stale mark set by the coordinator, a partial mark set by the frame when it windows an entry).
 * @param {Object} marks
 * @param {Object} change
 * @returns {Object}
 */
export function withMarks(marks, change) { return marksOf(Object.assign({}, marks, change)); }

/**
 * Whether two answers are of one snapshot (the same epoch and seq): what makes the figures of one brush agree.
 * @param {?{epoch: number, seq: number}} a
 * @param {?{epoch: number, seq: number}} b
 * @returns {boolean}
 */
export function sameVersion(a, b) { return !!a && !!b && a.epoch === b.epoch && a.seq === b.seq; }

const nf = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/**
 * The marks in words, for a panel's status line (none when nothing is marked).
 * @param {Object} m marksOf(...)
 * @returns {string[]}
 */
export function markWords(m) {
  const out = [];
  if (m.liveOnly) { out.push('Live only'); }
  if (m.partial) { out.push(m.rowsSeen !== null && m.cap !== null ? 'Partial: ' + nf(m.cap) + ' of ' + nf(m.rowsSeen) + ' rows' : 'Partial'); }
  if (m.thinned) { out.push(m.rule ? 'Thinned (' + m.rule + ')' : 'Thinned'); }
  if (m.stale) { out.push('Stale'); }
  if (m.historical) { out.push('As of a past date'); }
  m.notices.forEach((n) => out.push(n));
  return out;
}

/**
 * Why an official or sign-off figure cannot be taken from this answer, or null when it can: a partial or thinned answer is refused, never cut.
 * @param {Object} m
 * @returns {?string}
 */
export function officialRefusal(m) {
  if (m.partial) { return 'the answer is partial: an official figure is not drawn from it'; }
  if (m.thinned) { return 'the answer is thinned: an official figure is not drawn from it'; }
  if (m.stale) { return 'the answer is stale: an official figure is not drawn from it'; }
  return null;
}
