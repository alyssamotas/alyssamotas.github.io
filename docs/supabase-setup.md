# Supabase setup (one-time, manual)

The site is local-first by default. Supabase is only used when **both**
`PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_ANON_KEY` are present at build time;
otherwise the stores stay in localStorage and no network request is made.

Do the steps below in order. The important part is step 4: the tables are protected
by row level security, so setting the env vars before the schema exists gives you a
site that looks configured but cannot read or write anything.

## 1. Project and auth

1. Create a Supabase project (or use an existing one you control).
2. In **Authentication → Providers → Email**, enable email and magic-link sign-in.
3. Disable **Allow new users to sign up**. Otherwise any email can create a session;
   RLS is what keeps those sessions out, but there is no reason to allow them.
4. In **Authentication → URL Configuration**, add the deployed origin
   (`https://redivonaut.github.io`) and `http://localhost:4321` as allowed redirect
   URLs. Set the site URL to the deployed origin.

## 2. Set the owner address

`supabase/schema.sql` hardcodes one email in the three RLS policies. Change every
occurrence to the address you will actually sign in with. If that address does not
match the email claim in the session, every query is refused and the site will look
empty rather than broken.

## 3. Apply the schema

Paste `supabase/schema.sql` into **SQL Editor → New query** and run it. It creates
`habits`, `completions`, and `moods`, grants access to `authenticated`, revokes
anonymous access, and installs owner-only policies for all operations including
SELECT. Nothing in CI or the build applies this file.

The statements are safe to run once. If you change the owner address later, drop the
three `owner reads and writes ...` policies first, update the email, and run the
file again — `create policy` has no `if not exists` form:

```sql
drop policy if exists "owner reads and writes habits" on public.habits;
drop policy if exists "owner reads and writes completions" on public.completions;
drop policy if exists "owner reads and writes moods" on public.moods;
```

## 4. Configure the site

For production, add both values as repository secrets in **Settings → Secrets and
variables → Actions**, then let `deploy.yml` rebuild the site:

- `PUBLIC_SUPABASE_URL`
- `PUBLIC_SUPABASE_ANON_KEY`

For local development, copy `.env.example` to `.env` and fill in the same two keys.
The anon key is meant to ship in client-side JavaScript; it is not a secret in the
usual sense. The RLS policies, not the key, are the boundary.

## 5. Verify

1. With no session, `/habits` and `/mood` should show the sign-in prompt and no
   queries should appear in the Supabase logs.
2. Sign in with the magic link. Create a habit, toggle a day, and set a mood.
3. Check that the three tables contain the rows and that a different signed-in
   account sees none of them.

Common symptoms:

- `PGRST205` ("could not find the table in the schema cache"): the tables exist but
  the grants in step 3 were not applied.
- Empty lists after signing in: the policy email does not match the session email.
- `Sign in to change habits.`: there is no active session, which is expected when
  signed out.

## Rollback

Remove both secrets and redeploy (or delete the two lines from `.env`). The site
returns to local mode. Note that rows written to Supabase are **not** copied back
into the browser; the export/import controls only cover localStorage data.
