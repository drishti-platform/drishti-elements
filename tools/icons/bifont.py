#!/usr/bin/env python3
# Drishti Elements
#
# Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>.
# All rights reserved.
#
# PROPRIETARY.
#
# This file is the proprietary property of Ashutosh Sinha.
# Copying, use, modification or distribution of this file, via any medium,
# is not permitted except with the express prior written permission of the
# copyright holder.
#
# See the LICENSE file in the root of this repository.
"""Reads the vendored Bootstrap Icons font (vendor/bootstrap-icons/bootstrap-icons.woff, MIT) with the standard library only (no fontTools, no install):
the WOFF container, the cmap, the glyf outlines. ``names(css)`` gives each icon id's code point from the vendored style sheet; ``svg_path`` writes an
outline as the shortest SVG path data on a 16 by 16 grid (the grid of Bootstrap Icons' own SVG files), two decimals, absolute or relative per command."""
import re
import struct
import zlib


def woff_tables(path):
    b = open(path,'rb').read()
    assert b[:4]==b'wOFF'
    n = struct.unpack('>H', b[12:14])[0]
    t = {}
    for i in range(n):
        tag, off, comp, orig, _ = struct.unpack('>4sIIII', b[44+20*i:64+20*i])
        d = b[off:off+comp]
        if comp != orig: d = zlib.decompress(d)
        t[tag.decode()] = d
    return t
def cmap(d):
    nt = struct.unpack('>H', d[2:4])[0]; res = {}
    for i in range(nt):
        pid, eid, off = struct.unpack('>HHI', d[4+8*i:12+8*i])
        fmt = struct.unpack('>H', d[off:off+2])[0]
        if fmt == 4:
            sc = struct.unpack('>H', d[off+6:off+8])[0]//2
            ends = struct.unpack('>%dH'%sc, d[off+14:off+14+2*sc]); p = off+16+2*sc
            starts = struct.unpack('>%dH'%sc, d[p:p+2*sc]); p += 2*sc
            deltas = struct.unpack('>%dh'%sc, d[p:p+2*sc]); p += 2*sc
            ro_p = p; ros = struct.unpack('>%dH'%sc, d[p:p+2*sc])
            for s in range(sc):
                for c in range(starts[s], ends[s]+1):
                    if c == 0xFFFF: continue
                    if ros[s] == 0: g = (c+deltas[s]) & 0xFFFF
                    else:
                        q = ro_p + 2*s + ros[s] + 2*(c-starts[s]); g = struct.unpack('>H', d[q:q+2])[0]
                        if g: g = (g+deltas[s]) & 0xFFFF
                    if g: res[c] = g
        elif fmt == 12:
            ng = struct.unpack('>I', d[off+12:off+16])[0]
            for k in range(ng):
                s, e, g = struct.unpack('>III', d[off+16+12*k:off+28+12*k])
                for c in range(s, e+1): res[c] = g+c-s
    return res
def glyphs(t):
    upm = struct.unpack('>H', t['head'][18:20])[0]; fmt = struct.unpack('>h', t['head'][50:52])[0]
    ng = struct.unpack('>H', t['maxp'][4:6])[0]
    loca = struct.unpack('>%d%s'%(ng+1, 'I' if fmt else 'H'), t['loca'][:(ng+1)*(4 if fmt else 2)])
    if not fmt: loca = [x*2 for x in loca]
    return upm, loca
def outline(t, loca, gid, depth=0):
    """list of contours; each a list of (x,y,on)"""
    g = t['glyf']; a, b = loca[gid], loca[gid+1]
    if a == b: return []
    d = g[a:b]; nc = struct.unpack('>h', d[:2])[0]
    if nc < 0:
        p = 10; out = []
        while True:
            fl, gi = struct.unpack('>HH', d[p:p+4]); p += 4
            if fl & 1: dx, dy = struct.unpack('>hh', d[p:p+4]); p += 4
            else: dx, dy = struct.unpack('>bb', d[p:p+2]); p += 2
            sx = sy = 1.0
            if fl & 8: sx = sy = struct.unpack('>h', d[p:p+2])[0]/16384; p += 2
            elif fl & 0x40: sx, sy = [v/16384 for v in struct.unpack('>hh', d[p:p+4])]; p += 4
            elif fl & 0x80: raise ValueError('matrix composite')
            for c in outline(t, loca, gi, depth+1): out.append([(x*sx+dx, y*sy+dy, o) for x, y, o in c])
            if not fl & 0x20: break
        return out
    ends = struct.unpack('>%dH'%nc, d[10:10+2*nc]); p = 10+2*nc
    il = struct.unpack('>H', d[p:p+2])[0]; p += 2+il
    npts = ends[-1]+1 if nc else 0; flags = []
    while len(flags) < npts:
        f = d[p]; p += 1; flags.append(f)
        if f & 8:
            r = d[p]; p += 1; flags.extend([f]*r)
    xs = []; v = 0
    for f in flags:
        if f & 2: dv = d[p]; p += 1; v += dv if f & 16 else -dv
        elif not f & 16: v += struct.unpack('>h', d[p:p+2])[0]; p += 2
        xs.append(v)
    ys = []; v = 0
    for f in flags:
        if f & 4: dv = d[p]; p += 1; v += dv if f & 32 else -dv
        elif not f & 32: v += struct.unpack('>h', d[p:p+2])[0]; p += 2
        ys.append(v)
    cs = []; s = 0
    for e in ends:
        cs.append([(xs[i], ys[i], bool(flags[i] & 1)) for i in range(s, e+1)]); s = e+1
    return cs


def _num(v):
    s = ('%.2f' % v).rstrip('0').rstrip('.')
    if s in ('-0', ''):
        s = '0'
    return s[1:] if s.startswith('0.') else ('-' + s[2:] if s.startswith('-0.') else s)


def _join(cmd, vals):
    out = cmd
    prev = ''
    for v in vals:
        t = _num(v)
        if prev and not t.startswith('-') and not (t.startswith('.') and '.' in prev):
            out += ' '
        elif not prev and False:
            pass
        out += t
        prev = t
    return out


def svg_path(contours, upm, size=16.0):
    """Path data of the outline: y flipped onto a size by size grid; per command the shorter of absolute and relative; a contour closes with z."""
    k = size / upm
    q = lambda v: round(v, 2)
    P = lambda x, y: (q(x * k), q(size - y * k))
    out = []
    for c in contours:
        n = len(c)
        if n < 2:
            continue
        i0 = next((i for i in range(n) if c[i][2]), None)
        if i0 is None:
            pts = [((c[0][0] + c[-1][0]) / 2, (c[0][1] + c[-1][1]) / 2, True)] + c
        else:
            pts = c[i0:] + c[:i0]
        start = P(pts[0][0], pts[0][1])
        cur = start
        out.append(_join('M', start) if not out else _join('M', start))
        m = len(pts)
        pts = pts + [pts[0]]
        i = 1
        def put(abs_cmd, rel_cmd, absv, relv):
            a, r = _join(abs_cmd, absv), _join(rel_cmd, relv)
            out.append(r if len(r) < len(a) else a)
        while i <= m:
            x, y, on = pts[i]
            if on:
                p = P(x, y)
                dx, dy = q(p[0] - cur[0]), q(p[1] - cur[1])
                if dx == 0 and dy == 0:
                    pass
                elif dy == 0:
                    put('H', 'h', [p[0]], [dx])
                elif dx == 0:
                    put('V', 'v', [p[1]], [dy])
                else:
                    put('L', 'l', p, [dx, dy])
                cur = p
                i += 1
            else:
                nx, ny, non = pts[i + 1] if i + 1 <= m else pts[0]
                if non:
                    ex, ey, adv = nx, ny, 2
                else:
                    ex, ey, adv = (x + nx) / 2, (y + ny) / 2, 1
                cp, p = P(x, y), P(ex, ey)
                put('Q', 'q', [cp[0], cp[1], p[0], p[1]], [q(cp[0] - cur[0]), q(cp[1] - cur[1]), q(p[0] - cur[0]), q(p[1] - cur[1])])
                cur = p
                i += adv
        out.append('z')
    return ''.join(out)


def names(css):
    """Icon id -> code point, from the vendored style sheet."""
    return {m.group(1): int(m.group(2), 16) for m in re.finditer(r'\.bi-([a-z0-9-]+)::before\s*\{\s*content:\s*"\\([0-9a-f]+)"', css)}
