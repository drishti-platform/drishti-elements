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
/* The check of an element panel's properties against its kind manifest and option schema (elements/drishti_kinds.json,
   elements/<library>/drishti_options.schema.json): the rule a compiler of the level 1.11 `elements` profile applies, kept here so the schemas
   are proved by the same reading. It checks the values a painter would hand to the element (after Rachana expressions are evaluated).

   Refused: a key the element does not have; a `code-only` option (a function, a node, a live object: a page's script sets it, a Sutra
   never); an option the schema could not type; a `data` option written by hand (its rows come from the panel's data: entry); a function
   anywhere; a place the host chooses (x-host: an address, a folder); a value outside its schema. It reads schema subset 1, frozen:
   $ref (inside the file), type, enum, const, anyOf, properties, required, additionalProperties, items, minItems, maxItems, minimum,
   maximum, pattern, and the marks x-code, x-host and x-class. Its problem codes are frozen too (CODES). */

/** The problem codes, frozen (a compiler maps each onto its own message code). */
export const CODES = Object.freeze(['unknown', 'code-only', 'untyped', 'data', 'required', 'type', 'value', 'range', 'pattern', 'deep', 'code']);

/**
 * The problems of one panel's properties.
 * @param {Object} kind a manifest of drishti_kinds.json
 * @param {Object} doc the library's drishti_options.schema.json
 * @param {Object<string, *>} props the panel's properties, evaluated
 * @returns {Array<{path: string, code: string, message: string}>}
 */
export function checkProps(kind, doc, props) {
  const out = [];
  const bad = (path, code, message) => out.push({ path, code, message });
  const el = doc.$defs[kind.tag];
  if (!el) { bad('$', 'no-schema', 'the element ' + kind.tag + ' has no schema'); return out; }
  for (const [name, value] of Object.entries(props || {})) {
    const o = kind.options[name];
    if (!o) { bad(name, 'unknown', kind.kind + ' has no option ' + name); continue; }
    if (o.class === 'code-only') { bad(name, 'code-only', name + ' is set by a page\'s script, never by a Sutra'); continue; }
    if (o.host) { bad(name, 'code-only', name + ' names a place the host chooses (an address, a folder, a key), never a Sutra'); continue; }
    if (o.untyped) { bad(name, 'untyped', name + ' has no type yet: not offered'); continue; }
    if (o.class === 'data') { bad(name, 'data', name + ' takes its rows from the panel\'s data: entry'); continue; }
    check(el.properties[name], value, name, doc, bad, 0);
  }
  for (const name of el.required || []) {
    const o = kind.options[name];
    if (o && o.class !== 'data' && !(name in (props || {}))) { bad(name, 'required', kind.kind + ' needs ' + name); }
  }
  return out;
}

function typeOf(v) {
  if (v === null) { return 'null'; }
  if (Array.isArray(v)) { return 'array'; }
  if (typeof v === 'number') { return Number.isInteger(v) ? 'integer' : 'number'; }
  return typeof v;
}

function typeHolds(want, v) {
  const t = typeOf(v);
  return [].concat(want).some((w) => w === t || (w === 'number' && t === 'integer'));
}

function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

function check(s, v, path, doc, bad, depth) {
  if (depth > 64) { bad(path, 'deep', 'nested too deep'); return; }
  if (typeof v === 'function') { bad(path, 'code', 'a function is never a Sutra\'s value'); return; }
  if (!s || typeof s !== 'object') { return; }
  if (s['x-code'] !== undefined) { bad(path, 'code-only', 'this part is set by a page\'s script, never by a Sutra'); return; }
  if (s['x-host']) { bad(path, 'code-only', 'this part names a place the host chooses (an address, a folder, a key), never a Sutra'); return; }
  if (s['x-class'] === 'data') { bad(path, 'data', 'this part takes its rows from the panel\'s data: entry'); return; }
  if (s.$ref) {
    const name = s.$ref.replace('#/$defs/', '');
    check(doc.$defs[name], v, path, doc, bad, depth + 1);
    return;
  }
  if (s.anyOf) {
    const ok = s.anyOf.some((alt) => { const tmp = []; check(alt, v, path, doc, (p, c, m) => tmp.push(m), depth + 1); return tmp.length === 0; });
    if (!ok) { bad(path, 'type', 'the value matches none of the forms ' + path + ' takes'); }
    return;
  }
  if (s.const !== undefined && !same(s.const, v)) { bad(path, 'value', 'must be ' + JSON.stringify(s.const)); return; }
  if (s.enum && !s.enum.some((x) => same(x, v))) { bad(path, 'value', 'must be one of ' + s.enum.map((x) => JSON.stringify(x)).join(', ')); return; }
  if (s.type && !typeHolds(s.type, v)) { bad(path, 'type', 'must be ' + [].concat(s.type).join(' or ')); return; }
  if (typeof v === 'number') {
    if (s.minimum !== undefined && v < s.minimum) { bad(path, 'range', 'at least ' + s.minimum); }
    if (s.maximum !== undefined && v > s.maximum) { bad(path, 'range', 'at most ' + s.maximum); }
  }
  if (typeof v === 'string' && s.pattern && !new RegExp(s.pattern, 'u').test(v)) { bad(path, 'pattern', 'does not match ' + s.pattern); }
  if (Array.isArray(v)) {
    if (s.minItems !== undefined && v.length < s.minItems) { bad(path, 'range', 'at least ' + s.minItems + ' items'); }
    if (s.maxItems !== undefined && v.length > s.maxItems) { bad(path, 'range', 'at most ' + s.maxItems + ' items'); }
    if (s.items) { v.forEach((x, i) => check(s.items, x, path + '[' + i + ']', doc, bad, depth + 1)); }
  } else if (v && typeof v === 'object') {
    const props = s.properties || {};
    for (const r of s.required || []) { if (!(r in v)) { bad(path + '.' + r, 'required', 'needs ' + r); } }
    for (const [k, x] of Object.entries(v)) {
      if (props[k]) { check(props[k], x, path + '.' + k, doc, bad, depth + 1); } else if (s.additionalProperties === false) { bad(path + '.' + k, 'unknown', 'no key ' + k + ' here'); } else if (s.additionalProperties && typeof s.additionalProperties === 'object') { check(s.additionalProperties, x, path + '.' + k, doc, bad, depth + 1); }
    }
  }
}
