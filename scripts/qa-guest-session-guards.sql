begin;
set local role authenticated;
set local request.jwt.claims='{"role":"authenticated","sub":"00000000-0000-4000-a000-000000000011","is_anonymous":true}';
do $$begin
 if exists (select from public.plans) then raise exception 'guest catalog'; end if;
 if exists (select from public.ai_chat_messages) then raise exception 'guest chat'; end if;
end$$;
reset role;
select count(*) policies from pg_policies where schemaname='public' and policyname='fitpro_no_guest_identity';rollback;
