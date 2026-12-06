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
/* The streaming operations of the patch protocol and their limits (contract 1.5 and later). A screen may be written panel by panel while it
   is drawn: `skeleton` reserves the places of panels that are coming, `panel-add` and `panel-replace` bring a panel (the first draws it in
   the place reserved, or at the end; a panel with that id already drawn is drawn again in its place), `done` ends the stream and `error`
   says in words that it failed (for the panel named, or the whole stream). The limits are the contract's: a stream that passes one is
   refused with the word, never half drawn. No DOM; runs under Node and on a server. */

/** The streaming ops, besides the six of the base protocol (strip, panel, provenance, deleted, restored, rows). */
export const STREAM_OPS = Object.freeze(['skeleton', 'panel-add', 'panel-replace', 'done', 'error']);

/** What one stream may do (counted by the painter from the first streaming op of a view). */
export const STREAM_LIMITS = Object.freeze({
  maxPanels: 200,            // panels (drawn and reserved) a stream makes
  maxSkeleton: 200,          // places one skeleton op reserves
  maxFrameOps: 500,          // ops in one frame
  maxHeight: 4000,           // a reserved place's height, in pixels
  maxMessage: 500,           // characters of an error message
  maxTitle: 200              // characters of a reserved place's title
});

/**
 * What is wrong with a streaming op, in words (empty: it keeps the contract). Only the shape the painter relies on is checked; a panel's own
 * content is the view contract's (validate).
 * @param {Object} p the patch
 * @returns {string[]}
 */
export function streamProblems(p) {
  const out = [], L = STREAM_LIMITS;
  if (!p || typeof p !== 'object' || STREAM_OPS.indexOf(p.op) < 0) { return ['not a streaming op']; }
  if (p.op === 'skeleton') {
    if (!Array.isArray(p.panels) || !p.panels.length) { return ['skeleton needs panels: [{id, title?, height?}]']; }
    if (p.panels.length > L.maxSkeleton) { out.push('skeleton reserves ' + p.panels.length + ' places, over the limit ' + L.maxSkeleton); }
    p.panels.forEach((x, i) => {
      if (!x || typeof x !== 'object' || x.id === undefined || x.id === null || x.id === '') { out.push('skeleton place ' + i + ' has no id'); return; }
      if (x.height !== undefined && !(typeof x.height === 'number' && x.height >= 0 && x.height <= L.maxHeight)) { out.push('skeleton place ' + x.id + ': height is a number from 0 to ' + L.maxHeight); }
      if (x.title !== undefined && (typeof x.title !== 'string' || x.title.length > L.maxTitle)) { out.push('skeleton place ' + x.id + ': title is text of at most ' + L.maxTitle + ' characters'); }
    });
  } else if (p.op === 'panel-add' || p.op === 'panel-replace') {
    if (!p.panel || typeof p.panel !== 'object' || p.panel.id === undefined || p.panel.id === null || p.panel.id === '') { out.push(p.op + ' needs a panel with an id'); }
  } else if (p.op === 'error') {
    if (typeof p.message !== 'string' || !p.message) { out.push('error needs a message'); }
    else if (p.message.length > L.maxMessage) { out.push('error message is over ' + L.maxMessage + ' characters'); }
  }
  return out;
}
