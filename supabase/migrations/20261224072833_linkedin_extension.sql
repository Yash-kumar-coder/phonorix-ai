begin;
set local lock_timeout = '5s';

create table public.extension_keys (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  code_hash text unique,
  expires_at timestamptz,
  token_hash text unique,
  started_at timestamptz not null default now(),
  target integer not null default 5 check(target between 1 and 365),
  unit text not null default 'comments' check(unit in ('days','comments')),
  phase integer not null default 1 check(phase in (1,2)),
  paused boolean not null default false
);
alter table public.extension_keys enable row level security;
revoke all on public.extension_keys from public,anon,authenticated;
grant select,insert,update,delete on public.extension_keys to service_role;

alter table public.opportunities add column published_at timestamptz;

-- An approved draft is immutable. A null delivery state means manual sharing only.
alter table public.drafts
  add column linkedin_state text check (linkedin_state in ('queued','sending','posted','failed')),
  add column warmup boolean,
  add column queued_at timestamptz,
  add column comment_url text,
  add column delivery_note text;
create index linkedin_queue on public.drafts(user_id,queued_at) where linkedin_state is not null;

create function public.queue_linkedin(p_id uuid,p_expected text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); first_phase boolean;
begin
  select phase=1 into first_phase from public.extension_keys where user_id=uid and token_hash is not null and not paused for update;
  if not found then raise exception 'Connect or resume the extension first'; end if;
  perform public.review_draft(p_id,'approve',p_expected,null);
  update public.drafts d set linkedin_state='queued',queued_at=now(),warmup=first_phase
  from public.opportunities o join public.products p on p.user_id=o.user_id where d.user_id=uid and d.id=p_id and o.user_id=uid
    and d.opportunity_id=o.id and o.platform='LinkedIn' and o.intent_score>=50
    and (not first_phase or (o.published_at between now()-interval '72 hours' and now()
      and strpos(lower(d.body),lower(btrim(p.name)))=0
      and d.body !~* '(https?:|www[.]|[[:alnum:]-]+[.][[:alpha:]]{2,}|@|our (product|tool|app)|my (product|tool|app))'))
    and o.source_url ~ '^https://www[.]linkedin[.]com/feed/update/urn:li:(activity|ugcPost|share):[0-9]+/$';
  if not found then raise exception 'Check freshness, product mentions and links'; end if;
end $$;
revoke execute on function public.queue_linkedin(uuid,text) from public,anon;
grant execute on function public.queue_linkedin(uuid,text) to authenticated;

-- Service only. Lock the connection before approval, rotation, pause or dispatch.
create function public.warmup_progress(k public.extension_keys) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('unit',k.unit,'target',k.target,'phase',k.phase,'progress',
    case when k.unit='days' then count(distinct (post_started_at at time zone 'UTC')::date)
    else count(*) end)
  from public.drafts where user_id=k.user_id and warmup and linkedin_state='posted' and post_started_at>=k.started_at;
$$;
revoke execute on function public.warmup_progress(public.extension_keys) from public,anon,authenticated;
grant execute on function public.warmup_progress(public.extension_keys) to service_role;

create function public.extension_action(p_action text,p_hash text,p_user uuid default null,
  p_value text default null,p_id uuid default null,p_url text default null) returns jsonb
language plpgsql set search_path = '' as $$
declare k public.extension_keys; job jsonb; attempts int; confirmed int; last_attempt timestamptz;
begin
  if p_action in ('generate','revoke','status','target','advance') then
    if p_user is null then return null; end if;
    select * into k from public.extension_keys where user_id=p_user for update;
    if p_action in ('target','advance') then
      if k.token_hash is null or k.phase<>1 then return null; end if;
      if p_action='target' then
        update public.extension_keys set target=(p_value::jsonb->>'target')::int,unit=p_value::jsonb->>'unit'
          where user_id=p_user returning * into k;
      else
        if (public.warmup_progress(k)->>'progress')::int<k.target or exists(
          select from public.drafts where user_id=p_user and linkedin_state in ('queued','sending')
        ) then return null; end if;
        update public.extension_keys set phase=2 where user_id=p_user returning * into k;
      end if;
    end if;
    if p_action in ('status','target','advance') then
      return public.warmup_progress(k) || jsonb_build_object('connected',k.token_hash is not null,'paused',coalesce(k.paused,false));
    end if;
    delete from public.extension_keys where user_id=p_user;
    update public.drafts set linkedin_state='failed',delivery_note='Connection revoked'
      where user_id=p_user and linkedin_state in ('queued','sending');
    if p_action='generate' then
      insert into public.extension_keys(user_id,code_hash,expires_at) values(p_user,p_hash,now()+interval '10 minutes');
    end if;
    return '{}'::jsonb;
  end if;
  if p_action='connect' then
    update public.extension_keys set token_hash=p_value,code_hash=null,expires_at=null
      where code_hash=p_hash and expires_at>now() returning * into k;
  else
    select * into k from public.extension_keys where token_hash=p_hash for update;
  end if;
  if k.user_id is null then return null; end if;
  if p_action in ('pause','resume','restricted') then
    update public.extension_keys set paused=p_action<>'resume' where user_id=k.user_id returning * into k;
  end if;
  if p_action in ('posted','failed','restricted') then
    update public.drafts set linkedin_state=case when p_action='posted' then 'posted' else 'failed' end,
      comment_url=case when p_action='posted' then p_url end, delivery_note=p_value
      where user_id=k.user_id and id=p_id and status='approved' and linkedin_state='sending';
    if found then
      insert into public.activity(user_id,draft_id,event)
        values(k.user_id,p_id,case when p_action='posted' then 'posted' else 'failed' end);
    end if;
  end if;
  select count(*), count(*) filter(where linkedin_state='posted'),max(post_started_at)
    into attempts,confirmed,last_attempt from public.drafts
    where user_id=k.user_id and linkedin_state is not null and post_started_at>now()-interval '24 hours';
  if p_action in ('poll','claim') then
    -- A browser crash can leave an ambiguous submission. Never send it again.
    update public.drafts set linkedin_state='failed',delivery_note='Delivery unconfirmed'
      where user_id=k.user_id and linkedin_state='sending' and post_started_at<now()-interval '10 minutes';
    if found then
      update public.extension_keys set paused=true where user_id=k.user_id returning * into k;
    end if;
    update public.drafts d set linkedin_state='failed',delivery_note='Warmup post expired'
      from public.opportunities o where d.user_id=k.user_id and d.linkedin_state='queued' and d.warmup
      and o.user_id=d.user_id and o.id=d.opportunity_id and o.published_at<now()-interval '72 hours';
  end if;
  if not k.paused and p_action='poll' and attempts<10 and
     (last_attempt is null or last_attempt<=now()-interval '15 minutes') then
    select jsonb_build_object('id',d.id,'text',d.body,'url',o.source_url) into job
      from public.drafts d join public.opportunities o on d.opportunity_id=o.id and o.user_id=d.user_id
      where d.user_id=k.user_id and d.status='approved' and d.linkedin_state='queued'
      and o.platform='LinkedIn' order by d.queued_at limit 1;
  elsif p_action='claim' then
    if k.paused or attempts>=10 or last_attempt>now()-interval '15 minutes' then return null; end if;
    update public.drafts set linkedin_state='sending',post_started_at=now()
      where user_id=k.user_id and id=p_id and status='approved' and linkedin_state='queued' and body=p_value;
    if not found then return null; end if;
  end if;
  return public.warmup_progress(k) || jsonb_build_object('paused',k.paused,'count',confirmed,'attempts',attempts,'job',job);
end $$;
revoke execute on function public.extension_action(text,text,uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.extension_action(text,text,uuid,text,uuid,text) to service_role;

create or replace function public.review_inbox(p_platform text,p_status text,p_offset integer)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(i) from (
      select d.id, o.platform, o.source_url, o.body, o.rule_note, o.intent_score,
        o.published_at,d.linkedin_state,d.comment_url,d.delivery_note,d.body as reply, d.status, (d.reddit_comment is not null or coalesce(d.linkedin_state='posted',false)) as posted,
        d.post_started_at is not null and o.platform='Reddit' and d.reddit_comment is null as posting
      from public.drafts d join public.opportunities o on o.user_id = d.user_id and o.id = d.opportunity_id
      where d.user_id = (select auth.uid())
        and (p_platform is null or o.platform = p_platform)
        and (p_status is null or d.status = p_status or (p_status = 'posted' and (d.reddit_comment is not null or coalesce(d.linkedin_state='posted',false))))
      order by d.created_at desc, d.id limit 20 offset greatest(p_offset,0)
    ) i), '[]'::jsonb),
    'totals', coalesce((select jsonb_agg(t) from (
      select o.platform, count(*) filter (where d.status = 'pending') as pending,
        count(*) filter (where d.status = 'approved') as approved,
        count(*) filter (where d.status = 'rejected') as rejected,
        count(*) filter(where d.reddit_comment is not null or d.linkedin_state='posted') as posted
      from public.drafts d join public.opportunities o on o.user_id = d.user_id and o.id = d.opportunity_id
      where d.user_id = (select auth.uid()) group by o.platform
    ) t), '[]'::jsonb)
  );
$$;
notify pgrst, 'reload schema';
commit;
