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
/* The wire of the Data Protocol client (protocol v1, PROTOCOL 5, 8, 12, 16): the row forms of a page (Arrow IPC, NDJSON), the in-process
   bridge, and the change stream (filtered, conflated, windowed). rdpSource (drishti_rdp.js) is the one client; Rachana's own transport
   (data_client.js) is retired onto this file, so there is one implementation of each of these. No parser, operator or formatter here:
   every meaning (plan, filter tree, binding) is the host's and the caller's. */
/** A Data Protocol error: the code (rdp.*), the HTTP status and the host's error object. */
export class RdpError extends Error {
  /** @param {number} status the HTTP status (0: raised here) @param {Object} [error] the host's error object (code, message, ...) */
  constructor(status, error) {
    super((error && error.message) || ('the host answered ' + status));
    this.name = 'RdpError';
    this.status = status;
    this.code = (error && error.code) || 'rdp.internal';
    this.error = error || {};
  }
}

const pad2 = (n) => String(n).padStart(2, '0');
const MAX = 9007199254740992n;

/** One Arrow cell in its JSON form (PROTOCOL 3.1) by the field's rachana.type; the same rules as the JVM's ArrowRows. */
function arrowCell(A, field, x) {
  if (x === null || x === undefined) { return null; }
  const type = field.metadata.get('rachana.type');
  switch (field.typeId) {
    case A.Type.Int: { const b = BigInt(x); return (b > MAX || b < -MAX) ? b.toString() : Number(b); }
    case A.Type.Decimal: {
      const u = A.util.bigNumToBigInt(x), neg = u < 0n, digits = (neg ? -u : u).toString(), sc = field.type.scale;
      if (type === 'integer') { return (u > MAX || u < -MAX) ? u.toString() : Number(u); }
      if (sc <= 0) { return (neg ? '-' : '') + digits; }
      const d = digits.padStart(sc + 1, '0');
      return (neg ? '-' : '') + d.slice(0, d.length - sc) + '.' + d.slice(d.length - sc);
    }
    case A.Type.Date: return new Date(x).toISOString().slice(0, 10);
    case A.Type.Timestamp: return new Date(x).toISOString();
    case A.Type.Time: {
      const ms = Number(x), s = Math.floor(ms / 1000), f = ms % 1000;
      const t = pad2(Math.floor(s / 3600)) + ':' + pad2(Math.floor(s / 60) % 60) + ':' + pad2(s % 60);
      return f ? t + '.' + String(f).padStart(3, '0') : t;
    }
    case A.Type.Utf8: return type === 'list' || type === 'object' ? JSON.parse(x) : x;
    default: return typeof x === 'bigint' ? Number(x) : x;
  }
}

/**
 * An Arrow IPC stream (PROTOCOL 5.2) as the columnar-by-row JSON page the host would have answered. Masked cells come back as
 * {$masked: true} from their <name>$masked column.
 * @param {Object} A the Apache Arrow JS module (vendored; drishti-data's arrowLib)
 * @param {Uint8Array} bytes
 * @returns {Object}
 */
export function rdpArrowPage(A, bytes) {
  const t = A.tableFromIPC(bytes), meta = t.schema.metadata, page = { table: meta.get('rachana.table') || '' };
  if (meta.has('rachana.epoch')) { page.version = { epoch: meta.get('rachana.epoch'), seq: Number(meta.get('rachana.seq') || 0) }; }
  const fields = t.schema.fields.filter((f) => !f.metadata.has('rachana.masked'));
  const masks = new Map(t.schema.fields.filter((f) => f.metadata.has('rachana.masked')).map((f) => [f.metadata.get('rachana.masked'), t.getChild(f.name)]));
  const vecs = fields.map((f) => t.getChild(f.name));
  page.columns = fields.map((f) => f.name);
  page.values = [];
  for (let i = 0; i < t.numRows; i++) {
    page.values.push(fields.map((f, c) => { const m = masks.get(f.name); return m && m.get(i) === true ? { $masked: true } : arrowCell(A, f, vecs[c].get(i)); }));
  }
  if (meta.has('rachana.total')) { page.total = Number(meta.get('rachana.total')); }
  if (meta.has('rachana.next')) { page.next = meta.get('rachana.next'); }
  if (meta.has('rachana.totals')) { page.totals = JSON.parse(meta.get('rachana.totals')); }
  if (meta.has('rachana.schema')) { page.schema = JSON.parse(meta.get('rachana.schema')); }
  return page;
}

/**
 * NDJSON text (PROTOCOL 5.3: a header object, then one array of cells per line) as the columnar-by-row JSON page.
 * @param {string} text
 * @returns {Object}
 */
export function rdpNdjsonPage(text) {
  const lines = text.split('\n').filter((l) => l.trim());
  const head = lines.length ? JSON.parse(lines[0]) : {}, page = {};
  Object.keys(head).forEach((k) => { page[k] = head[k]; if (k === 'columns') { page.values = []; } });
  if (!page.values) { page.values = []; }
  lines.slice(1).forEach((l) => { page.values.push(JSON.parse(l)); });
  return page;
}

/** Base64 (a bridge res.arrow buffer in JSON) as bytes; a platform's transferable buffer is used as it is. */
function bytesOf(buffer) {
  if (typeof buffer !== 'string') { return buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer); }
  if (typeof atob === 'function') { const b = atob(buffer), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) { u[i] = b.charCodeAt(i); } return u; }
  return new Uint8Array(Buffer.from(buffer, 'base64'));
}

/**
 * The view's end of the in-process bridge (PROTOCOL 12; a desktop host's web view channel): requests as bridge messages, each answered
 * once by `res` (or `res.arrow`); subscriptions as `sub` / `unsub`, the host's `msg` frames routed by their `sub` id. Only messages
 * from the given channel are read.
 */
export class RdpBridge {
  /** @param {{post: function(Object), listen: function(function): function}} ch */
  constructor(ch) {
    this.ch = ch; this.n = 0; this.waiting = new Map(); this.subs = new Map();
    this.stop = ch.listen((m) => this.receive(typeof m === 'string' ? JSON.parse(m) : m));
    ch.post({ rdp: 1, t: 'hello', client: 'drishti-elements', v: 1 });
  }

  /** @private one message of the host */
  receive(m) {
    if (!m || m.rdp !== 1) { return; }
    if (m.t === 'res' || m.t === 'res.arrow') {
      const w = this.waiting.get(m.re);
      if (!w) { return; }
      this.waiting.delete(m.re);
      if (m.error) { w.fail(new RdpError(0, m.error)); } else { w.ok(m.t === 'res.arrow' ? bytesOf(m.buffer) : m.body); }
    } else if ((m.t === 'msg' || m.t === 'gap') && this.subs.has(m.sub)) { this.subs.get(m.sub)(m); }
  }

  /** @private a request message made from its id */
  send(message) {
    const id = 'r' + (++this.n);
    return new Promise((ok, fail) => { this.waiting.set(id, { ok: ok, fail: fail }); this.ch.post(Object.assign({ rdp: 1, id: id }, message(id))); });
  }

  /**
   * An HTTP-shaped request as its bridge message (tables, a table's schema, its query).
   * @param {string} method the HTTP method it stands for
   * @param {string} path /tables, /tables/{name} or /tables/{name}/query
   * @param {Object} [body] the query document
   * @param {string} [accept] 'arrow' for an Arrow answer
   * @returns {Promise<*>} the body of the answer (Arrow: its bytes)
   */
  request(method, path, body, accept) {
    const m = /^\/tables(?:\/([^/]+)(?:\/(rows|query))?)?$/.exec(path);
    if (!m) { return Promise.reject(new RdpError(0, { code: 'rdp.query.invalid', message: 'no bridge request for ' + path })); }
    const table = m[1] ? decodeURIComponent(m[1]) : undefined, t = !m[1] ? 'tables' : m[2] || 'schema';
    return this.send(() => ({ t: t, table: table, body: body, accept: accept }));
  }

  /**
   * Follows a table: frames as the HTTP stream gives them (msg, gap; a `subd` first when windowed).
   * @param {string} table the table
   * @param {{epoch: string, seq: number}} after the position to follow from
   * @param {?Object} filter a filter tree or null
   * @param {number} everyMs conflation (0: none)
   * @param {function(Object): void} onFrame each frame
   * @param {function(Error): void} onError a failure
   * @param {{keys: Array, top: boolean}} [window] a windowed stream
   * @returns {function(): void} stops
   */
  subscribe(table, after, filter, everyMs, onFrame, onError, window) {
    let id = null, live = true;
    this.send((rid) => {
      id = rid;
      this.subs.set(rid, (msg) => onFrame(msg.t === 'gap' ? { t: 'gap', epoch: msg.epoch, seq: msg.seq, recoverable: false } : { t: 'msg', epoch: msg.epoch, seq: msg.seq, first: msg.first, data: msg.data }));
      return { t: 'sub', table: table, after: after, filter: filter || undefined, conflate: everyMs ? { everyMs: everyMs } : undefined, window: window };
    }).then((body) => {
      if (!live) { return; }
      if (body && body.recovered === false) { onFrame({ t: 'gap', recoverable: false }); } else if (window) { onFrame({ t: 'subd', sub: id, table: table }); }
    }, (e) => { if (onError) { onError(e); } });
    return () => { live = false; if (id) { this.subs.delete(id); this.ch.post({ rdp: 1, t: 'unsub', id: id }); } };
  }

  /**
   * A write (PROTOCOL 12 `write`, 16): answered by res whose body is {change, state, message, version?}.
   * @param {string} table the table
   * @param {Object} change the change
   * @returns {Promise<Object>} the answer
   */
  write(table, change) { return this.send(() => ({ t: 'write', table: table, body: change })); }

  /**
   * A windowed subscription's window changed (PROTOCOL 16 `win`).
   * @param {string} sub the subscription (its subd frame)
   * @param {Array} keys the keys the page shows
   * @param {boolean} top whether it starts at the table's top
   * @returns {Promise<void>}
   */
  window(sub, keys, top) { return this.send(() => ({ t: 'win', sub: sub, keys: keys || [], top: !!top })).then(() => undefined); }
}

/**
 * The change stream of a table after a position, the frames (`msg`, `gap`, and `subd` of a windowed stream) parsed, in the minimal
 * SSE form (PROTOCOL 8.2) read with fetch, through a host's own subscription, or over the bridge. Filter (only the matching rows),
 * everyMs (conflated: at most one message per everyMs) and window ({keys, top}: only the patches of the keys the page shows, PROTOCOL 16)
 * are asked in the request's body.
 * @param {Object} o {fetch, base, headers, table, after: {epoch, seq}, filter, everyMs, window, bridge, subscribe, onFrame, onError}
 * @returns {function(): void} stops
 */
export function rdpFollow(o) {
  const win = o.window ? { keys: o.window.keys || [], top: !!o.window.top } : undefined;
  if (o.subscribe) { return o.subscribe(o.table, o.after, o.onFrame, o.onError, { filter: o.filter || null, everyMs: o.everyMs || 0, window: win }); }
  if (o.bridge) { return o.bridge.subscribe(o.table, o.after, o.filter || null, o.everyMs || 0, o.onFrame, o.onError, win); }
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const body = { table: o.table, after: o.after.epoch + ':' + o.after.seq, filter: o.filter || undefined, conflate: o.everyMs ? { everyMs: o.everyMs } : undefined, window: win };
  o.fetch(o.base + '/changes', { method: 'POST', credentials: 'same-origin', signal: ctl && ctl.signal,
    headers: Object.assign({ Accept: 'text/event-stream', 'Content-Type': 'application/json' }, o.headers), body: JSON.stringify(body) }).then((r) => {
    if (r.status !== 200) { return r.text().then((t) => { throw new RdpError(r.status, t ? (JSON.parse(t).error || null) : null); }); }
    const reader = r.body.getReader(), dec = new TextDecoder();
    let buf = '';
    const pump = () => reader.read().then((x) => {
      if (x.done) { if (o.onEnd) { o.onEnd(); } return undefined; }
      buf += dec.decode(x.value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const ev = buf.slice(0, i); buf = buf.slice(i + 2);
        const data = ev.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('\n');
        if (data) { o.onFrame(JSON.parse(data)); }
      }
      return pump();
    });
    return pump();
  }).catch((e) => { if (!(ctl && ctl.signal.aborted) && o.onError) { o.onError(e); } });
  return () => { if (ctl) { ctl.abort(); } };
}
