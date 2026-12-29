<!-- Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>. All rights reserved. Proprietary: see the LICENSE file at the root of this repository. -->

# drishti-locale-hi

A sample second language for the libraries: Hindi for every fixed label said through the words hook and for the grid's word table.

**The Hindi text is machine-prepared, not reviewed by a native speaker.** Have it reviewed before people rely on it.

```js
Drishti.elements.locale_hi.use('hi');   // before the components are made
```

The sentences the grid builds from values (counts, sort and filter announcements, error sentences) are entries of the grid's word table with
places (`{n}`, `{name}`), so Hindi orders the words its own way. Not covered, and shown as given: text a host passes in, and the reasons a
server sends.
