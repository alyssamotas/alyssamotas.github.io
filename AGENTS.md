# Agent workflow

This file is the operating guide for coding agents in this repository. `README.md`
describes the site for humans; this file describes how changes get made here.
`progress.txt` is a historical session log, not current requirements — treat
`README.md` and this file as the source of truth.

## 1. Orientation

- Read `README.md` and the files in the layer you are about to change before editing.
- Stack: Astro 7, static output, Tailwind 4, no server routes. Node `>=22.23.4`
  (`package.json`); CI uses Node 24.
- Data is localStorage-first. The Supabase path is wired but dormant until both
  `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_ANON_KEY` are set.

| Concern | Where it lives |
|---|---|
| Pages and routes | `src/pages/` (`/`, `/habits`, `/mood`, `/blog`, `/blog/[slug]`, `404`) |
| Pure domain logic | `src/lib/habits.ts`, `src/lib/moods.ts`, `src/lib/contrast.ts`, `src/lib/palette.ts` |
| Storage adapters | `src/lib/habit-store.ts`, `src/lib/mood-store.ts`, `src/lib/supabase.ts` |
| Browser-only rendering | `src/lib/heatmap.ts`, `src/lib/color-picker.ts`, `src/lib/auth.ts` |
| Backup/restore | `src/lib/data-transfer.ts`, `src/components/DataTools.astro` (both tracker pages) |
| Presentation | `src/components/`, `src/layouts/`, `src/styles/global.css` |
| Content | `src/content/blog/*.md`, typed by `src/content.config.ts` |
| Tests | `scripts/verify-*.ts` (plain Node, no test framework) |
| Automation | `.github/workflows/ci.yml`, `.github/workflows/deploy.yml`, `.github/pull_request_template.md` |
| Supabase runbook | `docs/supabase-setup.md` |

## 2. Invariants — do not break these

- **Keep the domain layer pure.** `habits.ts`, `moods.ts`, `contrast.ts`, and
  `palette.ts` import nothing from Astro, Supabase, or the DOM, so they run under
  `node --experimental-strip-types`. Stores import `supabase.ts` lazily via
  `getHabitStore()`/`getMoodStore()` for the same reason. Put new pure logic in
  these modules, not in a page `<script>`.
- **Use local calendar days.** Build day keys with `toLocalDateKey`,
  `parseDateKey`, `addDays`, `monthKeys`, `shiftMonth`. Never derive a day from
  `toISOString().split(...)`: UTC shifts late-evening completions to the next day.
- **Render untrusted text safely.** Use `textContent` for user-supplied strings;
  no `innerHTML` interpolation. `heatmap.ts` is browser-only DOM code shared by
  `/habits` and `/mood`.
- **Preserve storage contracts.** Keep the `localStorage` keys and the
  `HabitStore`/`MoodStore` interfaces stable; `capabilities` is what the UI
  gates on. Signed-out Supabase adapters issue no query at all.
- **Backups only cover browser data.** `data-transfer.ts` must validate a backup
  before any write, and the UI must confirm before replacing existing data. Add
  fixtures in `scripts/verify-data-transfer.ts` when those keys or shapes change.
- **Keep colour in one place.** Design tokens live in `src/styles/global.css`
  for both themes; colours offered to users live in `palette.ts`/`moods.ts`.
  After any colour change, extend `scripts/verify-contrast.ts` so both themes
  are checked.
- **Supabase is dormant.** RLS in `supabase/schema.sql` is the real boundary;
  UI hiding is defense in depth. Never commit keys, and never set
  `PUBLIC_SUPABASE_*` in a build until the schema has been applied — an
  unconfigured site falls back cleanly, a configured site with no tables does not.
- **Stay scoped.** Prefer the smallest coherent change, no unrelated churn.
  Deferred work stays deferred unless the user asks for it.

## 3. Workflow

1. **Understand** — identify which layer the request belongs to and read only
   the relevant files. For multi-file changes, say which files you will touch.
2. **Implement** — make the smallest change that satisfies the request,
   following the invariants above. For new domain logic, add fixtures in the
   matching `scripts/verify-*.ts` in the same change.
3. **Verify** — run `npm run verify` before reporting any code change as done.
   It runs typecheck, build, and all fixtures (including a post-build check that
   required pages exist and internal links resolve) — exactly what CI runs.
   Do not call work complete with a failing check.
4. **Smoke test UI changes** — start the detached dev server
   (`astro dev --background`), check the affected pages (`/`, `/habits`,
   `/mood`, `/blog`), then stop it with `astro dev stop`.
5. **Document** — update `README.md` when behaviour, commands, or layout
   change; keep this file current when conventions or workflow change.
6. **Hand off** — summarise what changed, the verification evidence, and any
   open risks. Fill out `.github/pull_request_template.md` when opening a PR.
   Do not commit or push unless the user asks.

## 4. Commands

```bash
npm ci                      # install from the lockfile
npm run dev                 # foreground dev server, http://localhost:4321
astro dev --background      # detached dev server (preferred for agents)
astro dev status            # status / logs / stop manage that server
npm run verify              # typecheck + build + all fixtures (same as CI)
npm run verify:fixtures     # all fixtures (run after a build)
npm run check               # astro check / TypeScript only
npm run build               # static build only
```

Individual fixtures (useful when narrowing a failure):

```bash
node --experimental-strip-types scripts/verify-habits.ts    # dates, streaks, heatmap
node --experimental-strip-types scripts/verify-store.ts     # habit + mood stores
node --experimental-strip-types scripts/verify-contrast.ts  # WCAG contrast of tokens
node --experimental-strip-types scripts/verify-data-transfer.ts # JSON backup round-trip
node --experimental-strip-types scripts/verify-build.ts     # built pages and internal links
```

`ci.yml` runs `npm run verify` on pushes and pull requests. `deploy.yml`
publishes `master` to GitHub Pages with the Supabase secrets, so keep `master`
green and never land a change that needs manual schema work without noting it.

## 5. Deferred by design

Do not take these on unless explicitly asked:

- Applying `supabase/schema.sql` to a real project and setting the env vars —
  follow `docs/supabase-setup.md` only when explicitly asked.
- Changing `site`/`base` in `astro.config.mjs` for a project Pages deploy.
- Renaming or migrating the existing `localStorage` keys.

## 6. Reference

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)
