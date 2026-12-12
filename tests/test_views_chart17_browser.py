#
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
"""The chart types and keys of contract 1.7 (Rachana SPEC 2.15.8) in a real browser: a ViewModel chart panel of type combo, funnel, box and calendar, and a bar that
carries split, highlight, toneBy and selected, is drawn by the real engine through the report part (the one option builder). The series the engine holds are the
dataset's own figures (never added up in the browser), each type draws a canvas of a real height, and the keys do what they say: small multiples, the highlighted
part over the faded whole, the server's colour of a mark, the fade of what is not selected."""
import pytest

from test_views_browser import frame
from test_views_datasets_browser import DRAWN, PROVENANCE, run_with

pytestmark = pytest.mark.spread

FIELDS = [{"name": "month", "type": "string"}, {"name": "revenue", "type": "number"}, {"name": "margin", "type": "number", "fmt": "pct"},
          {"name": "lo", "type": "number"}, {"name": "q1", "type": "number"}, {"name": "med", "type": "number"}, {"name": "q3", "type": "number"}, {"name": "hi", "type": "number"},
          {"name": "part", "type": "number"}, {"name": "tone", "type": "string"}, {"name": "pick", "type": "boolean"}, {"name": "region", "type": "string"}]
MONTHS = [["2026-01", 120, 0.31, 80, 95, 118, 140, 170, 40, "pos", True, "EU"], ["2026-02", 135, 0.28, 90, 100, 130, 150, 180, 55, "warn", False, "EU"],
          ["2026-03", 98, 0.35, 70, 80, 96, 120, 150, 20, "bad", False, "US"], ["2026-04", 110, 0.3, 75, 90, 108, 130, 160, 30, "pos", False, "US"]]
STAGES = [["Visit", 1000], ["Sign-up", 420], ["Trial", 180], ["Paid", 60]]
DAYS = [["2026-01-12", 3], ["2026-01-13", 8], ["2026-01-14", 1], ["2026-01-20", 5]]


def chart(pid, ds, **data):
    return {"id": pid, "kind": "chart", "title": pid, "span": 6, "height": 9, "inferred": False, "empty": False, "data": dict(dataset=ds, **data)}


def vm():
    panels = [
        chart("cmb", "months", type="combo", x="month", y=[{"field": "revenue"}], secondary=[{"field": "margin", "fmt": "pct"}]),
        chart("fun", "stages", type="funnel", x="stage", y=[{"field": "n"}]),
        chart("bx", "months", type="box", x="month", y=[{"field": f} for f in ("lo", "q1", "med", "q3", "hi")]),
        chart("cal", "days", type="calendar", x="day", y=[{"field": "cnt"}]),
        chart("keys", "months", type="bar", x="month", y=[{"field": "revenue"}], highlight="part", toneBy="tone", selected="pick"),
        chart("many", "months", type="bar", x="month", y=[{"field": "revenue"}], split="region"),
    ]
    ds = {"months": {"fields": FIELDS, "values": MONTHS},
          "stages": {"fields": [{"name": "stage", "type": "string"}, {"name": "n", "type": "number"}], "values": STAGES},
          "days": {"fields": [{"name": "day", "type": "date"}, {"name": "cnt", "type": "number"}], "values": DAYS}}
    return {"contract": "1.7", "ref": {"kind": "desk", "id": "ALL"}, "title": {"pill": "Desk", "id": "ALL", "with": None}, "strip": [], "panels": panels, "keys": [],
            "provenance": PROVENANCE, "timings": {}, "datasets": ds}


def values(series):
    return [d["value"] if isinstance(d, dict) and "value" in d else d for d in series]


def test_the_new_types_and_keys_draw_the_datasets_own_figures(browsers):
    async def body(pg):
        ids = ["cmb", "fun", "bx", "cal", "keys", "many"]
        await pg.evaluate("(v) => window.__harness.paint(v)", vm())
        await pg.wait_for_function(DRAWN, arg=ids, timeout=60000)
        await frame(pg)
        got = await pg.evaluate("""(ids) => ids.map((id) => {
          const root = window.__harness.handle.panel(id).body, box = root.querySelector('.dv-report-chart'), c = window.echarts.getInstanceByDom(box), o = c.getOption();
          return { id, h: box.getBoundingClientRect().height, canvas: box.querySelectorAll('canvas').length, type: root.querySelector('[data-type]').dataset.type,
                   series: o.series.map((s) => [s.name || '', s.type, s.yAxisIndex || 0, (s.data || []).map((d) => (d && typeof d === 'object' && 'value' in d ? d.value : d)),
                                                (s.data || []).map((d) => (d && d.itemStyle ? d.itemStyle.opacity : null)), (s.data || []).map((d) => (d && d.itemStyle ? d.itemStyle.color || null : null))]),
                   axes: [].concat(o.yAxis || []).length, cal: o.calendar ? [].concat(o.calendar)[0].range : null, grids: [].concat(o.grid || []).length };
        })""", ids)
        by = {g["id"]: g for g in got}
        assert all(g["h"] >= 100 and g["canvas"] > 0 for g in got), [(g["id"], g["h"], g["canvas"]) for g in got]
        assert [by[i]["type"] for i in ids] == ["combo", "funnel", "box", "calendar", "bar", "bar"]
        cmb = by["cmb"]
        assert [s[1] for s in cmb["series"]] == ["bar", "line"] and [s[2] for s in cmb["series"]] == [0, 1] and cmb["axes"] == 2
        assert cmb["series"][0][3] == [120, 135, 98, 110] and cmb["series"][1][3] == [0.31, 0.28, 0.35, 0.3]
        assert by["fun"]["series"][0][1] == "funnel" and [d for d in by["fun"]["series"][0][3]] == [1000, 420, 180, 60]
        assert by["bx"]["series"][0][1] == "boxplot" and by["bx"]["series"][0][3][0] == [80, 95, 118, 140, 170]
        assert by["cal"]["cal"] == ["2026-01-12", "2026-01-20"] and by["cal"]["series"][0][3][1] == ["2026-01-13", 8]
        keys = {s[0]: s for s in by["keys"]["series"]}
        assert keys["revenue"][3] == [120, 135, 98, 110]
        assert keys["revenue"][4] == [0.35, 0.35, 0.35, 0.35]                  # the whole fades under the highlighted part (and the selection)
        assert keys["__highlight"][3] == [40, 55, 20, 30]
        assert by["many"]["grids"] == 2 and len(by["many"]["series"]) == 2     # one small chart per region, the figures of each
        await pg.evaluate("window.__harness.handle.dispose()")
    run_with(browsers, body)


def test_tone_and_selected_colour_and_fade_the_marks(browsers):
    async def body(pg):
        v = vm()
        v["panels"] = [chart("t", "months", type="bar", x="month", y=[{"field": "revenue"}], toneBy="tone", selected="pick")]
        await pg.evaluate("(v) => window.__harness.paint(v)", v)
        await pg.wait_for_function(DRAWN, arg=["t"], timeout=60000)
        await frame(pg)
        got = await pg.evaluate("""() => { const box = window.__harness.handle.panel('t').body.querySelector('.dv-report-chart'), s = window.echarts.getInstanceByDom(box).getOption().series[0];
          return { colours: s.data.map((d) => d.itemStyle.color), opacity: s.data.map((d) => d.itemStyle.opacity) }; }""")
        assert got["opacity"] == [1, 0.35, 0.35, 0.35]                          # the selected mark stays, the rest fade
        assert got["colours"][0] == got["colours"][3] and got["colours"][0] != got["colours"][1] != got["colours"][2]   # pos, warn, bad: the theme's colour of each word
        await pg.evaluate("window.__harness.handle.dispose()")
    run_with(browsers, body)


def test_histogram_scatter_and_a_heatmap_without_by_draw_through_the_one_builder(browsers):
    """The folded second builder: the three types the report part took over are drawn by the real engine from the dataset's own rows."""
    async def body(pg):
        v = vm()
        v["datasets"]["pts"] = {"fields": [{"name": "k", "type": "number"}, {"name": "m", "type": "number"}, {"name": "g", "type": "string"}],
                                "values": [[1, 5, "A"], [2, 6, "B"], [3, 7, "A"], [4, 9, "B"], [5, 2, "A"], [6, 4, "B"]]}
        v["panels"] = [chart("hist", "pts", type="histogram", y=[{"field": "m"}], bins=4),
                       chart("sc", "pts", type="scatter", x="k", y=[{"field": "m"}], by="g"),
                       chart("hm", "months", type="heatmap", x="month", y=[{"field": "revenue"}])]
        ids = ["hist", "sc", "hm"]
        await pg.evaluate("(v) => window.__harness.paint(v)", v)
        await pg.wait_for_function(DRAWN, arg=ids, timeout=60000)
        await frame(pg)
        got = await pg.evaluate("""(ids) => ids.map((id) => {
          const root = window.__harness.handle.panel(id).body, box = root.querySelector('.dv-report-chart'), o = window.echarts.getInstanceByDom(box).getOption();
          return { id, h: box.getBoundingClientRect().height, canvas: box.querySelectorAll('canvas').length, type: o.series.map((s) => s.type),
                   data: o.series.map((s) => (s.data || []).map((d) => (d && typeof d === 'object' && 'value' in d ? d.value : d))), names: o.series.map((s) => s.name || '') };
        })""", ids)
        by = {g["id"]: g for g in got}
        assert all(g["h"] >= 100 and g["canvas"] > 0 for g in got), [(g["id"], g["h"], g["canvas"]) for g in got]
        assert by["hist"]["type"] == ["bar"] and sum(by["hist"]["data"][0]) == 6 and len(by["hist"]["data"][0]) == 4
        assert by["sc"]["type"] == ["scatter", "scatter"] and by["sc"]["names"] == ["A", "B"] and by["sc"]["data"][0] == [[1, 5], [3, 7], [5, 2]]
        assert by["hm"]["type"] == ["heatmap"] and [d[2] for d in by["hm"]["data"][0]] == [120, 135, 98, 110]
        await pg.evaluate("window.__harness.handle.dispose()")
    run_with(browsers, body)
