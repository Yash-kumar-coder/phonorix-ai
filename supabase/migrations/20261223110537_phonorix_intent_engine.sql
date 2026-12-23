begin;
set local lock_timeout = '5s';

-- Existing users can keep saving product fields but cannot reset scan limits.
alter table public.products add column last_scan_at timestamptz, add column scan_message text;
alter table public.drafts add column post_started_at timestamptz, add column reddit_comment text;
create index products_scan_due on public.products(last_scan_at nulls first);
create index drafts_inbox on public.drafts(user_id, created_at desc, id);
create index opportunities_unscored on public.opportunities(user_id, created_at) where intent_score is null;

-- Only the server can claim work, score posts and confirm Reddit responses.
grant select, update(last_scan_at,scan_message) on public.products to service_role;
grant select, insert, update on public.opportunities, public.drafts to service_role;
grant insert on public.activity to service_role;

create function public.claim_scan(p_user uuid) returns jsonb
language sql set search_path = '' as $$
  update public.products p set last_scan_at = now(), scan_message = null
  where p.user_id = (
    select user_id from public.products
    where (p_user is null or user_id = p_user) and cardinality(platforms) > 0
      and (last_scan_at is null or last_scan_at <= now() -
        case when p_user is null then interval '22 hours' else interval '10 minutes' end)
    order by last_scan_at nulls first, user_id
    limit 1 for update skip locked
  ) returning to_jsonb(p) - 'embedding';
$$;

-- Shared between serverless instances, including scheduled and manual requests.
create table public.reddit_limit (
  singleton boolean primary key default true check (singleton),
  available_at timestamptz not null default now()
);
insert into public.reddit_limit default values;
alter table public.reddit_limit enable row level security;
revoke all on public.reddit_limit from public, anon, authenticated;
grant select, update on public.reddit_limit to service_role;

create function public.reddit_slot(p_seconds integer, p_backoff boolean) returns boolean
language sql set search_path = '' as $$
  with slot as (
    update public.reddit_limit
    set available_at = greatest(available_at, now() + make_interval(secs => p_seconds))
    where p_backoff or available_at <= now() returning 1
  ) select exists(select from slot);
$$;

-- Below-threshold rows keep the URL and score for deduplication, never a draft.
create function public.score_opportunity(p_user uuid, p_id uuid, p_score integer, p_reply text)
returns void language plpgsql set search_path = '' as $$
begin
  if p_score is null or p_score not between 0 and 100 then raise exception 'Invalid score'; end if;
  update public.opportunities set intent_score = p_score
    where user_id = p_user and id = p_id and intent_score is null;
  if found and p_score >= 50 then
    insert into public.drafts(user_id,opportunity_id,body) values (p_user,p_id,p_reply);
  end if;
end $$;

-- Reserve before sending. An ambiguous network failure must never resend a comment.
create function public.reddit_delivery(p_user uuid, p_id uuid, p_expected text, p_comment text)
returns text language plpgsql set search_path = '' as $$
declare url text;
begin
  update public.drafts d set post_started_at = coalesce(d.post_started_at, now()),
    reddit_comment = p_comment
  from public.opportunities o
  where d.user_id = p_user and d.id = p_id and d.body = p_expected
    and d.status = 'approved' and d.reddit_comment is null
    and (d.post_started_at is null) = (p_comment is null)
    and o.user_id = d.user_id and o.id = d.opportunity_id and o.platform = 'Reddit'
  returning o.source_url into url;
  if found and p_comment is not null then
    insert into public.activity(user_id,draft_id,event) values (p_user,p_id,'posted');
  end if;
  return url;
end $$;

revoke execute on function public.claim_scan(uuid), public.reddit_slot(integer,boolean),
  public.score_opportunity(uuid,uuid,integer,text), public.reddit_delivery(uuid,uuid,text,text)
  from public, anon, authenticated;
grant execute on function public.claim_scan(uuid), public.reddit_slot(integer,boolean),
  public.score_opportunity(uuid,uuid,integer,text), public.reddit_delivery(uuid,uuid,text,text)
  to service_role;

-- Compare the exact displayed text, so another tab cannot approve an unseen edit.
create function public.review_draft(p_id uuid,p_action text,p_expected text,p_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare owner_id uuid := auth.uid();
begin
  if p_action is null or p_action not in ('approve','reject','edit') or
     (p_action = 'edit' and (p_body is null or p_body !~ '[^[:space:]]' or length(p_body) > 1500))
  then raise exception 'Invalid review'; end if;

  update public.drafts set
    body = case when p_action = 'edit' then btrim(p_body) else body end,
    status = case p_action when 'approve' then 'approved' when 'reject' then 'rejected' else 'pending' end
  where user_id = owner_id and id = p_id and status = 'pending' and body = p_expected;
  if not found then raise exception 'Draft unavailable or changed'; end if;
  insert into public.activity(user_id,draft_id,event) values
    (owner_id,p_id,case p_action when 'approve' then 'approved' when 'reject' then 'rejected' else 'edited' end);
end $$;

create function public.review_inbox(p_platform text,p_status text,p_offset integer)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(i) from (
      select d.id, o.platform, o.source_url, o.body, o.rule_note, o.intent_score,
        d.body as reply, d.status, d.reddit_comment is not null as posted,
        d.post_started_at is not null and d.reddit_comment is null as posting
      from public.drafts d join public.opportunities o on o.user_id = d.user_id and o.id = d.opportunity_id
      where d.user_id = (select auth.uid())
        and (p_platform is null or o.platform = p_platform)
        and (p_status is null or d.status = p_status or (p_status = 'posted' and d.reddit_comment is not null))
      order by d.created_at desc, d.id limit 20 offset greatest(p_offset,0)
    ) i), '[]'::jsonb),
    'totals', coalesce((select jsonb_agg(t) from (
      select o.platform, count(*) filter (where d.status = 'pending') as pending,
        count(*) filter (where d.status = 'approved') as approved,
        count(*) filter (where d.status = 'rejected') as rejected,
        count(d.reddit_comment) as posted
      from public.drafts d join public.opportunities o on o.user_id = d.user_id and o.id = d.opportunity_id
      where d.user_id = (select auth.uid()) group by o.platform
    ) t), '[]'::jsonb)
  );
$$;
revoke execute on function public.review_inbox(text,text,integer), public.review_draft(uuid,text,text,text)
  from public, anon;
grant execute on function public.review_inbox(text,text,integer), public.review_draft(uuid,text,text,text)
  to authenticated;
notify pgrst, 'reload schema';
commit;
