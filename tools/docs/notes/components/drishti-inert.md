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

Show text you do not trust: a message body, a model answer, an uploaded note.

## When to use

- Use it for any text written by another person or a model.
- `markup="basic"` shows headings, lists, code and emphasis; `plain` shows the characters. Links are not followed and images are not loaded in either.
- It is not an editor and not a page renderer for trusted HTML.

## Accessibility

- The frame is a named group: give `label` (who wrote it, when). Without one it is named "Untrusted content".
- Text cut at `max` says how many characters were left out.
