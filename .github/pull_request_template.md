## What changed

<!-- One or two sentences. Link the issue/task if there is one. -->

## Verification

- [ ] `npm run verify` passes locally (typecheck + build + fixtures)
- [ ] New or changed logic has a fixture in `scripts/verify-*.ts`
- [ ] UI changes were smoke-tested with `astro dev --background` and stopped afterwards

## Checklist

- [ ] `README.md` updated if behaviour, commands, or layout changed
- [ ] `AGENTS.md` updated if conventions or the workflow changed
- [ ] Colours/design tokens checked with `scripts/verify-contrast.ts` if touched
- [ ] `localStorage` keys and store interfaces unchanged (or migration described)
- [ ] No Supabase keys in the diff; no env/schema change needed, or steps documented
- [ ] Deferred work left out of scope and noted below if relevant

## Notes / follow-ups

<!-- Risks, manual steps, or things intentionally left for later. -->
