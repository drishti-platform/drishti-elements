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
/* Trusted Types: the one place HTML text becomes markup. A page that enforces `require-trusted-types-for 'script'` allows one policy name
   (drishti-elements) and every sink of the libraries goes through trustedHtml(text, why): no sink without a policy (a guard test reads the
   sources). The policy passes the text through, or through the sanitizer a host sets (useHtmlSanitizer), because the three places that
   take HTML (a toast's `html`, the "more" toast, a chart tooltip's string) take it from the host's own code. Where the browser has no
   Trusted Types the text is returned as it is. */

let policy, tried = false, sanitize = null;

/** The policy's name: allow it in the page's CSP (`trusted-types drishti-elements`). */
export const TRUSTED_POLICY = 'drishti-elements';

/**
 * Sets a function every HTML text passes through before it becomes markup (a host's sanitizer); null removes it.
 * @param {?function(string, string): string} fn (html, why) => html
 * @returns {void}
 */
export function useHtmlSanitizer(fn) { sanitize = typeof fn === 'function' ? fn : null; }

/**
 * HTML text made ready for a sink (innerHTML): a TrustedHTML under Trusted Types, else the text.
 * @param {string} html
 * @param {string} [why] the sink's purpose, for the sanitizer ('toast', 'toast-more', 'chart-tooltip')
 * @returns {(string|Object)}
 */
export function trustedHtml(html, why) {
  const text = sanitize ? String(sanitize(String(html), why || '')) : String(html);
  const tt = globalThis.trustedTypes;
  if (!tt || typeof tt.createPolicy !== 'function') { return text; }
  if (!tried) {
    tried = true;
    try { policy = tt.createPolicy(TRUSTED_POLICY, { createHTML: (s) => s }); } catch (e) { policy = null; }     // a CSP that does not list the name refuses it: the sink then refuses the text, loudly
  }
  return policy ? policy.createHTML(text) : text;
}
