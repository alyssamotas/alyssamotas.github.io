---
title: Colour contrast as a test
description: Design tokens in CSS can be checked like any other logic — here is how both themes stay readable.
pubDate: 2026-11-24
tags: ['design', 'testing']
---

The palette on this site lives in `src/styles/global.css` as CSS variables, with a
`:root` block and a `.dark` block. That is a good home for colours, but it also means
a token change can quietly break legibility in one theme while the other still looks
fine.

The fix is to treat contrast as a fixture. `scripts/verify-contrast.ts` reads the
CSS file directly, extracts the token values from both blocks, and checks that text
colours reach 4.5:1 against each surface. Heatmap cells are harder: a habit colour is
mixed with the empty-cell fill, and the derived edge must reach 3:1. The script
computes that edge with the same colour math the browser uses and checks every
palette colour, every mood level, and a sweep of arbitrary hex fills.

Because both sides share `contrast.ts`, the test cannot drift from what the browser
renders. Add a colour to `palette.ts` or `moods.ts` and the next `npm run verify`
fails until the derived edge is compliant in light and dark mode.

Two details make this work in practice. First, the fixture parses CSS text rather
than importing it, so it runs in Node with no bundler. Second, the derived edge is
computed, not guessed: the browser does not need a hand-picked border colour for
every possible fill.

Design tokens are still just data. Once they are data, the same habits we apply to
domain logic — one source of truth, plain functions, fixtures in CI — apply to them
too.
