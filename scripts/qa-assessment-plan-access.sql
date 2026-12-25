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
 insert into public.physical_assessments(user_id,professor_id) values('00000000-0000-4000-a000-000000000014',auth.uid());
 raise exception 'unassigned';
exception when insufficient_privilege then null;end$$;
reset role;
insert into storage.objects(bucket_id,name) values('plans-pdfs','00000000-0000-4000-a000-000000000012/qa.pdf');
set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-4000-a000-000000000011","is_anonymous":false,"role":"authenticated"}';
insert into public.physical_assessments(user_id,professor_id) values('00000000-0000-4000-a000-000000000014',auth.uid());
set local storage.operation='storage.object.get_authenticated';
do $$begin
 if not exists(select from storage.objects where bucket_id='plans-pdfs' and name='00000000-0000-4000-a000-000000000012/qa.pdf') then raise exception 'download';end if;
end$$;
set local storage.operation='storage.object.sign';
do $$begin
 if exists(select from storage.objects where bucket_id='plans-pdfs' and name='00000000-0000-4000-a000-000000000012/qa.pdf') then raise exception 'sign';end if;
end$$;
select true passed;
rollback;
