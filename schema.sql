-- Design for a new Supabase project. Writes reserved for trusted server code.
create extension if not exists vector;
create table public.users (id uuid primary key references auth.users on delete cascade,
 approval_required boolean not null default true check (approval_required));
create table products (id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.users on delete cascade,
 description text not null, profile jsonb, embedding vector(1536));
create table opportunities (id uuid primary key default gen_random_uuid(), product_id uuid not null references products on delete cascade,
 platform text not null check (platform in ('Reddit','LinkedIn')), source_url text not null, question text not null,
 intent smallint not null check (intent between 0 and 100), rule_note text not null, unique(product_id,source_url));
create table drafts (id uuid primary key default gen_random_uuid(), product_id uuid not null references products on delete cascade,
 opportunity_id uuid references opportunities on delete cascade, body text not null, platform text not null check (platform in ('Reddit','LinkedIn')),
 status text not null default 'pending' check (status in ('pending','approved','rejected')));
create table activity (id uuid primary key default gen_random_uuid(), draft_id uuid not null references drafts on delete cascade,
 event text not null, metrics jsonb, created_at timestamptz default now());
create table waitlist (email text primary key, created_at timestamptz default now());
alter table public.users enable row level security;
alter table products enable row level security;
alter table opportunities enable row level security;
alter table drafts enable row level security;
alter table activity enable row level security;
alter table waitlist enable row level security;
create policy own_user on public.users for select to authenticated using (id=auth.uid());
create policy own_product on products for select to authenticated using (owner_id=auth.uid());
create policy own_questions on opportunities for select to authenticated using (product_id in (select id from products));
create policy own_drafts on drafts for select to authenticated using (product_id in (select id from products));
create policy own_activity on activity for select to authenticated using (draft_id in (select id from drafts));
alter publication supabase_realtime add table opportunities,drafts,activity;
