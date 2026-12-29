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
/* drishti-python, the shapes: the values a browser Python function takes and gives, checked on the page (arguments) and in the worker
   (results) against the function's declaration. Kinds: number, boolean, string, null; float64[], float32[], int32[], uint8[] (the typed arrays
   of those names); matrix ({data: Float64Array, shape: [rows, cols]}); a declaration's `in` (and an object `out`) is a flat object of those.
   Also the function table a host sets (validated once) and the error a Python function raises. No DOM: the worker imports this file too. */

/** The kinds a declaration may name. */
export const PYTHON_KINDS = Object.freeze(['number', 'boolean', 'string', 'null', 'float64[]', 'float32[]', 'int32[]', 'uint8[]', 'matrix']);
/** The packages a function may name (the runtime profile `maths`). */
export const PYTHON_PACKAGES = Object.freeze(['numpy', 'scipy']);

const ARRAYS = { 'float64[]': 'Float64Array', 'float32[]': 'Float32Array', 'int32[]': 'Int32Array', 'uint8[]': 'Uint8Array' };
const NAME = /^[a-z][a-z0-9-]*(\.[a-z_][a-z0-9_]*)+$/;
const SHA = /^[0-9a-f]{64}$/;

/** A Python function raised, or the runner refused a call: the Python type and line when there is one; the traceback only in `detail`. */
export class PythonError extends Error {
  /**
   * @param {string} message
   * @param {{pythonType?: ?string, line?: ?number, detail?: ?string, code?: string}} [o] code: 'cancelled', 'timeout', 'unavailable', 'shape',
   *   'too-big', 'run-again', 'python'
   */
  constructor(message, o) {
    super(message);
    this.name = 'PythonError';
    this.pythonType = (o && o.pythonType) || null;
    this.line = (o && Number.isInteger(o.line)) ? o.line : null;
    this.detail = (o && o.detail) || null;
    this.code = (o && o.code) || (this.pythonType ? 'python' : 'error');
  }
}

/** @private the name of a value's kind, for a message */
function kindOf(v) {
  if (v === null) { return 'null'; }
  if (ArrayBuffer.isView(v)) { return v.constructor.name; }
  return Array.isArray(v) ? 'array' : typeof v;
}

/**
 * Whether a value is of a kind (the kinds above).
 * @param {*} v
 * @param {string} kind
 * @returns {boolean}
 */
export function isKind(v, kind) {
  switch (kind) {
    case 'number': return typeof v === 'number';
    case 'boolean': return typeof v === 'boolean';
    case 'string': return typeof v === 'string';
    case 'null': return v === null;
    case 'matrix':
      return !!v && typeof v === 'object' && v.data instanceof Float64Array && Array.isArray(v.shape) && v.shape.length === 2 &&
        v.shape.every((n) => Number.isInteger(n) && n >= 0) && v.shape[0] * v.shape[1] === v.data.length;
    default:
      return ARRAYS[kind] ? ArrayBuffer.isView(v) && v.constructor.name === ARRAYS[kind] : false;
  }
}

/**
 * Checks a value against a declaration (a kind, or a flat object of kinds: every declared key present, no other key); throws a PythonError
 * (code 'shape') saying what differs.
 * @param {*} value
 * @param {(string|Object<string,string>)} spec
 * @param {string} what for the message ("the arguments of risk.var_preview")
 * @returns {void}
 */
export function checkValue(value, spec, what) {
  if (typeof spec === 'string') {
    if (!isKind(value, spec)) { throw new PythonError(what + ': want ' + spec + ', got ' + kindOf(value), { code: 'shape' }); }
    return;
  }
  if (!value || typeof value !== 'object' || Array.isArray(value) || ArrayBuffer.isView(value)) { throw new PythonError(what + ': want an object', { code: 'shape' }); }
  const keys = Object.keys(spec || {});
  Object.keys(value).forEach((k) => { if (keys.indexOf(k) < 0) { throw new PythonError(what + ': ' + k + ' is not declared', { code: 'shape' }); } });
  keys.forEach((k) => {
    if (!Object.prototype.hasOwnProperty.call(value, k)) { throw new PythonError(what + ': ' + k + ' is missing', { code: 'shape' }); }
    if (!isKind(value[k], spec[k])) { throw new PythonError(what + ': ' + k + ' wants ' + spec[k] + ', got ' + kindOf(value[k]), { code: 'shape' }); }
  });
}

/**
 * The bytes a value carries (typed arrays and strings; a number counts 8).
 * @param {*} v
 * @returns {number}
 */
export function byteSize(v) {
  if (ArrayBuffer.isView(v)) { return v.byteLength; }
  if (typeof v === 'string') { return v.length * 2; }
  if (v && typeof v === 'object') { return Object.keys(v).reduce((n, k) => n + byteSize(v[k]), 0); }
  return 8;
}

/**
 * The typed arrays' buffers among a value's parts (to move them with postMessage).
 * @param {*} v
 * @returns {ArrayBuffer[]}
 */
export function buffersOf(v) {
  const out = [];
  (function walk(x) {
    if (ArrayBuffer.isView(x)) { if (out.indexOf(x.buffer) < 0) { out.push(x.buffer); } return; }
    if (x && typeof x === 'object') { Object.keys(x).forEach((k) => walk(x[k])); }
  }(v));
  return out;
}

/**
 * Freezes a result's plain objects (typed arrays stay as they are: a browser cannot freeze one that holds values); with `preview` true the
 * outer object says it is a preview.
 * @param {*} v
 * @param {boolean} [deep] freeze nested plain objects too (default true)
 * @returns {*}
 */
export function freezeValue(v, deep) {
  if (v && typeof v === 'object' && !ArrayBuffer.isView(v)) {
    if (deep !== false) { Object.keys(v).forEach((k) => freezeValue(v[k])); }
    return Object.freeze(v);
  }
  return v;
}

/** @private a declaration's `in` or `out` */
function checkSpec(spec, what, objectOnly) {
  if (typeof spec === 'string' && !objectOnly) {
    if (PYTHON_KINDS.indexOf(spec) < 0) { throw new TypeError(what + ': no kind ' + spec); }
    return spec;
  }
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) { throw new TypeError(what + ': want an object of kinds'); }
  const out = {};
  Object.keys(spec).forEach((k) => {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k)) { throw new TypeError(what + ': ' + k + ' is not a Python name'); }
    if (PYTHON_KINDS.indexOf(spec[k]) < 0) { throw new TypeError(what + '.' + k + ': no kind ' + spec[k]); }
    out[k] = spec[k];
  });
  return Object.freeze(out);
}

/**
 * The host-set function table, checked and frozen: {name: {name, url, sha256, packages, in, out, timeoutMs, mirrors, file, function}}. An entry
 * the table refuses throws a TypeError naming it (a host's mistake, never a person's).
 * @param {(Array<Object>|Object<string,Object>)} functions a list of entries, or an object of them by name
 * @returns {Object<string,Object>}
 */
export function functionTable(functions) {
  const list = Array.isArray(functions) ? functions : Object.keys(functions || {}).map((n) => Object.assign({ name: n }, functions[n]));
  const t = {};
  list.forEach((f) => {
    const name = f && f.name;
    if (typeof name !== 'string' || !NAME.test(name)) { throw new TypeError('a Python function needs a name "<module>.<function>": ' + name); }
    if (t[name]) { throw new TypeError(name + ' is declared twice'); }
    if (typeof f.url !== 'string' || !f.url || /^[a-z][a-z0-9+.-]*:/i.test(f.url) || f.url.indexOf('//') === 0) { throw new TypeError(name + ': url must be a path on this origin'); }
    if (typeof f.sha256 !== 'string' || !SHA.test(f.sha256)) { throw new TypeError(name + ': sha256 must be 64 hexadecimal digits'); }
    const packages = Array.isArray(f.packages) ? f.packages.slice() : [];
    packages.forEach((p) => { if (PYTHON_PACKAGES.indexOf(p) < 0) { throw new TypeError(name + ': package ' + p + ' is not in the runtime'); } });
    const timeoutMs = f.timeoutMs === undefined ? 2000 : f.timeoutMs;
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) { throw new TypeError(name + ': timeoutMs must be a positive number'); }
    t[name] = Object.freeze({
      name, url: f.url, sha256: f.sha256, packages: Object.freeze(packages), in: checkSpec(f.in || {}, name + '.in', true),
      out: checkSpec(f.out, name + '.out', false), timeoutMs, mirrors: f.mirrors || null, file: f.file || f.url,
      function: name.slice(name.lastIndexOf('.') + 1)
    });
  });
  return Object.freeze(t);
}
