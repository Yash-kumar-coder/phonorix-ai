begin;
set local lock_timeout = '5s';

-- Pre-registration (waitlist) phase: normal users join the waitlist after
-- sign up / sign in; the dashboard stays locked until the owner opens it.
-- One row per user, with the marketing source (UTM) that brought them.
create table if not exists public.waitlist (
  user_id uuid primary key references public.profiles(id) on delete cascade default auth.uid(),
  email text not null check (length(email) between 3 and 320),
  product_name text check (length(product_name) <= 100),
  product_url text check (length(product_url) <= 200),
  product_description text check (length(product_description) <= 500),
  utm_source text check (length(utm_source) <= 100),
  utm_medium text check (length(utm_medium) <= 100),
  utm_campaign text check (length(utm_campaign) <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.waitlist enable row level security;
revoke all on public.waitlist from public, anon, authenticated;
grant select, insert, update on public.waitlist to authenticated;

-- Users manage only their own waitlist row.
create policy waitlist_own_row on public.waitlist
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Owner accounts can read the full list (count, emails, sources).
-- Keep in sync with lib/owner.ts.
create policy waitlist_owner_read on public.waitlist
  for select to authenticated
  using (
    lower(coalesce((select auth.jwt()) ->> 'email', '')) in (
      'yashkumar62011@gmail.com',
      'veerankahanii@gmail.com',
      'madneshwarlogistics@gmail.com'
    )
  );

notify pgrst, 'reload schema';
commit;
