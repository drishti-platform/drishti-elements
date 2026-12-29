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
# Option schemas and kind manifests

What a Sutra may write on a custom element, typed: the ground a level 1.11 `elements` profile checks a panel `kind: el.<name>` against.

| File | What |
|---|---|
| `elements/<library>/options.schema.json` | generated: one JSON Schema (draft 2020-12) per element under `$defs/<tag>`, beside the library's named types it uses |
| `elements/drishti_kinds.json` | generated: one kind manifest per element (`el.<name>`), made from the schema |
| `option_schemas.py` | the generator: `--write`, `--check`, `--measure` |
| `jsdoc_types.py` | the one reader of a JSDoc type text into JSON Schema |
| `rules.json` | which elements have a schema (`elements`), which stable ones still wait (`pending`, may only shrink), data option names, kinds never offered and why, text alternatives, measured units |
| `finish/<tag>.json` | the hand finish of one element: an option's schema or class (`options`), a property of a named type (`def_patch`), named types of its own (`defs`); `finish/_common.json` holds the shared ones (`Scalar`, `JsonValue`, `DataRule`, `Format`, `Condition`). `{"x-jsdoc": "Name"}` names a library's typedef |
| `check_props.mjs` | the check of a panel's evaluated properties against a manifest and its schema (the compiler's rule, proved by `tests/elements/option-schemas.test.mjs` on the gallery's examples) |

## The classes

Every option carries `x-class`, set by rule and overridden in a finish file:

- `value`: a literal written in the Sutra (a structure: columns, a spec, steps);
- `expression`: a scalar, written as a literal or a Rachana expression evaluated over the screen;
- `data`: rows from the panel's `data:` entry, never written by hand or by a model (also inside a structure: a chart's `spec.data`);
- `code-only`: a function, a DOM node or a live object of the page; a page's script sets it, a Sutra never. A union that holds a function keeps
  its other forms (`x-code-dropped` names what went).

An option is **typed** when its schema has no open place (`{}`, a bare `Object`): `code-only` and `data` count as typed (they are decided).
`x-loose` marks a place that deliberately takes any JSON (a form's value, set by the form's own schema); `--measure` lists them.

## The manifest

`kind`, `label`, `tag`, `library`, `stability`, `genui` (`offered` or `not-offered` with `genuiWhy`), `doc`, `schema`, `options` (each with
its class, level 1.4 type: `text`, `list`, `expression` with `values`, `json` for a structure, `code` for code-only; `required`, `doc`,
`untyped`, and the pointer into the schema), `events` and `eventDetail` (the type of each `detail`), `bind` (`value` two ways, through
`change`), `data` (the data places), `alt`. **Offered** when the element is stable, is not a host of Sutras itself (`never_offered`),
every required option can be written by a Sutra, and at least one option can.

The schemas say nothing about where an element runs: a sandboxed code frame's policy is not widened by them (no WebAssembly exception).

## Adding an element

Add its tag to `elements` in `rules.json` (and take it out of `pending`), run `--measure --only <tag>`, write `finish/<tag>.json` for what
is reported untyped, then `--write`. A new stable element in neither list fails `tests/test_elements_option_schemas.py`.
