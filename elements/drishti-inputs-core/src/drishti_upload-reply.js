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
/* What a server says about a file it was sent, read once for every upload element: the five facts a page may read, and nothing else of the
   reply (a hash above all never reaches the page through them). It needs no page. */

/**
 * One check the server ran on a file.
 * @typedef {Object} UploadCheck
 * @property {string} name
 * @property {boolean} ok
 * @property {string} words what the reader is told
 */

/**
 * A server's answer about one file, kept to five facts.
 * @typedef {Object} UploadReply
 * @property {string} handle the file's name on the server ('' when it gave none)
 * @property {string} name
 * @property {number} bytes
 * @property {string} mediaType
 * @property {UploadCheck[]} checks
 */

/**
 * One file of a send and what the server said of it.
 * @typedef {Object} UploadReceipt
 * @property {string} path the file's name, with its folders when a folder was sent
 * @property {number} status the HTTP status
 * @property {(UploadReply|null)} reply null when the answer was not a JSON record
 */

/**
 * A value of a reply as text: a string, number or boolean; anything else is ''.
 * @param {*} v
 * @returns {string}
 */
export function plainText(v) {
  if (v === null || v === undefined) { return ''; }
  const t = typeof v;
  return t === 'string' ? v : t === 'number' || t === 'boolean' || t === 'bigint' ? String(v) : '';
}

/**
 * A reply kept to {handle, name, bytes, mediaType, checks}; everything else (a hash above all) is dropped.
 * @param {Object} reply
 * @returns {UploadReply}
 */
export function replyFacts(reply) {
  const r = reply && typeof reply === 'object' ? reply : {};
  const n = Number(r.bytes);
  return {
    handle: plainText(r.handle), name: plainText(r.name), bytes: Number.isFinite(n) && n >= 0 ? n : 0, mediaType: plainText(r.mediaType),
    checks: (Array.isArray(r.checks) ? r.checks : []).filter((c) => c && typeof c === 'object')
      .map((c) => ({ name: plainText(c.name), ok: c.ok === true, words: plainText(c.words) })),
  };
}

/**
 * The typed reply of a response body: null unless the body is a JSON record.
 * @param {*} body the parsed body
 * @returns {(UploadReply|null)}
 */
export function uploadReply(body) { return body && typeof body === 'object' && !Array.isArray(body) ? replyFacts(body) : null; }
