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
<!-- Hand-written element contract (Elements 5.3). Read with staging/drishti-inputs-more/src/drishti_notice-list.js and drishti_runs-model.js (they move to elements/drishti-inputs-more/ with the registration). -->

# Element contract: `<drishti-notice-list>`

A reader's notices (the inbox): each with its title, time, kind, typed fields and an unread mark. Opening or marking one raises an
event with the notice's key and nothing else. The element calls no contract and no address, marks nothing read by itself and never
moves the reader (no navigation, no scroll of the page, no focus taken from outside it). Source of the shape: Rachana level 1.13,
2.21.5 (the inbox is a live table; the page's list for the event calls the host's mark-read contract). Library: `drishti-inputs-more`
(class `NoticeList`). The tag, the export and the painter use come with the registration.

## Data: a notice row

| Field | Drawn as |
|---|---|
| the key (`keyField`, default `key`) | never drawn; the only thing an event carries |
| `title` | the row's main words (the open button's text) |
| `at` | `<time datetime>` with the local date and time |
| `kind` | the kind's title from option `kinds`; an unknown kind drawn as its name |
| the kind's fields | `label: value` for each field the kind declares, read from `row.fields` (else the row), typed: `number`, `integer` (grouped digits), `date`, `datetime`, `boolean` (Yes/No), `text`. A field the kind does not declare is not drawn; an object value is drawn as empty |
| `unread` | `true`: the unread mark (a dot, and the hidden word "Unread") and a "Mark read" button |

## Attributes and properties

| Name | Kind | Type | Default | Meaning |
|---|---|---|---|---|
| `label` | attribute (read on connect) and option | text | "Notices" | names the list (`aria-label`) |
| `options-json` | attribute (read on connect) | JSON | | every option below, as data |
| `options` | property (read and write) | object | | setting it draws again |
| `value` | property (read and write) | notice rows | `[]` | the rows; setting them is the live path (`setRows`) |
| `component` | property (read) | `NoticeList` | | the plain API |

Options: `rows`, `keyField` (text, default `key`), `kinds` (`{kind: {title, fields: [{id, label, type}]}}`, the application's published
kinds as data), `empty` (text when there is no notice), `every` (whole milliseconds between paints; absent or 0: one animation frame).
Text, numbers and maps of text only: **no address option and no function option**; an unknown key is ignored.

## Element events

| Event | Detail | When |
|---|---|---|
| `drishti:open` | `{key}` | the reader opened a notice (click on, or Enter or Space on, its title) |
| `drishti:mark` | `{key}` | the reader pressed "Mark read" on an unread notice |

The detail holds the key and nothing else. The unread mark stays until the rows say `unread: false` (the host's mark-read answer).

## Accessibility (ARIA roles)

- The list: `<ul>` with `aria-label`; each notice an `<li>`. The open control is a native button whose name is "Unread" (when unread),
  the title; the kind, time and fields follow it in the row as text and a `<dl>` (`aria-describedby` points at them).
- The unread dot is `aria-hidden`; the state is said in words. "Mark read" is a native button named "Mark read: <title>".
- Every text goes in through `textContent`: no markup sink.

## Keyboard

| Key | Does |
|---|---|
| Tab / Shift+Tab | into and out of the list: one stop for the whole list (the active notice's open button, roving `tabindex`), then that notice's "Mark read" when it is unread |
| ArrowDown / ArrowUp | the next / previous notice's open button (from either button of a row) |
| Home / End | the first / last notice |
| Enter / Space | the focused button (open, or mark) |

After a repaint the focus, if it was inside the list, returns to the same notice's same button (by key); focus outside the list is
never touched.

## Redraw cap (level 1.5)

As `<drishti-progress>`: at most one paint per animation frame or per `every` milliseconds, newest rows only.

## Tokens and classes

Classes `di-notice-*` in `staging/drishti-inputs-more/drishti_progress-notices.css` (joined to the library at the registration). Tokens: `--d-accent` (unread dot and edge),
`--d-border`, `--d-muted`, `--d-ink`, `--d-surface-2` (hover), `--d-sp-2`, `--d-sp-4`, `--d-sp-6`, `--d-sp-8`, `--d-radius-pill`,
`--d-fs-12`. Logical sides only.
