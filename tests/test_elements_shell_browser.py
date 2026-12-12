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
"""The application shell, the command line, the as-of control and the figure tile drawn in a real browser (drishti-core), on the gallery
page under its strict CSP: the keys move the focus, the tabs and counts carry their words, a past as-of view marks itself, every part is
readable in every theme, and nothing inline is needed."""
import pytest

from test_elements_gallery_browser import run, frames

pytestmark = pytest.mark.spread

MOUNT = """() => {
  const C = Object.assign({}, window.Drishti.elements.visual, window.Drishti.elements.keys, window.Drishti.elements.app), doc = document;
  const keys = C.createKeys();
  const shell = C.appShell(doc, { brand: { text: 'Example', href: '/' },
    commandLine: { mnemonics: [{ word: 'VAR', arg: 'desk', title: 'Open the VaR', go: (a) => { window.__ran = a; } }] },
    asOf: { kind: 'date', min: '2026-11-23', max: '2026-11-27' },
    bar: [{ id: 'alerts', label: 'Alerts', icon: '!', count: 3 }],
    subBar: { title: 'Rates desk', facts: [{ label: 'Trades', value: '12' }], actions: [{ id: 'x', label: 'Export' }] },
    tabs: [{ id: 'a', label: 'Summary', href: '#a' }, { id: 'b', label: 'Risk', href: '#b' }], current: 'b',
    footer: { text: 'Foot', items: [{ text: 'Privacy', href: '/p' }] }, main: Object.assign(doc.createElement('p'), { textContent: 'Body' }) });
  keys.register({ id: 'cmd.focus', keys: ['/'], description: 'Focus the command line', run: (e) => { e.preventDefault(); shell.commandLine.focus(); } });
  keys.install(doc);
  shell.el.id = 'shell-under-test';
  document.body.prepend(shell.el);
  const fig = C.figure(doc, { label: 'VaR', value: '82.4', delta: { value: -2.1, label: 'prior day', goodWhen: 'down' }, spark: [3, 2, 4, 1], meter: { value: 80, limit: 100 } });
  fig.id = 'figure-under-test';
  document.body.prepend(fig);
  window.__shell = shell;
  return true;
}"""


def test_the_shell_command_line_as_of_and_figure_work_in_the_browser(browsers):
    async def body(pg):
        await pg.evaluate(MOUNT)
        sh = pg.locator("#shell-under-test")
        assert await sh.locator("header[role=banner]").count() == 1
        assert await sh.locator(".drishti-shell-tab[aria-current=page]").text_content() == "Risk"
        assert await sh.locator(".drishti-shell-item").get_attribute("aria-label") == "Alerts, 3"
        await pg.keyboard.press("/")                                       # the registry moves the focus to the command line
        assert await pg.evaluate("document.activeElement.classList.contains('drishti-cmdline-input')")
        await pg.keyboard.type("va")
        assert await sh.locator("[role=option]").count() == 1
        assert await sh.locator(".drishti-cmdline-input").get_attribute("aria-expanded") == "true"
        await pg.keyboard.press("Tab")
        await pg.keyboard.type("rates")
        await pg.keyboard.press("Enter")
        await frames(pg)
        assert await pg.evaluate("window.__ran") == "rates"
        # the as-of control: a past date marks the read-only state and carries its words
        await pg.evaluate("window.__shell.asOf.set('2026-11-24')")
        assert await sh.locator(".drishti-asof-words").text_content() == "As of 2026-11-24"
        assert await sh.locator(".drishti-asof").get_attribute("data-live") == "false"
        await pg.evaluate("window.__shell.asOf.set('live')")
        for theme in ("light", "terminal"):
            await pg.evaluate("(t) => document.documentElement.setAttribute('data-theme', t)", theme)
            for sel in (".drishti-shell-count", ".drishti-shell-tab", ".drishti-cmdline-go", ".drishti-asof-live", "#figure-under-test .drishti-figure-delta", "#figure-under-test .drishti-figure-value"):
                ink, ground = await pg.evaluate("(s) => { const e = document.querySelector(s); const c = getComputedStyle(e); return [c.color, c.backgroundColor]; }", sel)
                assert ink != ground, (theme, sel)
        fig = pg.locator("#figure-under-test")
        assert "down against prior day" in await fig.locator(".drishti-figure-delta").text_content()
        assert await fig.locator("meter").get_attribute("aria-label") == "VaR against its limit"
        assert await pg.locator(".drishti-shell-skip").count() == 1
    run(browsers, body)
