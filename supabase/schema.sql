-- ===========================================================================
-- Habit tracker schema + row level security
--
-- APPLIED MANUALLY. Paste this file into the Supabase SQL editor for your
-- project (Dashboard -> SQL Editor -> New query). Nothing in this repository
-- runs it: there is no migration runner, no CI step, and no script that
-- connects to a database. Review it before applying.
--
-- Reads and writes are limited to the owner address on the policies below.
-- Enabling magic-link sign-in otherwise lets ANY email create an authenticated
-- session, and the anon key ships in the public site JavaScript, so an
-- unauthenticated read would publish the whole habit history. The address must
-- match the one you sign in with, or every query is refused by RLS.
--
-- Also disable "Allow new users to sign up" in Authentication -> Providers if
-- you want sign-in restricted to accounts you created.
-- ===========================================================================
--
create extension if not exists pgcrypto;
--
-- ----------------------------------------------------------------------------
-- Tables
-- ----------------------------------------------------------------------------
--
create table if not exists public.habits (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 1 and 100),
  color      text not null default '#93c5fd',
  created_at timestamptz not null default now()
);
--
create table if not exists public.completions (
  id         uuid primary key default gen_random_uuid(),
  habit_id   uuid not null references public.habits (id) on delete cascade,
  -- Local calendar day (YYYY-MM-DD). One row per habit per day.
  date       date not null,
  created_at timestamptz not null default now(),
  unique (habit_id, date)
);
--
create index if not exists completions_habit_id_idx on public.completions (habit_id);
create index if not exists completions_date_idx on public.completions (date);
--
-- One mood per local calendar day. Levels are ordered 1 (Awful) .. 5 (Great);
-- the labels live in src/lib/moods.ts, not in the database.
--
create table if not exists public.moods (
  id         uuid primary key default gen_random_uuid(),
  date       date not null unique,
  level      smallint not null check (level between 1 and 5),
  created_at timestamptz not null default now(),
  note       text
);
--
-- Mood notes are optional; nullable `note` means "no note". Re-applying this
-- file on an existing project adds the column without touching stored rows.
alter table public.moods add column if not exists note text;
--
-- ----------------------------------------------------------------------------
-- Grants
--
--
-- Policies filter rows; they do not grant table access. Without these, anon and
-- authenticated get PGRST205 ("Could not find the table in the schema cache")
-- even though the tables exist, because PostgREST hides objects the role cannot
-- reach. RLS is still the row-level boundary; these only open the door.
-- ----------------------------------------------------------------------------
--
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.habits, public.completions, public.moods to authenticated;
--
-- An earlier version of this file granted SELECT to anon. Grants are additive,
-- so the read access must be revoked explicitly before the policies below can
-- be the only boundary.
--
revoke all on public.habits, public.completions, public.moods from anon;
--
-- ----------------------------------------------------------------------------
-- Row level security
-- ----------------------------------------------------------------------------
--
alter table public.habits enable row level security;
alter table public.completions enable row level security;
alter table public.moods enable row level security;
--
-- Owner only, for every operation including SELECT. `for all` covers reads as
-- well as writes, so there is no separate read policy. The email claim check
-- keeps any other signed-in account out; `to authenticated` keeps anon out.
--
-- The `drop policy if exists` lines also remove the earlier public-read
-- policies from databases that still carry them.
--
drop policy if exists "habits are publicly readable" on public.habits;
drop policy if exists "completions are publicly readable" on public.completions;
drop policy if exists "owner writes habits" on public.habits;
drop policy if exists "owner writes completions" on public.completions;
drop policy if exists "moods are publicly readable" on public.moods;
drop policy if exists "owner writes moods" on public.moods;
--
--
create policy "owner reads and writes habits"
  on public.habits for all
  to authenticated
  using ((auth.jwt() ->> 'email') = 'redivonaut@gmail.com')
  with check ((auth.jwt() ->> 'email') = 'redivonaut@gmail.com');
--
--
create policy "owner reads and writes completions"
  on public.completions for all
  to authenticated
  using ((auth.jwt() ->> 'email') = 'redivonaut@gmail.com')
  with check ((auth.jwt() ->> 'email') = 'redivonaut@gmail.com');
--
--
create policy "owner reads and writes moods"
  on public.moods for all
  to authenticated
  using ((auth.jwt() ->> 'email') = 'redivonaut@gmail.com')
  with check ((auth.jwt() ->> 'email') = 'redivonaut@gmail.com');
