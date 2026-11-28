# OMC Command Cheatsheet

Pick by what you have, cheapest first.

| You have | Run |
|---|---|
| A vague wish-list ("make it better", a pile of UI complaints) | `/oh-my-claudecode:sharpen` |
| A fuzzy product idea you want interviewed into a spec | `/oh-my-claudecode:deep-interview` |
| A clear goal, need a step-by-step plan | `/oh-my-claudecode:plan` |
| A plan that should be reviewed before coding (architect + critic) | `/oh-my-claudecode:ralplan` |
| An approved plan, build it end-to-end | `/oh-my-claudecode:autopilot` |
| One focused change, no plan needed | just ask, or `/oh-my-claudecode:execute` |
| A repeatable workflow worth keeping | `/oh-my-claudecode:skillify` |
| "Where does this stand?" after a break | `/oh-my-claudecode:recall` |

## Rules of thumb

- **Sharpen before planning.** `/plan` assumes you know the target; `/sharpen` is for finding it. Use it on any wish-list, and let it surface the one real fork (e.g. "colour picker is a data-model change, not styling").
- **Split an idea before building it.** Same files + same review = one issue. Different kind of work, or a different decision-maker, = separate issue.
- **Branch at the start of a unit of work you can't finish in one sitting.** `master` deploys on push here, so anything merged is live. Small typo → straight to master; feature or schema change → branch + PR so CI runs first.
- **OMC planning skills produce plans, not GitHub issues.** Issues come from conversation; the skills decide what to build, not how to file it.

## This repo's own commands

```bash
npm run dev        # http://localhost:4321
npm run check      # astro check / TypeScript
npm run build      # static output into dist/
node --experimental-strip-types scripts/verify-habits.ts
node --experimental-strip-types scripts/verify-store.ts
node --experimental-strip-types scripts/verify-contrast.ts
```

Full layout and deploy notes live in `README.md`.
