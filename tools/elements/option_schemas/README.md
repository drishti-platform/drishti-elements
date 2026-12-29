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
# Option schemas and kind manifests (format 1)

What a Sutra may write on a custom element, typed: the ground a level 1.11 `elements` profile checks a panel `kind: el.<name>` against.
The compiler takes the manifest and the schemas as input files from the release tree; nothing keeps an edited copy.

| File | What |
|---|---|
| `elements/<library>/drishti_options.schema.json` | generated: one JSON Schema per element under `$defs/<tag>`, beside copies of the named types it uses (no `$ref` across files) |
| `elements/drishti_kinds.json` | generated: the head (`manifestVersion`, `elementsVersion`, `schemaSubset`, the sha256 of each schema file) and one manifest per element |
| `tests/elements/option_schema_cases.json` | the cases every reader passes: a kind, the properties, the problems expected; shipped as `option_schema_cases.json` |
| `option_schemas.py` | the generator: `--write`, `--check`, `--measure [--alone] [--only TAG ...]` |
| `jsdoc_types.py` | the one reader of a JSDoc type text into JSON Schema |
| `rules.json` | which elements have a schema (`elements`) and which stable ones wait (`pending`, may only shrink); data names; kinds not offered (`never_offered`, `use`, `held`); `alt`, `alt_required`; `below_floor`; `finish_ceiling`; `event_sources` |
| `finish/<tag>.json` | only what JSDoc cannot say: a class (`class`), a host mark (`host`), a constraint or a closed shape (`options`, `def_patch`, `defs`), a loose or code mark on an event field (`events`); `finish/_common.json` holds `Scalar`, `JsonValue`, `DataRule`, `Format`, `Condition`. `{"x-jsdoc": "Name"}` names a library's typedef |
| `check_props.mjs` | the reference check of a panel's evaluated properties against a manifest and its schema, used by the tests |

**A shape is a JSDoc typedef beside the code that reads it.** The floor test measures the generator alone (no finish file): at least
85 % of each element's options typed, or the element is named in `below_floor` with its reason. The number of shapes a finish file
writes is bounded by `finish_ceiling`, which may only fall.

## Schema subset 1 (frozen)

A written schema holds only `$ref` (inside its file), `type`, `enum`, `const`, `anyOf`, `properties`, `required`, `additionalProperties`,
`items`, `minItems`, `maxItems`, `minimum`, `maximum`, `pattern`; the annotations `description`, `default`, `title`, `$schema`, `$id`,
`$comment`, `$defs`; and `x-` marks. The generator fails on any other keyword. The problem codes are frozen too: `unknown`, `code-only`,
`untyped`, `data`, `required`, `type`, `value`, `range`, `pattern`, `deep`, `code`.

## The classes and marks

Every option carries `x-class`, set by rule and overridden in a finish file:

- `value`: a literal written in the Sutra (a structure: columns, a spec, steps);
- `expression`: a scalar, written as a literal or a Rachana expression evaluated over the screen;
- `data`: rows from the panel's `data:` entry, never written by hand or by a model (also inside a structure: a chart's `spec.data`);
- `code-only`: a function, a DOM node or a live object of the page; a page's script sets it, a Sutra never.

Marks: `x-code` (code; a union keeps its other forms and `x-code-dropped` names what went), `x-host` (an address, a folder or a storage
key: the host sets it, a Sutra never; refused as `code-only` with its own words), `x-loose` (any JSON, deliberately: a form's value).
A style value never holds a parenthesis (no `url(`); a column's link address is `x-host`.

An option is **typed** when its schema has no open place (`{}`, a bare `Object`); `code-only`, `data` and `x-host` count as decided.

## The manifest

`kind`, `label`, `tag`, `library`, `stability`, `genui` (`offered`, or `not-offered` with `genuiWhy`), `use` (the Core construct to write
instead), `doc`, `schema` (relative to the manifest file), `options` (class; level 1.4 type: `text`, `list`, `expression` with `values`,
`json` for a structure, `code`; `required`, `host`, `loose`, `untyped`, `doc`), `events` and `eventDetail` (each detail a closed record:
a live object field is `x-code` and cannot be read), `bind` (declared at the source: `@bind <property> <event> <detail field>` in the
element's JSDoc), `data` (`{path, shape}`: `rows`, `record` or a type name), `slots` (`@slot <name> {<what it holds>} <words>`), `alt`,
`altRequired`. **Offered** when the element is stable, is no host of Sutras (`never_offered`), the Core language has no construct for
its job (`use`), it is not held for a gate (`held`), every required option can be written by a Sutra, and at least one option can.

The schemas say nothing about where an element runs: a sandboxed code frame's policy is not widened by them (no WebAssembly exception).

## Adding an element

Take its tag out of `pending` and add it to `elements` in `rules.json`; run `--measure --alone --only <tag>`; write the open shapes as
JSDoc typedefs at the source (and `@bind`, `@slot`, `@fires` with record types); a finish file only for constraints and marks; then
`--write`, and regenerate the pages and declarations the JSDoc feeds (`tools/docs/elements_api.py`, `tools/elements/custom_elements.py --write`).
A new stable element in neither list fails `tests/test_elements_option_schemas.py`.
