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
# Roadmap

Designed but **not built**. Nothing here is in the release; what is built is in [DESIGN.md](DESIGN.md), [VIEWS.md](VIEWS.md) and
[the reference](API.md). The full earlier design text is in the repository's history (`docs/VIEWS_DESIGN.md` before 3.3.2-ide3).

## The painter: producing a ViewModel from a server

- **Helpers for Python, Java and Node** that build a ViewModel in a few calls, each with a 30-line example dashboard.
- **A linter** that explains a ViewModel's problems with fixes, a **views playground** to edit a whole ViewModel live (the gallery's
  Playground page, built, draws one element from its code), and a **"Views: speed" gallery page** that shows the budgets being met.
- **`migrate.mjs`**: upgrades a ViewModel between contract versions; `since` and deprecation marks on every field.

## The painter: the contract

- **More patch operations** on live frames (the streaming ops are built; the rest of the designed set is not).
- **Safety and size limits in the contract**: `links.allow`, `limits.bytes`, `limits.text` (the stream's limits are built).
- **Actions** from a panel to the host (`actions.publish`).

## The painter: the handle and options

- Handle methods `subscribe`, `export` and `open`; options `theme`, `events`, `remember`, `explain`, `actions`, `limits` and `tag`; a
  `VERSION` export.
- **Speed budgets**: the timings of `tests/views_budget.json` and the grid-scale benchmark are held; browser timings of streaming are to be added.

## Writing screens in a few lines

The idea of writing a few lines of Sutra to get a live, terminal-grade screen belongs to the Sutra language and is in Drishti Rachana's
roadmap.

## The product launch

The launch work is in 5.0.0, not in a later release: the docs site with its search ([README](../README.md#documentation)), the software bill of
materials in every release tree and pack, the task guide ([cookbook](cookbook/README.md)), commercial and evaluation licences on request, the docs site's
earlier versions ([Installing and using](topics/installing.md#the-docs-site)) and a signing command for your own builds ([Installing and using](topics/installing.md#checking-a-download-and-signing-your-own-builds)); official release zips are checked with `SHA256SUMS.txt`.
