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
# Theming

Every colour, size, radius, layer and duration of every component is a CSS custom property, a **design token**. Change tokens and every
component follows, charts included. There are no class overrides to chase.

## Pick a theme

Load `css/drishti_tokens.css` and set `data-theme` on `<html>`. The themes are `terminal` (the default, dark), `light`, `blue`, `green`,
`wallstreet`, `crimson`, `crimson-dark`, `terminal-green`, `terminal-crimson`, `terminal-blue`, `simple` and `simple-dark`. The list with each
theme's label and light-or-dark mode is in `themes/drishti-themes.json`; read it rather than keeping your own list. Without the attribute you get
the default, or the light theme when the reader's system prefers light.

To switch at run time, or to fix one theme, use:

```js
Drishti.theme.set('light');
Drishti.theme.themes();                       // [{ name, scheme }]
document.addEventListener('drishti:theme', (e) => console.log(e.detail.theme));
```

```html
<button type="button" data-theme-choice="simple">Simple</button>
```

For no flash on first paint add `themes/drishti-theme-boot.js` in the `<head>` (an ordinary script file, so a strict content security policy allows it).
The choice order is: an explicit pick now, the host's `data-user-theme`, the pick the browser kept, `data-default-theme`, the sheet's default.
`Drishti.theme.onThemeSaved(fn)` lets your server keep the preference. A theme you never switch can be one sheet, `themes/drishti-theme-<name>.css`.

## Brand it

Load your sheet after the token sheet and set only the tokens you change, on `:root` for the page or on any element for one part of it.

```css
:root {
  --d-accent: #0a7d5a;        /* buttons, emphasis, the selected cell */
  --d-on-accent: #ffffff;     /* text on it */
  --d-font-sans: system-ui, sans-serif;
}
.my-sidebar { --d-surface: #f4f6f8; }
```

Keep text readable on its ground: at least 4.5:1 (WCAG AA). Check your overrides in both a light and a dark theme.

## Density

`comfortable`, `compact` or `terminal`: set each component's `density` option, or `data-density` on an ancestor.

```html
<section data-density="compact"> ... </section>
```

## One grid's look

The grid's `theme` option changes one grid (`spacing`, `fontSize`, `rowLine`, `columnLine`, `stripe`, `hover`, `accent` and others). Colour cells
from their data with `cellRules`, `rowRules`, `cellClass`, `cellStyle`, `chips` and `conditionalFormats`.

## Token reference

The families of tokens are below. Every token with its value per theme is in the [token reference](../TOKENS.md).

| Family | Names | What they hold |
|---|---|---|
| Theme colours | `--d-bg`, `--d-surface`, `--d-accent`, `--d-bad`, `--d-fill`, `--d-grad-*`, `--d-nav-*` ... | one set per theme |
| Fixed colours | `--d-on-color`, `--d-paper`, `--d-on-band`, `--d-band-*`, `--d-scrim*`, `--d-swatch-*` | the same in every theme |
| Elevation | `--d-shadow`, `--d-elev-*` | shadows by role (paper, raised, pop, menu, dialog, drawer ...) |
| Type | `--d-fs-<px>`, `--d-fs-em-<percent>`, `--d-fs-display-<n>`, `--d-font-sans` | text sizes and fonts |
| Spacing | `--d-sp-<px>`, `--d-space-xs` to `--d-space-xl` | padding, margin and gaps |
| Radius | `--d-radius`, `--d-radius-<px>`, `--d-radius-pill`, `--d-radius-control` | corners |
| Layers | `--d-z-bar` to `--d-z-confirm` | stacking order of what floats over the page |
| Breakpoints | `--d-bp-*` | the widths an `@media` may use (repeat the number, as a media query cannot read a property) |
| Densities | `--d-density-data-*`, `--d-density-control-*` | base text of the three densities |
| Motion | `--d-dur-fast`, `--d-dur-base`, `--d-dur-slow`, `--d-dur-shimmer`, `--d-ease` | all durations are 0 under `prefers-reduced-motion` |

Components that draw something also carry print and forced-colours (high contrast) rules.
