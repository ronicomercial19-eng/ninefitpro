create or replace function public.fn_fitpro_verify_push(p_token text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(length(p_token) between 32 and 256 and exists(
    select 1 from vault.decrypted_secrets
    where name = 'PUSH_DISPATCH_SECRET'
      and sha256(convert_to(decrypted_secret,'UTF8')) = sha256(convert_to(p_token,'UTF8'))
  ),false)
$$;
revoke all on function public.fn_fitpro_verify_push(text) from public,anon,authenticated;
grant execute on function public.fn_fitpro_verify_push(text) to service_role;
