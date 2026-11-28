-- ============================================================================
-- Habit tracker schema + row level security
--
-- APPLIED MANUALLY. Paste this file into the Supabase SQL editor for your
-- project (Dashboard -> SQL Editor -> New query). Nothing in this repository
-- runs it: there is no migration runner, no CI step, and no script that
-- connects to a database. Review it before applying.
--
-- Writes are limited to the owner address on the write policies below, because
-- enabling magic-link sign-in otherwise lets ANY email create an authenticated
-- session. The address must match the one you sign in with, or every write is
-- refused by RLS.
--
-- Also disable "Allow new users to sign up" in Authentication -> Providers if
-- you want sign-in restricted to accounts you created.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- Tables
-- ----------------------------------------------------------------------------

create table if not exists public.habits (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 1 and 100),
  color      text not null default '#3b82f6',
  created_at timestamptz not null default now()
);

create table if not exists public.completions (
  id         uuid primary key default gen_random_uuid(),
  habit_id   uuid not null references public.habits (id) on delete cascade,
  -- Local calendar day (YYYY-MM-DD). One row per habit per day.
  date       date not null,
  created_at timestamptz not null default now(),
  unique (habit_id, date)
);

create index if not exists completions_habit_id_idx on public.completions (habit_id);
create index if not exists completions_date_idx on public.completions (date);

-- ----------------------------------------------------------------------------
-- Grants
--
-- Policies filter rows; they do not grant table access. Without these, anon and
-- authenticated get PGRST205 ("Could not find the table in the schema cache")
-- even though the tables exist, because PostgREST hides objects the role cannot
-- reach. RLS is still the row-level boundary; these only open the door.
-- ----------------------------------------------------------------------------

grant usage on schema public to anon, authenticated;
grant select on public.habits, public.completions to anon, authenticated;
grant insert, update, delete on public.habits, public.completions to authenticated;

-- ----------------------------------------------------------------------------
-- Row level security
-- ----------------------------------------------------------------------------

alter table public.habits enable row level security;
alter table public.completions enable row level security;

-- Public read: anyone (anon) may SELECT.
drop policy if exists "habits are publicly readable" on public.habits;
create policy "habits are publicly readable"
  on public.habits for select
  to anon, authenticated
  using (true);

drop policy if exists "completions are publicly readable" on public.completions;
create policy "completions are publicly readable"
  on public.completions for select
  to anon, authenticated
  using (true);

-- Writes: signed in as the owner only.
-- The email claim check keeps any signed-in account from being an owner; the
-- `to authenticated` target keeps anon out entirely.
drop policy if exists "owner writes habits" on public.habits;
create policy "owner writes habits"
  on public.habits for all
  to authenticated
  using ((auth.jwt() ->> 'email') = 'alyssamotas22@gmail.com')
  with check ((auth.jwt() ->> 'email') = 'alyssamotas22@gmail.com');

drop policy if exists "owner writes completions" on public.completions;
create policy "owner writes completions"
  on public.completions for all
  to authenticated
  using ((auth.jwt() ->> 'email') = 'alyssamotas22@gmail.com')
  with check ((auth.jwt() ->> 'email') = 'alyssamotas22@gmail.com');
