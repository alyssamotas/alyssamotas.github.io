---
title: Streak math and the UTC trap
description: A day is a local calendar date, not a timestamp. Here is how that shows up in streak calculations.
pubDate: 2026-11-08
tags: ['javascript', 'dates']
---

The first rule of the heatmap is that a "day" is a local calendar date. The obvious
way to get one is `new Date().toISOString().slice(0, 10)`, and that is wrong: at 11pm
in a positive UTC offset, you get tomorrow's date. A habit marked late at night
lands on the wrong square.

So the domain layer uses one formatter everywhere:

```ts
function toLocalDateKey(date = new Date()): string {
  const pad2 = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}
```

Everything else is derived from that key: `parseDateKey` builds a local midnight
`Date`, `addDays` shifts it, and `monthKeys` fills a month. Streak math then becomes
set membership over strings. The current streak walks backwards from today, or from
yesterday if today is not marked yet; the longest streak sorts the keys and counts
adjacent runs.

Fixtures pin the cases that are easy to get wrong: a streak crossing a month
boundary, a late-evening timestamp, February in a leap year, and a grid that ends
on today with no future days. Because the domain module has no Astro or DOM imports,
those fixtures run in plain Node with type stripping.

The takeaway is small but general: if the user thinks in days, store days. Timestamps
are for `created_at`, not for deciding which square to colour.
