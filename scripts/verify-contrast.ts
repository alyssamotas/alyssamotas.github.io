/**
 * Fixture runner for the design-token contrast rules.
 * Run: node --experimental-strip-types scripts/verify-contrast.ts
 *
 * Parses the token blocks out of src/styles/global.css so the CSS stays the one
 * home for the values, then checks WCAG contrast per theme.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HABIT_PALETTE } from '../src/lib/palette.ts';
import { MOOD_LEVELS } from '../src/lib/moods.ts';

const css = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');

interface Rgb {
  r: number;
  g: number;
  b: number;
  a: number;
}

function block(selector: string): string {
  const match = css.match(new RegExp(`${selector.replace('.', '\\.')}\\s*\\{([^}]*)\\}`));
  if (!match) throw new Error(`Could not find ${selector} block in global.css`);
  return match[1];
}

function token(source: string, name: string): string {
  const match = source.match(new RegExp(`--${name}\\s*:\\s*([^;]+);`));
  if (!match) throw new Error(`Missing token --${name}`);
  return match[1].trim();
}

function parseColor(value: string): Rgb {
  const hex = value.match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const n = hex[1];
    return {
      r: parseInt(n.slice(0, 2), 16),
      g: parseInt(n.slice(2, 4), 16),
      b: parseInt(n.slice(4, 6), 16),
      a: 1,
    };
  }
  const rgb = value.match(/^rgb\(\s*(\d+)\s+(\d+)\s+(\d+)\s*\/\s*([\d.]+)\s*\)$/);
  if (rgb) {
    return { r: Number(rgb[1]), g: Number(rgb[2]), b: Number(rgb[3]), a: Number(rgb[4]) };
  }
  throw new Error(`Unsupported colour value: ${value}`);
}

function over(foreground: Rgb, background: Rgb): Rgb {
  const a = foreground.a;
  return {
    r: foreground.r * a + background.r * (1 - a),
    g: foreground.g * a + background.g * (1 - a),
    b: foreground.b * a + background.b * (1 - a),
    a: 1,
  };
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance({ r, g, b }: Rgb): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a: Rgb, b: Rgb): number {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

const checks: Array<{ name: string; run: () => void }> = [];
const check = (name: string, run: () => void) => void checks.push({ name, run });

for (const theme of [
  { name: 'light', block: block(':root') },
  { name: 'dark', block: block('.dark') },
]) {
  const surface = parseColor(token(theme.block, 'surface'));
  const heatEmpty = parseColor(token(theme.block, 'heat-empty'));
  const heatEdge = parseColor(token(theme.block, 'heat-edge'));

  // Text does not sit on --surface alone: cards use --surface-raised and inputs
  // use --surface-sunken. Check each text token against all three so a change
  // that darkens only a raised layer cannot slip through.
  for (const [name, layer] of [
    ['surface', surface],
    ['surface-raised', parseColor(token(theme.block, 'surface-raised'))],
    ['surface-sunken', parseColor(token(theme.block, 'surface-sunken'))],
  ] as const) {
    for (const tokenName of ['ink', 'ink-soft', 'ink-muted', 'danger', 'success']) {
      check(`${theme.name}: --${tokenName} on ${name} >= 4.5:1`, () => {
        const ratio = contrast(parseColor(token(theme.block, tokenName)), layer);
        assert.ok(ratio >= 4.5, `--${tokenName} is ${ratio.toFixed(2)}:1 on ${name}`);
      });
    }

    check(`${theme.name}: --accent on ${name} >= 4.5:1`, () => {
      const ratio = contrast(parseColor(token(theme.block, 'accent')), layer);
      assert.ok(ratio >= 4.5, `--accent is ${ratio.toFixed(2)}:1 on ${name}`);
    });
  }

  check(`${theme.name}: --focus-ring on surface >= 3:1`, () => {
    const ratio = contrast(parseColor(token(theme.block, 'focus-ring')), surface);
    assert.ok(ratio >= 3, `--focus-ring is ${ratio.toFixed(2)}:1`);
  });

  const fills = [
    ...HABIT_PALETTE.map((colour) => ({ name: `habit ${colour.label}`, value: colour.value })),
    ...MOOD_LEVELS.map((mood) => ({ name: `mood ${mood.label}`, value: mood.color })),
  ];

  for (const fill of fills) {
    check(`${theme.name}: ${fill.name} cell edge on empty >= 3:1`, () => {
      const edge = over(heatEdge, parseColor(fill.value));
      const ratio = contrast(edge, heatEmpty);
      assert.ok(ratio >= 3, `${fill.name} edge is ${ratio.toFixed(2)}:1`);
    });
  }
}

let failed = 0;
for (const { name, run } of checks) {
  try {
    run();
    console.log(`PASS  ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL  ${name}`);
    console.error(error instanceof Error ? error.message : error);
  }
}

console.log(`\n${checks.length - failed}/${checks.length} fixtures passed`);
process.exit(failed === 0 ? 0 : 1);
