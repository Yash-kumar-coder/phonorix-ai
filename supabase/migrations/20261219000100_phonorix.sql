begin;
set local lock_timeout = '5s';
create schema if not exists extensions;
create extension if not exists vector with schema extensions;
set local search_path = pg_catalog, public, extensions;

-- One-time conversion of the empty DocSetly schema. Never cascade.
do $$
declare
  t text;
  occupied boolean;
begin
  foreach t in array array['devices','licences','profiles'] loop
    if to_regclass('public.' || t) is not null then
      execute format('lock table public.%I in access exclusive mode',t);
      execute format('select exists(select from public.%I)',t) into occupied;
      if occupied then raise exception 'Refusing to drop nonempty public.%',t; end if;
    end if;
  end loop;
end $$;
drop table if exists public.devices;
drop table if exists public.licences;
drop table if exists public.profiles;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (length(display_name) <= 100),
  created_at timestamptz not null default now()
);

create function public.phonorix_create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id,display_name)
  values (new.id, left(coalesce(new.raw_user_meta_data->>'name',''),100))
  on conflict (id) do nothing;
  return new;
end $$;
revoke execute on function public.phonorix_create_profile() from public, anon, authenticated;
create trigger phonorix_profile after insert on auth.users
for each row execute function public.phonorix_create_profile();
insert into public.profiles(id,display_name)
select id, left(coalesce(raw_user_meta_data->>'name',''),100) from auth.users
on conflict (id) do nothing;

create table public.products (
  user_id uuid primary key references public.profiles(id) on delete cascade default auth.uid(),
  name text not null check (length(btrim(name)) between 1 and 70),
  description text not null check (length(btrim(description)) between 1 and 200),
  audience text not null check (length(btrim(audience)) between 1 and 200),
  problem text not null check (length(btrim(problem)) between 1 and 200),
  url text not null default '' check (url = '' or (url ~* '^https?://[^[:space:]]+$' and length(url) <= 200)),
  competitors text not null default '' check (length(competitors) <= 200),
  keywords text not null default '' check (length(keywords) <= 200),
  platforms text[] not null default array['Reddit','LinkedIn']
    check (platforms <@ array['Reddit','LinkedIn'] and cardinality(platforms) <= 2),
  embedding vector,
  created_at timestamptz not null default now()
);
create table public.opportunities (
  user_id uuid not null references public.products(user_id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  platform text not null check (platform in ('Reddit','LinkedIn')),
  source_url text not null,
  body text not null,
  rule_note text not null,
  intent_score smallint check (intent_score between 0 and 100),
  embedding vector,
  created_at timestamptz not null default now(),
  primary key (user_id,id),
  unique (user_id,source_url)
);
create table public.drafts (
  user_id uuid not null,
  id uuid not null default gen_random_uuid(),
  opportunity_id uuid not null,
  body text not null check (length(btrim(body)) > 0),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  primary key (user_id,id),
  foreign key (user_id,opportunity_id) references public.opportunities(user_id,id) on delete cascade
);
create index drafts_opportunity on public.drafts(user_id,opportunity_id);
create table public.activity (
  user_id uuid not null references public.profiles(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  draft_id uuid,
  event text not null,
  created_at timestamptz not null default now(),
  primary key (user_id,id),
  foreign key (user_id,draft_id) references public.drafts(user_id,id) on delete cascade
);
create index activity_draft on public.activity(user_id,draft_id);

do $$
declare t text;
begin
  foreach t in array array['profiles','products','opportunities','drafts','activity'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public, anon, authenticated',t);
    execute format('grant select on public.%I to authenticated',t);
    execute format('create policy own_rows on public.%I for all to authenticated using (%I = (select auth.uid())) with check (%I = (select auth.uid()))',
      t, case when t='profiles' then 'id' else 'user_id' end,
      case when t='profiles' then 'id' else 'user_id' end);
  end loop;
end $$;
grant update(display_name) on public.profiles to authenticated;
grant insert(user_id,name,description,audience,problem,url,competitors,keywords,platforms),
      update(user_id,name,description,audience,problem,url,competitors,keywords,platforms)
on public.products to authenticated;
notify pgrst, 'reload schema';
commit;
