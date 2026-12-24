-- A first-time pairing request must never disconnect an active browser,
-- even when another tab connected after Settings loaded.
create function public.issue_extension_code(p_user uuid,p_hash text,p_replace boolean)
returns timestamptz language plpgsql set search_path='' as $$
declare expiry timestamptz;
begin
  if p_replace then
    perform public.extension_action('generate',p_hash,p_user);
    select expires_at into expiry from public.extension_keys where user_id=p_user;
  else
    insert into public.extension_keys(user_id,code_hash,expires_at)
      values(p_user,p_hash,now()+interval '10 minutes')
      on conflict(user_id) do update set code_hash=excluded.code_hash,
        expires_at=excluded.expires_at,started_at=now()
      where extension_keys.token_hash is null
      returning expires_at into expiry;
  end if;
  return expiry;
end $$;
revoke execute on function public.issue_extension_code(uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.issue_extension_code(uuid,text,boolean) to service_role;
notify pgrst,'reload schema';
