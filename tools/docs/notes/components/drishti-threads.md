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

Messages grouped in threads, with authors, times and your own state words. Bodies are always drawn inert.

## When to use

- Use it for comments on a record, a case history or an agent conversation.
- The component never posts: put your own composer under the threads with the `composer` option.
- For free-standing untrusted text, use `drishti-inert`.

## Accessibility

- J or Down and K or Up walk the messages, Enter selects, [ and ] move between threads.
- New messages are announced at a measured pace, not on every change.

## Events from inside the threads

`drishti:threads-select`, `drishti:threads-thread-opened`, `drishti:threads-stream-committed` and `drishti:threads-stream-aborted`.
