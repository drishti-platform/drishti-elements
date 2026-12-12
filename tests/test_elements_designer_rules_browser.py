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
"""The rules editor of the Format pane in a real browser under the strict CSP, on tests/support/drishti_designer-rules.html (the designer's Inspector over a family
shaped like Rachana's; the editor is the lazy part drishti-designer-rules, loaded by name the first time the field is drawn):

* every kind of rule added, and the JSON the key holds checked key for key (a rule, a colour scale, icons, a colour per value); the short form as rows (only for a Sutra that has them);
* a rule edited with the keyboard alone (a comparison chosen, numbers typed, Add a rule with Enter), moved with the buttons and with Alt+Arrow, removed with the
  focus kept in the list; the last rule gone removes the key;
* what is wrong with a rule in words under it; a document's list shown as it is (an unknown kind kept, nothing dropped); a read-only pane;
* a phone's width (390 px): nothing scrolls sideways and the controls are finger-sized;
* the three themes of the brief (Parchment, Simple, Simple Dark): the card's text, its words of a problem and its controls keep a readable contrast."""
import json
from pathlib import Path
from urllib.parse import quote

import pytest

pytestmark = pytest.mark.spread

STATIC = Path(__file__).resolve().parents[1]
ORIGIN = "http://render.test"
PAGE = "/tests/support/drishti_designer-rules.html"
HEADERS = {"content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:"}
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "application/javascript", ".json": "application/json"}
CSP_JS = "window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));"
THREE = {"light": "Parchment", "simple": "Simple", "simple-dark": "Simple Dark"}
R = '[data-rules="rules"]'
S = '[data-rules="conditional"]'


def router():
    async def route(r):
        path = r.request.url[len(ORIGIN):].split("?")[0].split("#")[0]
        f = STATIC / path[1:] if path.startswith("/") else None
        if f and f.is_file():
            headers = {"content-type": TYPES.get(f.suffix, "application/octet-stream")}
            if f.suffix == ".html":
                headers.update(HEADERS)
            return await r.fulfill(status=200, body=f.read_bytes(), headers=headers)
        return await r.fulfill(status=404, body="")
    return route


def run(browsers, body, width=1000, height=900, query=""):
    async def go():
        async with browsers.page(width, height, route=router()) as pg:
            await pg.add_init_script(CSP_JS)
            await pg.goto(ORIGIN + PAGE + query)
            await pg.wait_for_function("() => window.__harness && window.__harness.ready", timeout=30000)
            assert await pg.evaluate("window.__harness.error || null") is None
            await pg.wait_for_selector(R, timeout=15000)                      # the lazy part is in and drawn
            await body(pg)
            assert pg.errors == [], pg.errors
            assert await pg.evaluate("window.__csp") == []
    browsers.run(go(), timeout=120)


def with_format(fmt):
    return "?format=" + quote(json.dumps(fmt, separators=(",", ":")))


async def fmt(pg):
    return await pg.evaluate("JSON.parse(JSON.stringify(window.__harness.format))")


async def key(pg):
    return await pg.evaluate("document.activeElement.dataset.rk || null")


async def type_in(pg, sel, text):
    """A number or a name written the way a person does: typed, then Enter."""
    await pg.fill(sel, text)
    await pg.press(sel, "Enter")


async def add(pg, kind):
    await pg.select_option(R + " [data-add-rule-kind]", kind)
    await pg.click(R + " [data-add-rule]")


def test_every_kind_is_added_and_written_as_the_key_holds_it(browsers):
    async def body(pg):
        for kind in ("rule", "gradient", "icons", "values"):
            await add(pg, kind)
        assert (await fmt(pg))["rules"] == [
            {"type": "rule", "apply": "MTM", "op": "lt", "value": 0, "colour": "#b3261e"},
            {"type": "gradient", "apply": "MTM", "min": "#b3261e", "mid": "#ffffff", "max": "#1b873f"},
            {"type": "icons", "apply": "MTM", "icons": "arrows", "thresholds": [0, 1000000]},
            {"type": "values", "apply": "DESK", "colours": {}}]
        assert await pg.locator(R + " [data-rule]").count() == 4
        assert await pg.evaluate("window.__harness.changes.every((c) => c.key === 'rules')")
        assert await pg.locator(S).count() == 0, "no short form in a Sutra that has none"
    run(browsers, body)


def test_a_rule_is_edited_with_the_keyboard_alone(browsers):
    async def body(pg):
        await pg.select_option(R + " [data-add-rule-kind]", "rule")
        await pg.focus(R + " [data-add-rule]")
        await pg.keyboard.press("Enter")                    # Add a rule: the focus goes to the new rule's first field
        assert await key(pg) == "0.type"
        await pg.select_option(R + ' [data-rule="0"] [data-rule-field=op]', "between")
        assert await key(pg) == "0.op"                      # the card drew again, the focus stayed on the choice
        assert await pg.locator(R + ' [data-rule="0"] [data-rule-field=to]').count() == 1
        await type_in(pg, R + ' [data-rule="0"] [data-rule-field=value]', "5")
        await pg.keyboard.press("Tab")                      # written on leaving; the focus goes on to the next field, not back
        assert await key(pg) == "0.to"
        await pg.keyboard.type("9")
        await pg.keyboard.press("Enter")
        r = (await fmt(pg))["rules"][0]
        assert (r["op"], r["value"], r["to"]) == ("between", 5, 9)
        await pg.select_option(R + ' [data-rule="0"] [data-rule-field=op]', "gt")
        assert "to" not in (await fmt(pg))["rules"][0]       # a comparison of one value takes `to` away
        await pg.fill(R + ' [data-rule="0"] [data-rule-field=background]', "#112233")
        await pg.click(R + ' [data-rule="0"] [data-rk="0.colour-none"]')
        r = (await fmt(pg))["rules"][0]
        assert r["background"] == "#112233" and "colour" not in r, r
    run(browsers, body)


def test_a_colour_scale_gets_a_middle_colour_and_icons_their_numbers(browsers):
    async def body(pg):
        await add(pg, "gradient")
        await pg.uncheck(R + ' [data-rule-field=three]')
        g = (await fmt(pg))["rules"][0]
        assert "mid" not in g and g["min"] == "#b3261e"
        await pg.check(R + ' [data-rule-field=three]')
        assert (await fmt(pg))["rules"][0]["mid"] == "#ffffff"
        await type_in(pg, R + ' [data-rule-field=minValue]', "-5")
        await type_in(pg, R + ' [data-rule-field=maxValue]', "20")
        await pg.select_option(R + ' [data-rule-field=target]', "font")
        g = (await fmt(pg))["rules"][0]
        assert (g["minValue"], g["maxValue"], g["target"]) == (-5, 20, "font")
        await add(pg, "icons")
        await pg.select_option(R + ' [data-rule="1"] [data-rule-field=icons]', "traffic")
        await type_in(pg, R + ' [data-rule="1"] [data-rule-field=t1]', "10")
        await type_in(pg, R + ' [data-rule="1"] [data-rule-field=t2]', "")
        await pg.check(R + ' [data-rule="1"] [data-rule-field=reverse]')
        i = (await fmt(pg))["rules"][1]
        assert (i["icons"], i["thresholds"], i["reverse"]) == ("traffic", [10], True)
        await type_in(pg, R + ' [data-rule="1"] [data-rule-field=t2]', "50")
        assert (await fmt(pg))["rules"][1]["thresholds"] == [10, 50]
    run(browsers, body)


def test_a_colour_per_value_is_added_changed_and_removed(browsers):
    async def body(pg):
        await add(pg, "values")
        await pg.fill(R + ' [data-rk="0.vnew"]', "Rates")
        await pg.keyboard.press("Enter")
        assert (await fmt(pg))["rules"][0]["colours"] == {"Rates": "#1565c0"}
        assert await key(pg) == "0.vnew"
        await pg.fill(R + ' [data-rule-colour-of="Rates"] input[type=color]', "#aa0000")
        await pg.fill(R + ' [data-rk="0.vnew"]', "FX")
        await pg.click(R + " [data-rule-value-add]")
        assert (await fmt(pg))["rules"][0]["colours"] == {"Rates": "#aa0000", "FX": "#1565c0"}
        await pg.select_option(R + ' [data-rule-field=target]', "background")
        await pg.click(R + ' [aria-label="Remove the colour of Rates"]')
        r = (await fmt(pg))["rules"][0]
        assert r["colours"] == {"FX": "#1565c0"} and r["target"] == "background"
    run(browsers, body)


def test_rules_are_moved_and_removed_and_the_last_one_takes_the_key_away(browsers):
    async def body(pg):
        await add(pg, "rule")
        await add(pg, "gradient")
        await add(pg, "icons")
        order = lambda: pg.evaluate("window.__harness.format.rules.map((r) => r.type)")
        await pg.click(R + ' [data-rk="2.up"]')
        assert await order() == ["rule", "icons", "gradient"]
        assert await key(pg) in ("1.up", "1.down")           # the focus stays on a move button of the rule that moved
        await pg.focus(R + ' [data-rule="1"] [data-rule-field=apply]')
        await pg.keyboard.press("Alt+ArrowUp")
        assert await order() == ["icons", "rule", "gradient"]
        await pg.focus(R + ' [data-rule="0"] [data-rule-field=apply]')
        await pg.keyboard.press("Alt+ArrowDown")
        assert await order() == ["rule", "icons", "gradient"]
        assert await pg.locator(R + ' [data-rk="0.up"]').is_disabled() and await pg.locator(R + ' [data-rk="2.down"]').is_disabled()
        await pg.click(R + ' [data-rk="1.remove"]')
        assert await order() == ["rule", "gradient"]
        assert await key(pg) == "1.remove"                    # the focus stays in the list, on the rule that took its place
        await pg.click(R + ' [data-rk="1.remove"]')
        await pg.click(R + ' [data-rk="0.remove"]')
        assert "rules" not in await fmt(pg), "an empty list removes the key"
        assert await key(pg) == "add-kind"
        assert await pg.locator(R + " .dr-empty").count() == 1
    run(browsers, body)


SHORT = {"legacyConditional": [{"measure": "MTM", "op": "lt", "value": 0, "colour": "#b3261e"}, {"measure": "MTM", "op": "lt", "value": 0, "colour": "#b3261e"}]}


def test_the_short_form_is_rows_of_a_measure_a_comparison_a_value_and_a_colour(browsers):
    async def body(pg):
        assert await pg.locator(S + " [data-add-rule], " + S + " [data-add-rule-kind]").count() == 0, "one way to add a rule: not here"
        assert "2.1" not in await pg.locator("body").inner_text()
        await pg.click(S + ' [data-rk="1.toggle"]')
        await pg.select_option(S + ' [data-rule="1"] [data-rule-field=measure]', "Notional")
        await pg.select_option(S + ' [data-rule="1"] [data-rule-field=op]', "ge")
        await type_in(pg, S + ' [data-rule="1"] [data-rule-field=value]', "250.5")
        await pg.fill(S + ' [data-rule="1"] [data-rule-field=colour]', "#00aa00")
        assert (await fmt(pg))["legacyConditional"][1] == {"measure": "Notional", "op": "ge", "value": 250.5, "colour": "#00aa00"}
        assert "between" not in await pg.locator(S + ' [data-rule="1"] [data-rule-field=op] option').all_text_contents()
        await pg.click(S + ' [data-rk="0.remove"]')
        assert len((await fmt(pg))["legacyConditional"]) == 1
    run(browsers, body, query=with_format(SHORT))


def test_cards_are_collapsed_and_only_the_edited_or_added_one_is_open(browsers):
    start = {"rules": [{"type": "rule", "apply": "MTM", "op": "lt", "value": 1, "colour": "#b3261e"}, {"type": "icons", "apply": "Notional", "icons": "flags", "thresholds": [1]}]}

    async def body(pg):
        tog = lambda i: R + f' [data-rk="{i}.toggle"]'
        state = lambda: pg.evaluate("Array.from(document.querySelectorAll('[data-rules=rules] [data-rule]')).map((c) => [c.querySelector('.dr-toggle').getAttribute('aria-expanded'), c.querySelector('.dr-fields').hidden])")
        assert await state() == [["false", True], ["false", True]], "a document's rules open collapsed"
        for i in (0, 1):                                     # header, summary and preview stay
            assert await pg.locator(R + f' [data-rule="{i}"] .dr-title-words').is_visible() and await pg.locator(R + f' [data-rule="{i}"] .dr-preview').is_visible()
        assert await pg.locator(R + ' [data-rule="0"] [data-rule-field=value]').is_hidden()
        await pg.focus(tog(0))
        await pg.keyboard.press("Enter")                     # the keyboard opens it; aria-expanded says so
        assert await state() == [["true", False], ["false", True]]
        await pg.click(tog(1))
        assert await state() == [["false", True], ["true", False]], "opening another closes the first"
        await pg.click(tog(1))
        assert await state() == [["false", True], ["false", True]]
        await add(pg, "gradient")                            # one just added is open, the rest closed
        assert await state() == [["false", True], ["false", True], ["true", False]]
        assert await key(pg) == "2.type"
        await pg.evaluate("window.__harness.inspector.show(['p1'])")    # the host draws the pane again after a change (Rachana Studio does)
        await pg.wait_for_selector(R)
        assert await state() == [["false", True], ["false", True], ["true", False]], "the open card stays open"
        assert await pg.evaluate("document.querySelector('[data-rk=\"2.toggle\"]').getAttribute('aria-controls') === document.querySelector('[data-rule=\"2\"] .dr-fields').id")
    run(browsers, body, query=with_format(start))


def test_the_chip_text_of_a_colour_per_value_reads_on_its_fill(browsers):
    start = {"rules": [{"type": "values", "apply": "DESK", "target": "background", "colours": {"Rates": "#ffd54f", "FX": "#1565c0", "Cash": "#ffffff", "Eq": "#000000"}}]}

    async def body(pg):
        got = await pg.evaluate("""() => {
          const rgb = (s) => s.match(/[\\d.]+/g).map(Number).slice(0, 3);
          const lum = (c) => { const f = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
          return Array.from(document.querySelectorAll('.dr-sample')).map((s) => { const cs = getComputedStyle(s), a = lum(rgb(cs.color)), b = lum(rgb(cs.backgroundColor)); return [s.textContent, (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)]; });
        }""")
        assert [g[0] for g in got] == ["Rates", "FX", "Cash", "Eq"] and min(g[1] for g in got) >= 4.5, got
    for theme in ("light", "simple-dark"):
        run(browsers, body, query="?theme=" + theme + "&" + with_format(start)[1:])


def test_no_measures_offered_a_name_is_typed(browsers):
    async def body(pg):
        await add(pg, "rule")
        assert await pg.locator(R + " input[data-rule-field=apply]").count() == 1
        await type_in(pg, R + " input[data-rule-field=apply]", "PV01")
        assert (await fmt(pg))["rules"][0]["apply"] == "PV01"
    run(browsers, body, query="?bare=1")


def test_what_is_wrong_is_said_in_words_under_the_rule(browsers):
    async def body(pg):
        await add(pg, "rule")
        assert await pg.locator(R + " .dr-problem").is_hidden()
        await type_in(pg, R + ' [data-rule="0"] [data-rule-field=value]', "")
        text = await pg.locator(R + ' [data-rule="0"] .dr-problem').inner_text()
        assert "value to compare with" in text
        assert (await pg.evaluate("document.querySelector('[data-rule=\"0\"]').getAttribute('aria-label')")).startswith("Rule 1, MTM")
        await type_in(pg, R + ' [data-rule="0"] [data-rule-field=value]', "3")
        assert await pg.locator(R + ' [data-rule="0"] .dr-problem').is_hidden()
    run(browsers, body)


def test_a_document_list_is_shown_as_it_is_and_an_unknown_kind_is_kept(browsers):
    start = {"rules": [{"type": "icons", "apply": "Notional", "icons": "flags", "thresholds": [1], "fancy": True}, {"type": "sparkle", "apply": "MTM"},
                       {"type": "values", "apply": "CCY", "colours": {"USD": "#112233"}, "target": "background"}]}

    async def body(pg):
        assert await pg.locator(R + " [data-rule]").count() == 3
        assert "not one the editor knows" in await pg.locator(R + ' [data-rule="1"] .dr-problem').inner_text()
        assert await pg.locator(R + ' [data-rule="1"] input, ' + R + ' [data-rule="1"] select').count() == 0 and await pg.locator(R + ' [data-rk="1.toggle"]').is_disabled()
        await pg.click(R + ' [data-rk="0.toggle"]')
        await type_in(pg, R + ' [data-rule="0"] [data-rule-field=t1]', "2")
        got = (await fmt(pg))["rules"]
        assert got[0] == {"type": "icons", "apply": "Notional", "icons": "flags", "thresholds": [2], "fancy": True}, "a key the editor does not know is kept"
        assert got[1] == {"type": "sparkle", "apply": "MTM"} and got[2] == start["rules"][2]
    run(browsers, body, query=with_format(start))


def test_a_read_only_pane_changes_nothing(browsers):
    async def body(pg):
        assert await pg.locator(R + " [data-add-rule]").count() == 0
        assert await pg.locator(R + " [data-rk=\"0.remove\"]").count() == 0
        assert await pg.evaluate("Array.from(document.querySelectorAll('[data-rules] [data-rule-field]')).every((c) => c.disabled)")
    run(browsers, body, query="?ro=1&" + with_format({"rules": [{"type": "rule", "apply": "MTM", "op": "lt", "value": 1, "colour": "#b3261e"}]})[1:])


def test_phone_layout_nothing_scrolls_sideways_and_controls_are_finger_sized(browsers):
    async def body(pg):
        for kind in ("rule", "gradient", "icons", "values"):
            await add(pg, kind)
        wide = await pg.evaluate("Array.from(document.querySelectorAll('body *')).filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).map((e) => e.tagName + '.' + e.className).slice(0, 8)")
        assert await pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), wide
        small = await pg.evaluate("Array.from(document.querySelectorAll('[data-rules] select, [data-rules] button, [data-rules] input[type=number], [data-rules] input[type=color]')).filter((c) => c.getBoundingClientRect().height > 0 && c.getBoundingClientRect().height < 40).length")
        assert small == 0
        assert await pg.evaluate("Array.from(document.querySelectorAll('.dr-card')).every((c) => c.scrollWidth <= c.clientWidth + 1)")
    run(browsers, body, width=390, height=800)


@pytest.mark.parametrize("theme", sorted(THREE))
def test_three_themes_keep_the_card_its_words_and_its_controls_readable(browsers, theme):
    async def body(pg):
        await add(pg, "rule")
        await type_in(pg, R + ' [data-rule-field=value]', "")
        got = await pg.evaluate("""() => {
          const rgb = (s) => s.match(/[\\d.]+/g).map(Number).slice(0, 3);
          const lum = (c) => { const f = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
          const ratio = (a, b) => { const x = lum(rgb(a)), y = lum(rgb(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
          const cs = (sel, prop) => getComputedStyle(document.querySelector(sel))[prop];
          const card = cs('.dr-card', 'backgroundColor');
          return { title: ratio(cs('.dr-title', 'color'), card), label: ratio(cs('.dr-field label', 'color'), card), words: ratio(cs('.dr-title-words', 'color'), card),
            problem: ratio(cs('.dr-problem', 'color'), card), control: ratio(cs('select.dr-control', 'color'), cs('select.dr-control', 'backgroundColor')),
            border: ratio(cs('.dr-card', 'borderTopColor'), cs('body', 'backgroundColor')), theme: document.documentElement.getAttribute('data-theme') };
        }""")
        assert got["theme"] == theme
        assert min(got["title"], got["label"], got["words"], got["problem"], got["control"]) >= 4.5, got
        await pg.focus(R + ' [data-rule-field=value]')
        assert await pg.evaluate("getComputedStyle(document.activeElement).outlineStyle") != "none"
    run(browsers, body, query="?theme=" + theme)
