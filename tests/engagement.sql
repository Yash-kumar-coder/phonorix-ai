-- Disposable DB only, after all migrations.
begin;
insert into auth.users(id) values ('10000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002');
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
insert into public.products(user_id,name,description,audience,problem,url)
  values(auth.uid(),'Example','test','test','test','https://example.org/product');
insert into public.opportunities(user_id,id,source_url,body,platform,rule_note,intent_score,published_at)
  select auth.uid(),gen_random_uuid(),'https://www.linkedin.com/feed/update/urn:li:activity:'||i||'/','Question?','LinkedIn','rule',50,now() from generate_series(1,2) i;
insert into public.drafts(user_id,opportunity_id,body) select auth.uid(),id,'Advice' from public.opportunities where user_id=auth.uid();
insert into public.extension_keys(user_id,token_hash,phase) values(auth.uid(),'one',2),('10000000-0000-4000-8000-000000000002','two',1);
set local role authenticated;
do $$
declare d uuid; link text;
begin
  assert not has_function_privilege('authenticated','public.extension_metrics(text,uuid,jsonb)','execute');
  assert not has_function_privilege('authenticated','public.product_click(uuid,boolean)','execute');
  select id into d from public.drafts limit 1;
  link:=public.product_link(d)->>'id';
  assert link is not null;
  perform public.review_draft(d,'edit','Advice','Advice https://phonorix-ai.vercel.app/r/'||link);
  assert public.dashboard_extension('pause')->>'paused'='true';
  assert public.dashboard_extension('resume')->>'paused'='false';
end $$;
set local role service_role;
do $$
declare d public.drafts; ticket uuid;
begin
  select * into d from public.drafts where link_id is not null limit 1;
  assert public.product_click(d.link_id,true) is null;
  assert public.extension_metrics('one')->>'job' is null;
  update public.drafts set status='approved',linkedin_state='posted',post_started_at=now();
  insert into public.activity(user_id,draft_id,event) select user_id,id,'posted' from public.drafts;
  assert public.product_click(d.link_id,false)='https://example.org/product';
  assert public.product_click(d.link_id,true)='https://example.org/product';
  assert (select clicks from public.drafts where id=d.id)=1;
  ticket:=(public.extension_metrics('one')->'job'->>'ticket')::uuid;
  assert ticket is not null;
  assert public.extension_metrics('one')->>'job' is null;
  assert public.extension_metrics('two',ticket,'{}')->>'saved'='false';
  assert public.extension_metrics('one',ticket,'{"likes":0}')->>'saved'='true';
  assert public.extension_metrics('one',ticket,'{}')->>'saved'='false';
  update public.drafts set metrics_attempt=now()-interval '16 minutes' where metrics_attempt is not null;
  assert public.extension_metrics('one')->>'job' is not null;
  update public.drafts set metrics_attempt=now()-interval '16 minutes';
  assert public.extension_metrics('one')->>'job' is null;
end $$;
set local role authenticated;
do $$begin
  assert jsonb_array_length(public.engagement_rows())=2;
  assert public.dashboard_extension('status')->>'today'='2';
end $$;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000002';
do $$begin assert public.engagement_rows()='[]'::jsonb;end $$;
rollback;
