/**
 * Fixture runner for the built site: required pages exist and every internal
 * link in dist/ resolves to a generated file or a copied public asset.
 * Type checks and unit fixtures cannot catch a broken route, so this runs
 * after `astro build`.
 *
 * Run: node --experimental-strip-types scripts/verify-build.ts
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');

function check(condition: boolean, message: string): void {
  assert.ok(condition, message);
}

check(existsSync(dist), 'dist/ is missing — run npm run build first');

const required = ['index.html', '404.html', 'habits/index.html', 'mood/index.html', 'blog/index.html'];
for (const page of required) {
  const file = path.join(dist, page);
  check(existsSync(file), `missing page: dist/${page}`);
  check(statSync(file).size > 0, `empty page: dist/${page}`);
}

function htmlFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return htmlFiles(full);
    return entry.name.endsWith('.html') ? [full] : [];
  });
}

function resolves(href: string): boolean {
  const clean = decodeURIComponent(href.split(/[?#]/)[0] ?? '');
  const target = clean === '/' ? 'index.html' : clean.replace(/^\/+/, '');
  const file = path.join(dist, target);
  if (existsSync(file) && statSync(file).isFile()) return true;
  if (!path.extname(target)) {
    return existsSync(`${file}.html`) || existsSync(path.join(file, 'index.html'));
  }
  return false;
}

const pages = htmlFiles(dist);
const broken: string[] = [];

for (const page of pages) {
  const html = readFileSync(page, 'utf8');
  const hrefs = html.matchAll(/(?:href|src)="([^"]+)"/g);
  for (const [, href] of hrefs) {
    if (!href.startsWith('/') || href.startsWith('//')) continue;
    if (!resolves(href)) {
      broken.push(`${path.relative(dist, page)} -> ${href}`);
    }
  }
}

check(broken.length === 0, `broken internal links:\n${broken.join('\n')}`);
console.log(`PASS  ${required.length} required pages present`);
console.log(`PASS  ${pages.length} HTML pages, all internal links resolve`);
