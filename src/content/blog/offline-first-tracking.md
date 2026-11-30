---
title: Tracking habits without a backend
description: Why the habit and mood trackers start in localStorage, and what that changes about the design.
pubDate: 2026-10-18
tags: ['local-first', 'habits']
---

The trackers on this site work with no account and no network. That is not a fallback
mode — it is the default. The data lives in `localStorage` under three keys, and the
same store interface can be swapped for a Supabase-backed one later.

That constraint shapes the code in a useful way. The domain logic has no idea where
data is stored: `habits.ts` and `moods.ts` are pure functions that run under plain
Node, and the stores expose one interface with capability flags. The UI asks
`canWrite` before offering a control instead of guessing from the environment.

It also changes what "done" means. A clear streak cannot be recovered from a server,
so there is an export/import control on both tracker pages. A JSON file is a boring
backup format, but it is readable, small, and works forever.

The nice side effect is that the site is honest about its data. Signed out, the
Supabase adapter issues no query at all: there is no half-visible state where a
request fails quietly in the background. Either the browser owns the data, or an
authenticated owner does.

If you are building something similar, start with the local adapter and keep the
storage layer behind a small interface. Adding a backend later is then a factory
change, not a rewrite.
