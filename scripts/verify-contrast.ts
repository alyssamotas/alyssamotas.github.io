/**
 * Fixture runner for the design-token contrast rules.
 * Run: node --experimental-strip-types scripts/verify-contrast.ts
 *
 * Parses the token blocks out of src/styles/global.css so the CSS stays the one
 * home for the values, then checks WCAG contrast per theme.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { blendColor, composite, contrast, deriveEdge, parseColor } from '../src/lib/contrast.ts';
import { HABIT_PALETTE } from '../src/lib/palette.ts';
import { MOOD_LEVELS } from '../src/lib/moods.ts';

const css = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');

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

const checks: Array<{ name: string; run: () => void }> = [];
const check = (name: string, run: () => void) => void checks.push({ name, run });

for (const theme of [
  { name: 'light', block: block(':root') },
  { name: 'dark', block: block('.dark') },
]) {
  const surface = parseColor(token(theme.block, 'surface'));
  const emptyToken = token(theme.block, 'heat-empty');
  const heatEmpty = parseColor(emptyToken);
  const edgeToken = token(theme.block, 'heat-edge');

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

  // Arbitrary hex is now allowed, so sweep representative fills instead of
  // relying on the fixed palette alone. Each derived edge must stay >= 3:1
  // against the empty cell once composited over its own fill.
  const sweptHex = [
    '#000000', '#ffffff', '#111111', '#767676', '#cccccc',
    '#00ff00', '#ff00ff', '#00ffff', '#123456', '#fedcba',
    '#ffffff80', '#00000080', '#12345680',
  ];
  const fills = [
    ...HABIT_PALETTE.map((colour) => ({ name: `habit ${colour.label}`, value: colour.value })),
    ...MOOD_LEVELS.map((mood) => ({ name: `mood ${mood.label}`, value: mood.color })),
    ...sweptHex.map((value) => ({ name: `sweep ${value}`, value })),
  ];

  for (const fill of fills) {
    check(`${theme.name}: ${fill.name} (${fill.value}) derived edge on empty >= 3:1`, () => {
      const painted = theme.name === 'light'
        ? blendColor(fill.value, token(theme.block, 'surface-raised'), 0.85)
        : fill.value;
      const derived = deriveEdge(painted, edgeToken, emptyToken);
      const effectiveFill = composite(parseColor(painted), heatEmpty);
      const edge = composite(parseColor(derived), effectiveFill);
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
