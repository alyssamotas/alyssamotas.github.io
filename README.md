# personal-website

A personal site with a habit tracker that actually works offline. Astro 7 + Tailwind 4, static output, no server routes.

## What's here

- `/` — identity page. Name, tagline, and links carry `TODO:` markers; see the Identity TODOs table in `.omc/specs/deep-interview-personal-website-habit-tracker.md`.
- `/habits` — add, edit, and delete habits; a month grid you can page through; toggle any day; current and longest streak per habit.
- Blog — the pages are removed; the markdown stays in `src/content/blog/`.

Data lives in `localStorage` by default. No account, no network, no backend.

## Going live with Supabase

The Supabase path is wired but dormant: `src/lib/habit-store.ts` switches adapters the moment `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_ANON_KEY` exist, and writes then require an owner session via magic link. RLS in `supabase/schema.sql` is the real boundary — the UI hiding is defense in depth.

The schema is applied manually; see issue #3 for the steps.

## Local development

```bash
npm install
npm run dev        # http://localhost:4321
```

The dev server can run detached: `astro dev --background`, then `astro dev status`, `astro dev logs`, `astro dev stop`.

## Checks

```bash
npm run build
node --experimental-strip-types scripts/verify-habits.ts   # streak + local-date fixtures
node --experimental-strip-types scripts/verify-store.ts    # store + cascade fixtures
```

CI runs all three on every push and pull request.

## Layout

| Path | Role |
|---|---|
| `src/lib/habits.ts` | Pure domain: local-calendar date keys, streaks, month grid. Imports nothing from Astro or Supabase, so it runs under plain Node. |
| `src/lib/habit-store.ts` | One `HabitStore` interface; local and Supabase adapters behind `getHabitStore()`. |
| `src/lib/auth.ts` | Magic-link sign-in, sign-out, session subscription. Inert when env is unset. |
| `src/components/` | `HabitList`, `HabitForm`, `AuthBar` — rendering and event wiring only. |
| `supabase/schema.sql` | Tables, RLS, owner-email write policy. Not applied by any build. |

## Deploy

`.github/workflows/deploy.yml` targets GitHub Pages. Two things gate it: `site` in `astro.config.mjs` (issue #2), and enabling Pages with Source: *GitHub Actions*. Do not set the Supabase env vars in the build until the schema is applied — an unconfigured site falls back to local mode cleanly, a half-configured one does not.
