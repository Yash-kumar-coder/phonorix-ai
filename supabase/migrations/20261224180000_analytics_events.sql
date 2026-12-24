begin;
set local lock_timeout = '5s';

-- First-party traffic analytics: every visitor event lands here so the
-- owner Waitlist tab can show visitors, clicks, signups and sources
-- without depending on an external analytics dashboard.
-- Anonymous only: a random session id, no email, no IP stored by us.
create table if not exists public.analytics_events (
  id bigint generated always as identity primary key,
  event_type text not null check (
    event_type in ('page_view', 'get_started_click', 'signup', 'waitlist_joined')
  ),
  path text check (length(path) <= 300),
  utm_source text check (length(utm_source) <= 100),
  utm_medium text check (length(utm_medium) <= 100),
  utm_campaign text check (length(utm_campaign) <= 100),
  referrer text check (length(referrer) <= 300),
  session_id text not null check (length(session_id) between 8 and 64),
  created_at timestamptz not null default now()
);

create index if not exists analytics_events_created_idx
  on public.analytics_events (created_at desc);
create index if not exists analytics_events_type_idx
  on public.analytics_events (event_type, created_at desc);

alter table public.analytics_events enable row level security;
revoke all on public.analytics_events from public, anon, authenticated;
grant insert on public.analytics_events to anon, authenticated;
grant select on public.analytics_events to authenticated;

-- Anyone (signed in or not) may record an event; nobody can read,
-- update or delete events through this policy.
create policy analytics_events_insert on public.analytics_events
  for insert to anon, authenticated
  with check (true);

-- Only owner accounts can read the traffic data.
-- Keep in sync with lib/owner.ts.
create policy analytics_events_owner_read on public.analytics_events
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
