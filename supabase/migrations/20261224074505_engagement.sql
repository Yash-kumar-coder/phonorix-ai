begin;
set local lock_timeout = '5s';

-- Reuse the owner-scoped draft and its RLS policies for delivery metrics.
alter table public.drafts
  add column metrics_attempt timestamptz,
  add column metrics_ticket uuid,
  add column metrics_at timestamptz,
  add column engagement jsonb,
  add column link_id uuid unique,
  add column link_target text,
  add column clicks bigint not null default 0;
create index linkedin_refresh on public.drafts(user_id,metrics_attempt) where linkedin_state='posted';

create function public.dashboard_extension(p_action text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare k public.extension_keys;
begin
  if p_action in ('pause','resume') then
    update public.extension_keys set paused=p_action='pause'
      where user_id=auth.uid() and token_hash is not null returning * into k;
  else
    select * into k from public.extension_keys where user_id=auth.uid();
  end if;
  if k.token_hash is null then return jsonb_build_object('connected',false); end if;
  return public.warmup_progress(k) || jsonb_build_object('connected',true,'paused',k.paused,
    'today',(select count(*) from public.activity a join public.drafts d
      on d.user_id=a.user_id and d.id=a.draft_id
      where a.user_id=k.user_id and a.event='posted' and d.linkedin_state='posted'
      and a.created_at>=date_trunc('day',now(),'UTC')));
end $$;

-- A job is reserved on the server, never by client-provided user ID or URL.
create function public.extension_metrics(p_hash text,p_ticket uuid default null,p_report jsonb default null)
returns jsonb language plpgsql set search_path='' as $$
declare k public.extension_keys; job jsonb;
begin
  select * into k from public.extension_keys where token_hash=p_hash for update;
  if not found then return null; end if;
  if k.paused then return '{"paused":true}'::jsonb; end if;
  if p_ticket is not null then
    update public.drafts set metrics_at=now(),metrics_ticket=null,engagement=p_report
      where user_id=k.user_id and linkedin_state='posted' and status='approved'
      and metrics_ticket=p_ticket and metrics_attempt>now()-interval '5 minutes'
      and metrics_attempt>=k.started_at;
    return jsonb_build_object('saved',found);
  end if;
  if exists(select from public.drafts where user_id=k.user_id and metrics_attempt>now()-interval '15 minutes')
    then return '{}'::jsonb; end if;
  update public.drafts d set metrics_ticket=gen_random_uuid(),metrics_attempt=now()
    from public.opportunities o where o.user_id=k.user_id and o.id=d.opportunity_id and o.platform='LinkedIn'
    and d.user_id=k.user_id and d.id=(
      select id from public.drafts where user_id=k.user_id and linkedin_state='posted' and status='approved'
        and (metrics_attempt is null or metrics_attempt<=now()-interval '24 hours')
      order by metrics_attempt nulls first,post_started_at limit 1)
    returning jsonb_build_object('ticket',d.metrics_ticket,'text',d.body,'url',o.source_url) into job;
  return jsonb_build_object('job',job);
end $$;

-- Freeze the saved product destination before the founder reviews the final text.
create function public.product_link(p_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  update public.drafts d set link_id=coalesce(link_id,gen_random_uuid()),link_target=coalesce(link_target,p.url)
    from public.products p where d.user_id=auth.uid() and p.user_id=d.user_id and d.id=p_id
      and d.status='pending' and p.url ~ '^https?://[[:alnum:]][[:alnum:].-]*[.][[:alpha:]]{2,}([/?#][^[:space:]]*)?$'
      and p.url !~* '^https?://phonorix-ai[.]vercel[.]app([/?#]|$)'
      and not exists(select from public.extension_keys k join public.opportunities o on o.user_id=k.user_id
        where k.user_id=d.user_id and k.phase=1 and k.token_hash is not null and o.id=d.opportunity_id and o.platform='LinkedIn')
    returning jsonb_build_object('id',d.link_id,'url',d.link_target) into result;
  return result;
end $$;

create function public.product_click(p_id uuid,p_count boolean) returns text
language plpgsql set search_path='' as $$
declare target text;
begin
  select link_target into target from public.drafts where link_id=p_id and status='approved'
    and strpos(body,'https://phonorix-ai.vercel.app/r/'||p_id::text)>0;
  if found and p_count then
    update public.drafts set clicks=clicks+1 where link_id=p_id;
  end if;
  return target;
end $$;

create function public.engagement_rows() returns jsonb
language sql stable security invoker set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',d.id,'platform',o.platform,'url',o.source_url,'title',left(o.body,160),
    'date',a.created_at,'published',o.published_at,'comment',d.comment_url,
    'metrics',d.engagement,'updated',d.metrics_at,
    'clicks',case when strpos(d.body,'https://phonorix-ai.vercel.app/r/'||d.link_id::text)>0 then d.clicks end
  ) order by a.created_at desc),'[]'::jsonb)
  from public.drafts d join public.opportunities o on o.user_id=d.user_id and o.id=d.opportunity_id
  join public.activity a on a.user_id=d.user_id and a.draft_id=d.id and a.event='posted'
  where d.user_id=(select auth.uid()) and d.status='approved'
    and (d.linkedin_state='posted' or d.reddit_comment is not null);
$$;
revoke execute on function public.dashboard_extension(text), public.product_link(uuid),public.engagement_rows() from public,anon;
grant execute on function public.dashboard_extension(text), public.product_link(uuid),public.engagement_rows() to authenticated;
revoke execute on function public.extension_metrics(text,uuid,jsonb),public.product_click(uuid,boolean) from public,anon,authenticated;
grant execute on function public.extension_metrics(text,uuid,jsonb),public.product_click(uuid,boolean) to service_role;
create or replace function public.review_inbox(p_platform text,p_status text,p_offset integer)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(i) from (
      select d.id, o.platform, o.source_url, o.body, o.rule_note, o.intent_score,
        o.published_at,d.engagement,
        case when strpos(d.body,'https://phonorix-ai.vercel.app/r/'||d.link_id::text)>0 then d.clicks end as clicks,
        d.linkedin_state,d.comment_url,d.delivery_note,d.body as reply, d.status, (d.reddit_comment is not null or coalesce(d.linkedin_state='posted',false)) as posted,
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
notify pgrst,'reload schema';
commit;
