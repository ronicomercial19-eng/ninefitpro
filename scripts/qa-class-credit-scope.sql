begin;
insert into auth.users(id,email,email_confirmed_at) values('00000000-0000-4000-a000-000000000011','fitpro-qa-guard@example.invalid',now());
insert into public.sp_subscriptions(coach_id,plan_id) select '00000000-0000-4000-a000-000000000011',id from public.sp_plans where aluno_limit is null or aluno_limit>0 limit 1;
insert into auth.users(id,email,email_confirmed_at) values('00000000-0000-4000-a000-000000000014','fitpro-qa-photo@example.invalid',now());
update public.profiles set role='professor' where user_id='00000000-0000-4000-a000-000000000011';
insert into public.athletes(id,coach_id,user_id,name) values('00000000-0000-4000-a000-000000000012','00000000-0000-4000-a000-000000000011','00000000-0000-4000-a000-000000000014','QA');

insert into auth.users(id,email,email_confirmed_at) values('00000000-0000-4000-a000-000000000015','qa-other-coach@example.invalid',now());
update public.profiles set role='professor' where user_id='00000000-0000-4000-a000-000000000015';
set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-4000-a000-000000000015","is_anonymous":false,"role":"authenticated"}';
do $$begin
 perform public.fn_grant_class_credits('00000000-0000-4000-a000-000000000012',1);
 raise exception 'unrelated coach allowed';
exception when insufficient_privilege then null;end$$;
set local request.jwt.claims='{"sub":"00000000-0000-4000-a000-000000000011","is_anonymous":false,"role":"authenticated"}';
do $$begin
 if (public.fn_grant_class_credits('00000000-0000-4000-a000-000000000012',1)->>'ok') is distinct from 'true' then raise exception 'assigned coach denied';end if;
end$$;
select true passed;
rollback;
