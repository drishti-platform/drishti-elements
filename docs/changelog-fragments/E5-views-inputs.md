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
## Lane E5 (drishti-views, drishti-inputs), for 3.4.0

- **Inert content renderer** (drishti-views): `<drishti-inert>`, `inertContent(doc, text, {markup, max})`, `markupNodes`/`inlineNodes` with `{inert: true}` and a
  `markdown` panel with `data.inert`: untrusted words drawn so nothing can act. A link is words plus its target as text, an image a placeholder, a tag or a
  `javascript:` address plain text, a bidi or zero-width character a visible token (`‹U+202E RLO›`); a length cap says how many characters it left out.
  No anchor, image, script or handler is ever made.
- **Notices on panels** (drishti-views): a panel's `notices` are drawn by drishti-core's notice slot under the header; the live table's paused and stale
  words (`LiveNotices`, drishti-grid) now use the same slot (the `data-live-banner` hook is kept).
- **Guarded action** (drishti-inputs): `guardedAction({title, preview, form, reason, typedConfirm, expiresAt, hash, actions, fourEyes, run})` answers
  `{ok, action, values, reason, hash, result}` or `{ok: false, why}`; `Form` takes named submit actions (`submits`), and `onSubmit(values, id)`, the
  `submitted` event and a proposal carry the id.
- **The historical state** (drishti-views): `paint(el, view, {asOf})` follows `asof.changed`: the view is marked (`dv-historical`, a banner line), its buttons
  and form submits are disabled when the past is read only, a write is refused with the `blocked` event, and the `historical` event tells the host.
- Budgets: drishti-inputs 320,000 and drishti-views 288,000 bytes.
