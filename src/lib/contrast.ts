/**
 * Pure colour math shared by the browser heatmap renderer and the Node fixture.
 * No DOM or Astro imports: this module must run under plain node --strip-types.
 */
export interface Rgb {
  r: number;
  g: number;
  b: number;
  a: number;
}

const HEX_SHORT = /^#([0-9a-f]{3})$/i;
const HEX_LONG = /^#([0-9a-f]{6})$/i;
const HEX_ALPHA_SHORT = /^#([0-9a-f]{4})$/i;
const HEX_ALPHA_LONG = /^#([0-9a-f]{8})$/i;
const RGB_SPACE = /^rgb\(\s*(\d+)\s+(\d+)\s+(\d+)\s*(?:\/\s*([\d.]+)\s*)?\)$/i;
const RGB_COMMA = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i;

export function isValidHex(value: string): boolean {
  const candidate = value.trim();
  return (
    HEX_SHORT.test(candidate) ||
    HEX_LONG.test(candidate) ||
    HEX_ALPHA_SHORT.test(candidate) ||
    HEX_ALPHA_LONG.test(candidate)
  );
}

/** Normalise a picked or stored colour to lowercase #rrggbb (alpha dropped). */
export function normalizeHex(value: string, fallback = '#000000'): string {
  const candidate = value.trim().toLowerCase();
  if (HEX_LONG.test(candidate)) return candidate;
  if (HEX_ALPHA_LONG.test(candidate)) return candidate.slice(0, 7);
  if (HEX_SHORT.test(candidate)) {
    const [r, g, b] = candidate.slice(1);
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  if (HEX_ALPHA_SHORT.test(candidate)) {
    const [r, g, b] = candidate.slice(1);
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return isValidHex(fallback) ? fallback.trim().toLowerCase() : '#000000';
}

export function parseColor(value: string): Rgb {
  const hex = value.trim();
  const alphaLong = hex.match(HEX_ALPHA_LONG);
  if (alphaLong) {
    const n = alphaLong[1];
    return {
      r: parseInt(n.slice(0, 2), 16),
      g: parseInt(n.slice(2, 4), 16),
      b: parseInt(n.slice(4, 6), 16),
      a: parseInt(n.slice(6, 8), 16) / 255,
    };
  }
  const alphaShort = hex.match(HEX_ALPHA_SHORT);
  if (alphaShort) {
    const n = alphaShort[1];
    return {
      r: parseInt(n[0] + n[0], 16),
      g: parseInt(n[1] + n[1], 16),
      b: parseInt(n[2] + n[2], 16),
      a: parseInt(n[3] + n[3], 16) / 255,
    };
  }
  const long = hex.match(HEX_LONG);
  if (long) {
    const n = long[1];
    return {
      r: parseInt(n.slice(0, 2), 16),
      g: parseInt(n.slice(2, 4), 16),
      b: parseInt(n.slice(4, 6), 16),
      a: 1,
    };
  }
  const short = hex.match(HEX_SHORT);
  if (short) {
    const n = short[1];
    return {
      r: parseInt(n[0] + n[0], 16),
      g: parseInt(n[1] + n[1], 16),
      b: parseInt(n[2] + n[2], 16),
      a: 1,
    };
  }
  const space = hex.match(RGB_SPACE) ?? hex.match(RGB_COMMA);
  if (space) {
    return {
      r: Number(space[1]),
      g: Number(space[2]),
      b: Number(space[3]),
      a: space[4] === undefined ? 1 : Number(space[4]),
    };
  }
  throw new Error(`Unsupported colour value: ${value}`);
}

/** Flatten a possibly translucent colour (the token edge) over a solid fill. */
export function composite(foreground: Rgb, background: Rgb): Rgb {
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

export function contrast(a: Rgb, b: Rgb): number {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** Blend a fill toward its surface, e.g. to soften bright colours in light mode. */
export function blendColor(color: string, background: string, colorWeight = 0.85): string {
  const bg = parseColor(background);
  const opaqueColor = composite(parseColor(color), bg);
  const w = Math.min(1, Math.max(0, colorWeight));
  return formatColor({
    r: opaqueColor.r * w + bg.r * (1 - w),
    g: opaqueColor.g * w + bg.g * (1 - w),
    b: opaqueColor.b * w + bg.b * (1 - w),
    a: 1,
  });
}

function formatColor({ r, g, b, a }: Rgb): string {
  return `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)} / ${a.toFixed(2)})`;
}

/**
 * Keep the picked fill exactly as-is and strengthen the theme's edge until the
 * composited edge reaches 3:1 against the empty cell in that theme. Solid black
 * and white are last-resort fallbacks so any hex can be made legible.
 */
export function deriveEdge(fill: string, themeEdge: string, heatEmpty: string): string {
  let fillRgb: Rgb;
  try {
    fillRgb = parseColor(fill);
  } catch {
    fillRgb = parseColor(normalizeHex(fill));
  }
  const empty = parseColor(heatEmpty);
  // A translucent fill is itself composited over the empty cell, so derive the
  // edge against what actually ends up on screen.
  const effectiveFill = composite(fillRgb, empty);
  const base = parseColor(themeEdge);

  const candidates: Rgb[] = [];
  for (let step = 0; step <= 20; step += 1) {
    const a = Math.min(1, Number((base.a + step * 0.05).toFixed(2)));
    candidates.push({ ...base, a });
    if (a === 1) break;
  }
  candidates.push({ r: 0, g: 0, b: 0, a: 1 }, { r: 255, g: 255, b: 255, a: 1 });

  for (const candidate of candidates) {
    if (contrast(composite(candidate, effectiveFill), empty) >= 3) return formatColor(candidate);
  }
  // Unreachable with the black/white fallbacks, but keep a definite return.
  return 'rgb(0 0 0 / 1)';
}
