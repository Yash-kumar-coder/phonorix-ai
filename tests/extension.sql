-- Run only in a disposable test database after migrations.
begin;
insert into auth.users(id) values ('10000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002');
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000001';
insert into public.products(user_id,name,description,audience,problem) values(auth.uid(),'Example','test','test','test');
insert into public.opportunities(user_id,id,source_url,body,platform,rule_note,intent_score,published_at)
select auth.uid(),gen_random_uuid(),'https://www.linkedin.com/feed/update/urn:li:activity:'||i||'/','Question?','LinkedIn','rule',50,now() from generate_series(1,12) i;
insert into public.drafts(user_id,opportunity_id,body) select auth.uid(),id,'Advice' from public.opportunities where user_id=auth.uid();
set local role service_role;
do $$
begin
  perform public.extension_action('generate','code',auth.uid());
  assert public.extension_action('connect','code',null,'token') is not null;
  assert public.extension_action('connect','code',null,'token') is null;
  assert public.extension_action('poll','token')->>'job' is null;
  assert public.extension_action('poll','wrong') is null;
end $$;
set local role authenticated;
do $$
declare d uuid; blocked boolean:=false;
begin
  assert not has_table_privilege('authenticated','public.extension_keys','select');
  assert not has_function_privilege('authenticated','public.extension_action(text,text,uuid,text,uuid,text)','execute');
  select id into d from public.drafts limit 1;
  begin
    perform public.queue_linkedin(d,'Stale');
  exception when others then blocked:=true; end;
  assert blocked;
  perform public.review_draft(d,'edit','Advice','Example at example.com');
  blocked:=false;
  begin
    perform public.queue_linkedin(d,'Example at example.com');
  exception when others then blocked:=true; end;
  assert blocked;
  perform public.review_draft(d,'approve','Example at example.com',null);
  perform public.queue_linkedin(id,'Advice') from public.drafts where status='pending';
  assert (select count(*)=11 from public.drafts where linkedin_state='queued');
end $$;
set local role service_role;
do $$
declare d uuid;
begin
  update public.extension_keys set started_at=now()-interval '1 day';
  perform public.extension_action('pause','token');
  assert public.extension_action('poll','token')->>'job' is null;
  perform public.extension_action('resume','token');
  for i in 1..10 loop
    select (public.extension_action('poll','token')->'job'->>'id')::uuid into d;
    assert d is not null;
    assert public.extension_action('claim','token',null,'Different',d) is null;
    assert public.extension_action('claim','token',null,'Advice',d) is not null;
    assert public.extension_action('poll','token')->>'job' is null;
    perform public.extension_action('posted','token',null,null,d);
    perform public.extension_action('posted','token',null,null,d);
    update public.drafts set post_started_at=now()-interval '16 minutes' where id=d;
  end loop;
  assert public.extension_action('poll','token')->>'job' is null;
  assert public.extension_action('advance','',auth.uid()) is null;
  update public.drafts set linkedin_state='failed' where linkedin_state='queued';
  assert public.extension_action('target','',auth.uid(),'{"unit":"days","target":3}')->>'unit'='days';
  assert public.extension_action('advance','',auth.uid()) is null;
  perform public.extension_action('target','',auth.uid(),'{"unit":"comments","target":5}');
  assert public.extension_action('advance','',auth.uid())->>'phase'='2';
  perform public.extension_action('revoke','',auth.uid());
  assert public.extension_action('poll','token') is null;
end $$;
set local role authenticated;
do $$begin
  assert (select count(*)=10 from public.activity where event='posted');
  assert (public.review_inbox(null,'posted',0)->'totals'->0->>'posted')::int=10;
end $$;
set local request.jwt.claim.sub='10000000-0000-4000-8000-000000000002';
do $$begin assert (select count(*)=0 from public.drafts); end $$;
rollback;
