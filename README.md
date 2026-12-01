# Redivonaut

Redivonaut is a personal site with a habit tracker that actually works offline. Astro 7 + Tailwind 4, static output, no server routes.

## What's here

- `/` — short intro, what I'm building, a "now" note, and links to the projects below.
- `/habits` — add, edit, and delete habits; one 52-week heatmap per habit; click any day to toggle it, or use the arrow keys once a cell has focus; current and longest streak per habit. An optional **weekly goal** (positive integer, set in Edit) shows `X/Y this week` — completions in the rolling 7 days ending today — and is absent when unset; localStorage-only, not a Supabase field.
- `/mood` — one of five ordered moods per local day, over the same 52-week heatmap. Pick today or click any past day; clearing a day removes the entry. An optional plain-text **note** can be added per day from the picker ("Save note"), persists across picker reopens, shows in the today summary and heatmap hover label, and survives backup/restore.
- Blog — `/blog` lists published markdown posts from `src/content/blog/`; `draft: true` hides a post.
- Both tracker pages have export/import controls for a JSON backup of the local data.

Data lives in `localStorage` by default. No account, no network, no backend.

## Going live with Supabase

The Supabase path is wired but dormant: `src/lib/habit-store.ts` switches adapters the moment `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_ANON_KEY` both exist, and writes then require an owner session via magic link. RLS in `supabase/schema.sql` is the real boundary — the UI hiding is defense in depth.

The schema is applied manually; [docs/supabase-setup.md](docs/supabase-setup.md) has the one-time setup, verification, and rollback steps. Do not set the env vars before the schema is applied: with both vars present but no tables, the site is configured but every query fails.

## Local development

```bash
npm install
npm run dev        # http://localhost:4321
```

The dev server can run detached: `astro dev --background`, then `astro dev status`, `astro dev logs`, `astro dev stop`.

## Checks

```bash
npm run verify        # typecheck + build + all fixture scripts (same as CI)
```

The individual commands remain available when narrowing down a failure:

```bash
npm run build
npm run check                                             # astro check / TypeScript
npm run verify:fixtures                                   # all four fixture scripts
node --experimental-strip-types scripts/verify-habits.ts    # streak, heatmap, local-date fixtures
node --experimental-strip-types scripts/verify-store.ts     # habit + mood store fixtures
node --experimental-strip-types scripts/verify-contrast.ts  # WCAG contrast on the design tokens
node --experimental-strip-types scripts/verify-data-transfer.ts # JSON backup fixtures
node --experimental-strip-types scripts/verify-build.ts     # built pages and internal links
```

CI runs `npm run verify` on every push and pull request.
The contrast script parses `src/styles/global.css` directly: it reads the `:root` and `.dark`
token blocks, then derives a compliant cell edge for every palette, mood, and swept hex fill
in both themes. Edit a token or add a colour and it tells you which pair broke.

## Contributing and agents

See `AGENTS.md` for the repository map, invariants, and the workflow agents
follow: orient, implement with fixtures where relevant, run `npm run verify`,
smoke-test UI changes, and hand off without committing unless asked.
`.github/pull_request_template.md` turns the same checklist into a PR description.

## Layout

| Path | Role |
|---|---|
| `src/lib/habits.ts` | Pure domain: local-calendar date keys, streaks, 52-week heatmap columns. Imports nothing from Astro or Supabase, so it runs under plain Node. |
| `src/lib/moods.ts` | The five mood levels and their labels/colours; pure, Node-runnable. |
| `src/lib/habit-store.ts` | One `HabitStore` interface; local and Supabase adapters behind `getHabitStore()`. |
| `src/lib/mood-store.ts` | One `MoodStore` interface; local and Supabase adapters behind `getMoodStore()`. Signed out means no query at all. |
| `src/lib/heatmap.ts` | Browser-only DOM builder shared by `/habits` and `/mood`. |
| `src/lib/palette.ts` | The six habit colours offered in the form. |
| `src/lib/auth.ts` | Magic-link sign-in, sign-out, session subscription. Inert when env is unset. |
| `src/lib/data-transfer.ts` | JSON backup/restore of the three localStorage keys. Node-testable via injected storage. |
| `src/components/` | `HabitList`, `HabitForm`, `AuthBar`, `DataTools`, `Header`, `Footer` — rendering and event wiring only. |
| `src/styles/global.css` | Design tokens for both themes, neumorphic component classes, heatmap grid. The one place depth and colour live. |
| `supabase/schema.sql` | Tables, RLS, owner-email policy for habits, completions, and moods. Not applied by any build. |
| `docs/supabase-setup.md` | Manual Supabase setup, verification, and rollback. |

## Deploy

`.github/workflows/deploy.yml` targets GitHub Pages. `site` in `astro.config.mjs` is `https://redivonaut.github.io` for this `redivonaut.github.io` user site, with no `base`. Enable Pages with Source: *GitHub Actions*. Do not set the Supabase env vars in the build until the schema is applied — an unconfigured site falls back to local mode cleanly; a configured site with no tables does not.
