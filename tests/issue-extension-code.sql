-- Disposable database only, after all migrations.
begin;
insert into auth.users(id) values ('10000000-0000-4000-8000-000000000001');
set local role service_role;
do $$
declare u uuid:='10000000-0000-4000-8000-000000000001';
begin
  assert not has_function_privilege('authenticated','public.issue_extension_code(uuid,text,boolean)','execute');
  assert not has_function_privilege('anon','public.issue_extension_code(uuid,text,boolean)','execute');
  assert public.issue_extension_code(u,'digest1',false)=now()+interval '10 minutes';
  assert public.issue_extension_code(u,'digest2',false)=now()+interval '10 minutes';
  assert public.extension_action('connect','digest1',null,'token') is null;
  assert public.extension_action('connect','digest2',null,'token') is not null;
  assert public.issue_extension_code(u,'digest3',false) is null;
  assert public.extension_action('poll','token') is not null;
  assert public.issue_extension_code(u,'digest4',true)=now()+interval '10 minutes';
  assert public.extension_action('poll','token') is null;
  update public.extension_keys set expires_at=now()-interval '1 second' where user_id=u;
  assert public.extension_action('connect','digest4',null,'token') is null;
end $$;
rollback;
