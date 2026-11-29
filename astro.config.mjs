// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  // User site: published at the domain root, so no `base`.
  site: 'https://redivonaut.github.io',
  base: '/',
  integrations: [mdx()],
  vite: {
    plugins: [tailwindcss()]
  }
});