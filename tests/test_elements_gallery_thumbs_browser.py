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

"""Takes the gallery's thumbnails in a real browser (only when DRISHTI_GALLERY_THUMBS=write; tools/docs/gallery_thumbs.py --write runs it): each
demo's first example on the playground stage, each showcase full width, scaled to 320 x 200 and written as small JPEG pictures in gallery/thumbs/,
then the index with the fingerprint of each one's source. Without the variable it is skipped: the pictures are checked by
tests/test_elements_gallery_thumbs.py, which needs no browser."""
import io
import sys
from pathlib import Path

import pytest

from test_elements_gallery_browser import ORIGIN, PAGE, READY, STATIC, audited, frames, router

sys.path.insert(0, str(STATIC / "tools" / "docs"))
import gallery_thumbs  # noqa: E402

# takes pictures only when DRISHTI_GALLERY_THUMBS=write; otherwise deselected by tests/conftest.py (a skip would fail the run)
pytestmark = pytest.mark.writes_thumbnails


def save(png: bytes, name: str) -> None:
    from PIL import Image
    shot = Image.open(io.BytesIO(png)).convert("RGB")
    W, H = gallery_thumbs.SIZE
    k = min(W / shot.width, H / shot.height)                 # the whole stage, kept in proportion, centred on the page's own colour
    part = shot.resize((max(1, round(shot.width * k)), max(1, round(shot.height * k))), Image.LANCZOS)
    img = Image.new("RGB", (W, H), shot.getpixel((2, 2)))
    img.paste(part, ((W - part.width) // 2, (H - part.height) // 2))
    out = STATIC / gallery_thumbs.THUMBS
    out.mkdir(parents=True, exist_ok=True)
    img.save(out / f"{name}.jpg", "JPEG", quality=72, optimize=True, progressive=True)


def test_take_the_thumbnails(browsers):
    fps = gallery_thumbs.fingerprints()
    taken = {}

    async def go():
        fetched = []
        async with browsers.page(1500, 1000, route=router(fetched)) as pg:
            await pg.goto(ORIGIN + PAGE + "#mode=playground")
            await pg.wait_for_function(READY, timeout=30000)
            for cid in await pg.evaluate("() => window.__gallery.demos.map((d) => d.id)"):
                await pg.click(f".gx-nav-item[data-c='{cid}']")
                await audited(pg, cid)
                await frames(pg, 6)
                box = await pg.evaluate("() => { const r = document.querySelector('.gx-stage').getBoundingClientRect(); return { x: r.left, y: r.top + window.scrollY, w: r.width, h: r.height }; }")
                w = min(box["w"], gallery_thumbs.SHOT[0], max(box["h"] * 16 / 10, 480))     # a short stage (one input): its left part, larger
                png = await pg.screenshot(clip={"x": box["x"], "y": box["y"], "width": w, "height": min(box["h"], w * 10 / 16)}, full_page=True)   # the stage only
                save(png, cid)
                taken[cid] = fps[cid]
        for sid in gallery_thumbs.showcases():
            async with browsers.page(1440, 900, route=router(fetched)) as pg:
                await pg.goto(ORIGIN + "/gallery/showcase/drishti_showcase.html#" + sid)
                await pg.wait_for_function("() => window.__showcase && window.__showcase.status !== 'loading'", timeout=30000)
                await frames(pg, 6)
                save(await pg.screenshot(clip={"x": 0, "y": 0, "width": 1440, "height": 900}), "showcase-" + sid)
                taken["showcase-" + sid] = fps["showcase-" + sid]
    browsers.run(go(), timeout=900)
    gallery_thumbs.write_index(taken)
    for p in (STATIC / gallery_thumbs.THUMBS).glob("*.jpg"):              # a picture of a demo or showcase that is gone (renamed, removed) goes too
        if p.stem not in fps:
            p.unlink()
    assert gallery_thumbs.check() == []
