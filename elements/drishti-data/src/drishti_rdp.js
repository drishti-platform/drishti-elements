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
/* The Rachana Data Protocol client, the one in Elements (protocol v1: spec/1/PROTOCOL.md of Drishti Rachana). rdpSource({base, table})
   is a data source (drishti_sources.js): the grid's block request goes out as a query document (the filter model as the protocol's
   filter tree, never text), the answer's rows come back with their restricted values and the page's notices. What it carries:

     schema, catalogue, base document      the table's columns, key and capabilities (can); the host's mask reasons are registered in
                                           drishti-core (registerMaskReasons) so every component says why a value is restricted
     rows                                  getRows(request): sort, filter, one level of grouping and offset windows pushed down when the
                                           table declares them; a table without offset is paged by its cursors, walking on from the last
     restricted columns                    a column the reader may not see is refused for sort, filter and group in words, before the host
                                           is asked (the host refuses too: rdp.forbidden)
     notices                               each answer's notices (facts about the reader's scope), kept in notices() and sent to onNotices
     asOf, historical                      a time or a position read; an answer that says historical is never followed or written
     changes                               subscribe(fn): keyed patches in order of seq, resync on a gap, another epoch or a seq jump
     write                                 a change to a live table with its id (a ULID), answered applied, queued, held or refused

   form                                  rows as JSON (default), Arrow IPC pages (a table whose can has arrow; the vendored Arrow JS, loaded on
                                         the first page) or NDJSON pages, all read into the same page
     bridge                                the in-process bridge (PROTOCOL 12) instead of fetch: requests and changes as bridge messages
     follow options                        filter (only matching rows), everyMs (conflated), window({keys, top}) with setWindow(keys, top)
                                         (PROTOCOL 16), a host's own `subscribe`; a read as of a time is never followed

   Transport: fetch (the host's own: cookies and headers are the host's; the client adds none but the ones given) or the bridge. The wire
   (Arrow and NDJSON pages, the bridge, the change stream) is drishti_rdp-wire.js, the one implementation Rachana's runtime uses too. */
import { registerMaskReasons, normalizeNotices, fetcher } from '../../drishti-core/src/drishti_index.js';
import { rowRequest } from './drishti_sources.js';
import { arrowLib } from './drishti_arrow.js';
import { RdpError, RdpBridge, rdpArrowPage, rdpNdjsonPage, rdpFollow } from './drishti_rdp-wire.js';

/**
 * The rows of a page as objects, from either JSON form (columnar-by-row or objects).
 * @param {Object} page the host's page
 * @returns {Object[]}
 */
export function rdpRows(page) {
  if (Array.isArray(page.rows)) { return page.rows; }
  const cols = page.columns || [], out = [];
  for (const v of page.values || []) { const r = {}; for (let i = 0; i < cols.length; i++) { r[cols[i]] = v[i]; } out.push(r); }
  return out;
}

const col = (name) => ({ col: name });
const lit = (v, type) => (type ? { lit: v, type: type } : { lit: v });
const op = (name, ...args) => ({ op: name, args: args });
const all = (list, name) => (list.length === 1 ? list[0] : op(name || '&&', ...list));
const blank = (c) => op('||', op('is-null', c), op('==', c, lit('')));
const lower = (c) => op('lower', c);
const TEXT = { contains: 'contains', startsWith: 'starts_with', endsWith: 'ends_with' };
const CMP = { equals: '==', notEquals: '!=', lt: '<', lte: '<=', gt: '>', gte: '>=' };

/** One column's filter (the grid's filter model entry) as a filter tree node. */
function nodeOf(id, f, kind) {
  const c = col(id), t = f.type || kind || 'text', o = f.op;
  if (t === 'blank' || o === 'blank') { return blank(c); }
  if (o === 'notBlank') { return op('!', blank(c)); }
  if (t === 'set') {
    const items = (f.values || f.excluded || []), real = items.filter((x) => x !== null), hasNull = items.length !== real.length;
    const inList = real.length ? op('in', c, { list: real.map((x) => lit(x)) }) : null;
    if (f.values) { const parts = [inList, hasNull ? op('is-null', c) : null].filter(Boolean); return parts.length ? all(parts, '||') : lit(false); }
    const parts = [inList ? op('!', inList) : null, hasNull ? op('!', op('is-null', c)) : null].filter(Boolean);
    return parts.length ? all(parts) : null;
  }
  if (t === 'list') {
    const vs = (f.values || (f.value === undefined || f.value === null || f.value === '' ? [] : [f.value])).map(String);
    if (!vs.length) { return null; }
    if (o === 'allOf') { return op('all_of', c, { list: vs.map((x) => lit(x)) }); }
    if (o === 'anyOf') { return op('any_of', c, { list: vs.map((x) => lit(x)) }); }
    return op('has', c, lit(vs[0]));
  }
  if (t === 'number' || t === 'date') {
    const v = (x) => (t === 'number' ? lit(Number(x)) : lit(String(x).slice(0, 10), 'date'));
    if ((o || 'equals') === 'between') { return op('&&', op('>=', c, v(f.value)), op('<=', c, v(f.valueTo))); }
    if (!CMP[o || 'equals']) { throw new RdpError(0, { code: 'rdp.query.unsupported', message: 'no filter "' + o + '" for a ' + t + ' column', operation: String(o) }); }
    return op(CMP[o || 'equals'], c, v(f.value));
  }
  const q = String(f.value === undefined || f.value === null ? '' : f.value).toLowerCase();
  switch (o || 'contains') {
    case 'contains': case 'startsWith': case 'endsWith': return op(TEXT[o || 'contains'], lower(c), lit(q));
    case 'notContains': return op('!', op('contains', lower(c), lit(q)));
    case 'equals': return op('==', lower(c), lit(q));
    case 'notEquals': return op('!=', lower(c), lit(q));
    default: throw new RdpError(0, { code: 'rdp.query.unsupported', message: 'no text filter "' + o + '"', operation: String(o) });
  }
}

/**
 * The grid's filter model (and quick filter) as the protocol's filter tree, or null when nothing filters.
 * @param {Object<string, Object>} model column id to its filter (drishti-core's ColumnFilter)
 * @param {{quickFilter: string, quickColumns: string[], kinds: Object<string, string>}} [o] quickFilter: words, each of which must be
 *   in one of quickColumns (text columns); kinds: a column's type when its filter does not name one
 * @returns {?Object}
 */
export function toRdpFilter(model, o) {
  o = o || {};
  const parts = Object.keys(model || {}).filter((k) => model[k]).map((k) => nodeOf(k, model[k], (o.kinds || {})[k])).filter(Boolean);
  const words = String(o.quickFilter || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length && (o.quickColumns || []).length) {
    words.forEach((w) => parts.push(all(o.quickColumns.map((c) => op('contains', lower(col(c)), lit(w))), '||')));
  }
  return parts.length ? all(parts) : null;
}

/**
 * The sort model as the query's sort list.
 * @param {Array<{colId: string, sort: string}>} sortModel
 * @returns {Array<{col: string, dir: string}>}
 */
export function toRdpSort(sortModel) {
  return (sortModel || []).map((s) => ({ col: s.colId, dir: s.sort === 'desc' ? 'desc' : 'asc' }));
}

const AGG = { sum: 'sum', min: 'min', max: 'max', avg: 'avg', count: 'count', distinct: 'distinct', median: 'median' };
const ARROW = 'application/vnd.apache.arrow.stream';
const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/**
 * A ULID, the id of a change (time, then 80 random bits): sending a change again with its id answers the first answer.
 * @param {number} [now] the time in ms (default: now)
 * @returns {string}
 */
export function ulid(now) {
  let t = typeof now === 'number' ? now : Date.now(), head = '';
  for (let i = 0; i < 10; i++) { head = CROCKFORD[t % 32] + head; t = Math.floor(t / 32); }
  const r = new Uint8Array(16);
  if (globalThis.crypto && globalThis.crypto.getRandomValues) { globalThis.crypto.getRandomValues(r); } else { for (let i = 0; i < 16; i++) { r[i] = Math.floor(Math.random() * 256); } }
  let tail = '';
  for (let i = 0; i < 16; i++) { tail += CROCKFORD[r[i] % 32]; }
  return head + tail;
}

/**
 * A row's key as text: the key values in key order (the id a grid and a remove patch agree on).
 * @param {string[]} key the schema's key columns
 * @param {Object} row
 * @returns {string}
 */
export function rdpKeyId(key, row) { return (key || []).map((k) => String(row[k])).join('|'); }

/**
 * A table of a Data Protocol host as a data source.
 * @param {Object} o
 * @param {string} o.base the host's base address
 * @param {string} o.table the table's name
 * @param {Object} [o.query] a fixed part of every query (columns, filter, sort, params): the grid's own is added to it
 * @param {string} [o.asOf] read as of a date, a timestamp or a host position (needs `asof`)
 * @param {boolean} [o.live] follow the table's changes in subscribe (needs `changes`)
 * @param {Function} [o.fetch] the host's fetch
 * @param {Object} [o.headers] extra request headers (a token)
 * @param {function(Object[]): void} [o.onNotices] each answer's notices
 * @param {function(string): void} [o.onRefused] a refusal in words (a restricted column asked to sort, filter or group)
 * @param {string|function(): string} [o.csrf] sent as X-Rachana-CSRF with a write
 * @param {string} [o.form] the row form asked: 'json' (default), 'arrow' (a table whose can has arrow; JSON otherwise) or 'ndjson'
 * @param {Object} [o.arrow] the Arrow JS module (default: the page's, else the vendored one, loaded on the first Arrow page)
 * @param {{post: function(Object), listen: function(function): function}} [o.bridge] the in-process bridge (PROTOCOL 12) instead of fetch
 * @param {Object} [o.filter] (live) a filter tree for the change stream: only the matching rows (needs changes.filter)
 * @param {number} [o.everyMs] (live) conflate the change stream to at most one message per everyMs (PROTOCOL 8.4)
 * @param {{keys: Array, top: boolean}} [o.window] (live) a windowed stream: only the patches of the keys the page shows (needs changes.window)
 * @param {function} [o.subscribe] a host's own change stream: (table, after, onFrame, onError, {filter, everyMs, window}) => stop
 * @returns {Object} a DataSource with schema(), baseDocument(), notices(), historical(), restrictedColumns(), setAsOf(v), write(change),
 *   subscribe(fn) and the capabilities the table declares
 */
export function rdpSource(o) {
  if (!o || !(o.base || o.bridge) || !o.table) { throw new Error('rdpSource needs a base address (or a bridge) and a table'); }
  const base = String(o.base || '').replace(/\/$/, ''), f = fetcher(o.fetch), table = encodeURIComponent(o.table);
  const bridge = o.bridge ? new RdpBridge(o.bridge) : null, form = o.form || 'json';
  let subId = null;                    // the windowed stream's subscription (its subd frame)
  let asOf = o.asOf || null, schemaP = null, baseP = null, notices = [], historical = false, version = null;
  const cursors = new Map();            // a table without offset: the cursor that starts each offset, per query
  const state = { cursorKey: '' };
  const send = (method, path, body, ok) => bridge ? (path === '' ? Promise.resolve(null) : bridge.request(method, path, body)) : f(base + path, { method: method, credentials: 'same-origin',
    headers: Object.assign({ Accept: 'application/json' }, body !== undefined ? { 'Content-Type': 'application/json' } : {}, o.headers), body: body === undefined ? undefined : JSON.stringify(body) })
    .then((r) => r.text().then((t) => {
      let doc = null;
      try { doc = t ? JSON.parse(t) : null; } catch (e) { doc = { error: { message: t.slice(0, 200) } }; }
      if (r.status !== 200 && !(ok && ok.includes(r.status))) { throw new RdpError(r.status, doc && doc.error); }
      return doc;
    }));
  /** One page in the row form asked (Arrow only of a table whose can has arrow), read into the JSON page. */
  const rowsOf = (query) => {
    if (form === 'json') { return send('POST', '/tables/' + table + '/query', query); }
    return self.schema().then((s) => {
      if (form === 'arrow' && !(s.can || []).includes('arrow')) { return send('POST', '/tables/' + table + '/query', query); }
      if (form === 'arrow') {
        const read = (bytes) => arrowLib(o.arrow).then((A) => rdpArrowPage(A, bytes));
        if (bridge) { return bridge.request('POST', '/tables/' + table + '/query', query, 'arrow').then(read); }
        return f(base + '/tables/' + table + '/query', { method: 'POST', credentials: 'same-origin', headers: Object.assign({ Accept: ARROW, 'Content-Type': 'application/json' }, o.headers), body: JSON.stringify(query) })
          .then((r) => (r.status === 200 ? r.arrayBuffer().then((b) => read(new Uint8Array(b))) : failed(r)));
      }
      if (bridge) { return send('POST', '/tables/' + table + '/query', query); }
      return f(base + '/tables/' + table + '/query', { method: 'POST', credentials: 'same-origin', headers: Object.assign({ Accept: 'application/x-ndjson', 'Content-Type': 'application/json' }, o.headers), body: JSON.stringify(query) })
        .then((r) => (r.status === 200 ? r.text().then(rdpNdjsonPage) : failed(r)));
    });
  };
  const failed = (r) => r.text().then((t) => { throw new RdpError(r.status, t ? (JSON.parse(t).error || null) : null); });
  const self = {
    capabilities: { sort: false, filter: false, group: false, pivot: false, live: false },
    /** The host's base document; its maskReasons are registered so every component says why a value is restricted. */
    baseDocument() {
      return baseP || (baseP = send('GET', '').then((d) => { if (d && d.maskReasons) { registerMaskReasons(d.maskReasons); } return d; }));
    },
    /** The table's schema document (columns, key, can); the capabilities of the source follow it. */
    schema() {
      return schemaP || (schemaP = Promise.all([self.baseDocument().catch(() => null), send('GET', '/tables/' + table)]).then((a) => {
        const s = a[1], can = s.can || [];
        self.capabilities = { sort: can.includes('sort'), filter: can.includes('filter'), group: can.includes('group'), pivot: false, live: !!o.live && can.includes('changes') && !asOf };
        return s;
      }));
    },
    /** The notices of the last answer as the notice slot takes them: [{id, text, tone}] (the protocol's muted and ok are info and good). */
    notices() { return notices.slice(); },
    /** Whether the last answer read an earlier point (a historical answer is never followed and never written). */
    historical() { return historical; },
    /** The version {epoch, seq} the last answer was a snapshot of. */
    version() { return version; },
    /** Reads as of a date, a timestamp or a host position (null: now). Held rows must be asked again by the caller. */
    setAsOf(v) { asOf = v || null; cursors.clear(); if (schemaP) { schemaP = null; return self.schema().then(() => undefined); } return Promise.resolve(); },
    /** The names of the columns this reader may not see (the schema's masked ones). */
    restrictedColumns() { return schemaP ? schemaP.then((s) => (s.columns || []).filter((c) => c.masked).map((c) => c.name)) : self.schema().then(() => self.restrictedColumns()); },
    /** One page of the query document as the host answers it (rows as objects, version, total, next, notices, historical). */
    page(query) {
      if (asOf && !(query && query.asOf)) { query = Object.assign({}, query, { asOf: asOf }); }
      return rowsOf(query).then((p) => {
        notices = normalizeNotices((Array.isArray(p.notices) ? p.notices : []).map((n) => (n && Object.assign({}, n, { tone: n.tone === 'muted' ? 'info' : n.tone === 'ok' ? 'good' : n.tone }))));
        historical = !!p.historical;
        if (p.version) { version = p.version; }
        if (o.onNotices) { o.onNotices(notices.slice()); }
        return { rows: rdpRows(p), version: p.version || null, total: typeof p.total === 'number' ? p.total : null, next: p.next || null, notices: notices.slice(), historical: historical, totals: p.totals || null };
      });
    },
    /** Every row the request matches: sort, filter and one level of grouping pushed down; the answer {rows, rowCount, notices, historical}. */
    getRows(req) {
      req = rowRequest(req);
      return self.schema().then((s) => {
        const names = new Set((s.columns || []).map((c) => c.name)), can = s.can || [];
        const masked = new Set((s.columns || []).filter((c) => c.masked).map((c) => c.name));
        const refuse = (what, ids) => {
          const hit = ids.filter((id) => masked.has(id));
          if (!hit.length) { return; }
          const words = (what === 'sort' ? 'Cannot sort by ' : what === 'filter' ? 'Cannot filter on ' : 'Cannot group by ') + hit.join(', ') + ': the column is restricted for you.';
          if (o.onRefused) { o.onRefused(words); }
          throw new RdpError(403, { code: 'rdp.forbidden', message: words, column: hit[0], operation: what });
        };
        refuse('sort', req.sortModel.map((x) => x.colId));
        refuse('filter', Object.keys(req.filterModel).filter((k) => req.filterModel[k]));
        refuse('group', req.rowGroupCols);
        const need = (cap, why) => { if (!can.includes(cap)) { throw new RdpError(0, { code: 'rdp.query.unsupported', message: 'This table cannot ' + why + '.', operation: cap }); } };
        if (req.sortModel.length) { need('sort', 'sort'); }
        const kinds = {};
        (s.columns || []).forEach((c) => { kinds[c.name] = /^(int|integer|decimal|number|float|double|long)/.test(c.type) ? 'number' : /^(date|timestamp)/.test(c.type) ? 'date' : c.type === 'list' ? 'list' : 'text'; });
        const quickColumns = (s.columns || []).filter((c) => c.type === 'string' && !c.masked).map((c) => c.name);
        let filter = toRdpFilter(req.filterModel, { quickFilter: req.quickFilter, quickColumns: quickColumns, kinds: kinds });
        if (filter) { need('filter', 'filter'); }
        const q = Object.assign({}, o.query);
        const level = req.groupKeys.length;
        const grouped = req.rowGroupCols.length > level;
        if (req.rowGroupCols.length && level) {
          const eq = req.groupKeys.map((k, i) => op('==', col(req.rowGroupCols[i]), lit(k)));
          filter = filter ? op('&&', filter, ...eq) : all(eq);
        }
        if (filter) { q.filter = q.filter ? op('&&', q.filter, filter) : filter; }
        if (req.sortModel.length) { q.sort = toRdpSort(req.sortModel); }
        if (asOf) { q.asOf = asOf; }
        if (grouped) {
          need('group', 'group');
          const g = req.rowGroupCols[level];
          q.group = { by: [g], values: [{ name: 'childCount', agg: 'count' }].concat(req.valueCols.filter((v) => AGG[v.aggFunc || 'sum']).map((v) => ({ name: v.colId, agg: AGG[v.aggFunc || 'sum'], col: v.colId }))) };
          delete q.sort;
          if (req.sortModel.length) { q.sort = toRdpSort(req.sortModel.filter((x) => x.colId === g || req.valueCols.some((v) => v.colId === x.colId))); if (!q.sort.length) { delete q.sort; } }
          return self.page(q).then((p) => ({ rows: p.rows.slice(req.startRow, req.endRow), rowCount: p.rows.length, notices: p.notices, historical: p.historical }));
        }
        q.limit = Math.max(1, req.endRow - req.startRow);
        const key = JSON.stringify([q.filter, q.sort, q.asOf, q.columns]);
        if (can.includes('offset')) {
          q.offset = req.startRow;
          return self.page(q).then((p) => ({ rows: p.rows, rowCount: p.total !== null ? p.total : (p.next ? undefined : req.startRow + p.rows.length), notices: p.notices, historical: p.historical }));
        }
        // no offset: walk the cursors; the cursor that starts a window is kept for the next ask of the same query
        if (state.cursorKey !== key) { cursors.clear(); state.cursorKey = key; }
        let from = 0;
        cursors.forEach((c, at) => { if (at <= req.startRow && at >= from) { from = at; } });
        const walk = (at, cursor) => {
          const doc = Object.assign({}, q, { limit: Math.max(q.limit, 1) });
          if (cursor) { doc.cursor = cursor; }
          return self.page(doc).then((p) => {
            const next = at + p.rows.length;
            if (p.next) { cursors.set(next, p.next); }
            if (next <= req.startRow && p.next) { return walk(next, p.next); }
            const rows = p.rows.slice(Math.max(0, req.startRow - at));
            return { rows: rows, rowCount: p.total !== null ? p.total : (p.next ? undefined : next), notices: p.notices, historical: p.historical };
          });
        };
        return walk(from, from ? cursors.get(from) : null);
      });
    },
    /**
     * Follows the table's keyed patches after the version of the last answer. fn receives {type: 'patch', add, update, remove, version}
     * in order of seq, {type: 'resync', reason} on a gap, another epoch, a seq jump or a stream that cannot replay (the caller reads the rows
     * again), and {type: 'error', error}. A historical read is not followed. Returns the function that stops.
     */
    subscribe(fn) {
      if (asOf || historical) { fn({ type: 'error', error: new RdpError(422, { code: 'rdp.asof.live', message: 'A historical read has no live changes.' }) }); return () => {}; }
      let stopped = false, last = null, stopHook = () => {};
      self.schema().then((s) => {
        if (stopped) { return; }
        if (!(s.can || []).includes('changes')) { fn({ type: 'error', error: new RdpError(0, { code: 'rdp.query.unsupported', message: 'This table has no live changes.', operation: 'changes' }) }); return; }
        last = version || s.version || { epoch: '', seq: 0 };
        const resync = (reason) => { if (!stopped) { stopped = true; stopHook(); fn({ type: 'resync', reason: reason }); } };
        const handle = (fr) => {
          if (fr.t === 'gap') { resync('gap'); return; }
          if (fr.t !== 'msg') { return; }
          if (fr.epoch !== last.epoch) { resync('another epoch'); return; }
          if (fr.seq <= last.seq) { return; }
          if ((fr.first || fr.seq) !== last.seq + 1) { resync('missed changes'); return; }
          last = { epoch: fr.epoch, seq: fr.seq };
          const d = fr.data || {};
          if (Array.isArray(d.reset)) { resync('reset'); return; }
          fn({ type: 'patch', add: d.add || [], update: d.update || [], remove: d.remove || [], total: d.total, version: last });
        };
        const opts = { fetch: f, base: base, headers: o.headers, table: o.table, after: last, filter: o.filter, everyMs: o.everyMs, window: o.window, bridge: bridge, subscribe: o.subscribe,
          onFrame: (fr) => { if (fr.t === 'subd') { subId = fr.sub; return; } handle(fr); },
          onError: (e) => { if (!stopped) { fn({ type: 'error', error: e }); } },
          onEnd: () => { if (!stopped) { resync('the stream ended'); } } };
        const stopFollow = rdpFollow(opts);
        stopHook = () => { stopFollow(); };
      }, (e) => { if (!stopped) { fn({ type: 'error', error: e }); } });
      return () => { stopped = true; subId = null; stopHook(); };
    },
    /** Moves the window of a windowed stream (the keys the page shows now, whether it starts at the table's top); after the stream's `subd` frame. */
    setWindow(keys, top) {
      if (!subId) { return Promise.resolve(); }
      if (bridge) { return bridge.window(subId, keys, top); }
      return f(base + '/changes/' + encodeURIComponent(subId) + '/window', { method: 'POST', credentials: 'same-origin', headers: Object.assign({ Accept: 'application/json', 'Content-Type': 'application/json' }, o.headers), body: JSON.stringify({ keys: keys || [], top: !!top }) })
        .then((r) => (r.status === 200 || r.status === 204 ? undefined : failed(r)));
    },
    /**
     * A change to a live table: {key, basedOn, set, reason?, op?, id?} (an id is made). Resolves to {change, state, message, version?}
     * (applied, queued, held, refused); a refusal rejects with an RdpError (rdp.write.forbidden, .conflict, .invalid, .unsupported). A
     * historical read is never written to.
     */
    write(change) {
      if (asOf || historical) { return Promise.reject(new RdpError(0, { code: 'rdp.write.forbidden', message: 'A historical read cannot be changed.' })); }
      const body = Object.assign({ op: 'update' }, change || {});
      if (!body.id) { body.id = ulid(); }
      const token = typeof o.csrf === 'function' ? o.csrf() : o.csrf;
      const oo = Object.assign({}, o, { headers: Object.assign({}, o.headers, token ? { 'X-Rachana-CSRF': token } : {}) });
      if (bridge) { return bridge.write(o.table, body); }
      return f(base + '/tables/' + table + '/write', { method: 'POST', credentials: 'same-origin', headers: Object.assign({ Accept: 'application/json', 'Content-Type': 'application/json' }, oo.headers), body: JSON.stringify(body) })
        .then((r) => r.text().then((t) => { const doc = t ? JSON.parse(t) : null; if (r.status !== 200) { throw new RdpError(r.status, doc && doc.error); } return doc; }));
    }
  };
  return self;
}

/**
 * Whether a source is a Data Protocol source (it answers schema and notices).
 * @param {*} s
 * @returns {boolean}
 */
export function isRdpSource(s) { return !!s && typeof s.baseDocument === 'function' && typeof s.notices === 'function'; }
