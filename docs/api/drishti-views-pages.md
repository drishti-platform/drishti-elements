<!--
  Drishti Elements

  Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>.
  All rights reserved.

  PROPRIETARY.

  This file is the proprietary property of Ashutosh Sinha.
  Copying, use, modification or distribution of this file, via any medium,
  is not permitted except with the express prior written permission of the
  copyright holder.

  See the LICENSE file in the root of this repository.
-->

# drishti-views-pages

The painters of contract 1.5's documents and states (group, prose, image, alert), the whole-page state and the actions of a table's rows

Bundle `elements/drishti-views-pages/drishti_views_pages.js`, global `Drishti.elements.views_pages`, declarations `elements/drishti-views-pages/drishti-views-pages.d.ts`; layer 5, stability [stable](../POLICY.md#stability-tiers), since 3.7.0, bundle 22,855 bytes. All libraries and what a page pays for each are in [LIBRARIES.md](../LIBRARIES.md).

| | |
|---|---|
| Requires | [`drishti-kernel`](drishti-kernel.md), [`drishti-values`](drishti-values.md), [`drishti-views-core`](drishti-views-core.md), [`drishti-views-kinds`](drishti-views-kinds.md) |
| Asks the registry for (needs) | `views.part` |
| Provides | `views.part`: `pages` |

## drishti_pages-words.js

### `PAGES_WORDS`

The words registered.

## drishti_pages-icons.js

### `icon(slot, name, ctx)`

**Deprecated:** internal; will be removed at the next major.

Draws an icon into an (aria-hidden) slot once the icons part is in the page; a name it does not have, or a part that does not load, removes the slot.

| Parameter | Type | Meaning |
|---|---|---|
| `slot` | `HTMLElement` |  |
| `name` | `string` |  |
| `[ctx]` | `Object` | the painter's context: its library() gives the part the host supplied (a host that adopts the sheets loads nothing into its page) |

Returns `void`.

## drishti_pages-alert.js

### `alertEl(ctx, a, page, panel)`

**Deprecated:** internal; will be removed at the next major.

An alert drawn from an Alert record.

| Parameter | Type | Meaning |
|---|---|---|
| `ctx` | `Object` | the painter's context |
| `a` | `Object` | the Alert ({is, tone, heading?, text, code?, hint?, icon?, links?}) |
| `[page=false]` | `boolean` | a whole-page state: always announced as an alert |
| `[panel]` | `Object` | the panel of kind alert: its actions are drawn inside |

Returns `HTMLElement`.

### `bannerEls(ctx, p)`

**Deprecated:** internal; will be removed at the next major.

The banners above a view whose provenance says part of it did not answer (``partial``, with ``missing``: the servers that did not) or that its source is behind (``stale``, with ``source``, ``updatedAt``, ``staleAfter``): each a line in words, announced as an alert, never a silently smaller or older page.

| Parameter | Type | Meaning |
|---|---|---|
| `ctx` | `Object` | the painter's context |
| `p` | `Object` | the view's Provenance |

Returns `HTMLElement[]`.

## drishti_pages-rows.js

### `rowActions(ctx, panelId, td, actions)`

**Deprecated:** internal; will be removed at the next major.

Draws a row's actions into its last cell.

| Parameter | Type | Meaning |
|---|---|---|
| `ctx` | `Object` | the painter's context |
| `panelId` | `string` |  |
| `td` | `HTMLElement` | the row's last cell |
| `actions` | `Object[]` | the row's ActionViews |

Returns `void`.

## drishti_pages-submit.js

### `submitBar(ctl)`

**Deprecated:** internal; will be removed at the next major.

Draws each button after the last control it applies and answers Enter in a field of its controls.

| Parameter | Type | Meaning |
|---|---|---|
| `ctl` | `Object` | the view's Controls |

Returns `void`.

## drishti_pages.js

### `PAGES_PART`

The part's name.

### `PAGE_KINDS`

The kinds the part draws.

### `paint(kind, body, panel, ctx)`

Draws one panel of a page kind into its body.

| Parameter | Type | Meaning |
|---|---|---|
| `kind` | `string` |  |
| `body` | `HTMLElement` |  |
| `panel` | `Object` |  |
| `ctx` | `Object` | the painter's context |

Returns `{dispose: function(): void}`.
