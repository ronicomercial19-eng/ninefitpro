begin;
insert into auth.users(id,email,email_confirmed_at) values('00000000-0000-4000-a000-000000000011','fitpro-qa-guard@example.invalid',now());
insert into public.sp_subscriptions(coach_id,plan_id) select '00000000-0000-4000-a000-000000000011',id from public.sp_plans where aluno_limit is null or aluno_limit>0 limit 1;
insert into auth.users(id,email,email_confirmed_at) values('00000000-0000-4000-a000-000000000014','fitpro-qa-photo@example.invalid',now());
update public.profiles set role='professor' where user_id='00000000-0000-4000-a000-000000000011';
insert into public.athletes(id,coach_id,user_id,name) values('00000000-0000-4000-a000-000000000012','00000000-0000-4000-a000-000000000011','00000000-0000-4000-a000-000000000014','QA');

insert into public.student_photos(athlete_id,photo_url,photo_type,consented_at,share_with_coach) values ('00000000-0000-4000-a000-000000000012','00000000-0000-4000-a000-000000000012/qa.png','frente',now(),true);
insert into storage.objects(bucket_id,name) values('student-photos','00000000-0000-4000-a000-000000000012/qa.png');
set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-4000-a000-000000000011","is_anonymous":false,"role":"authenticated"}';
set local storage.operation='storage.object.get_authenticated';
do $$begin
 if not exists(select from storage.objects where bucket_id='student-photos' and name='00000000-0000-4000-a000-000000000012/qa.png') then raise exception 'coach view';end if;
end$$;
set local storage.operation='storage.object.sign';
do $$begin
 if exists(select from storage.objects where bucket_id='student-photos' and name='00000000-0000-4000-a000-000000000012/qa.png') then raise exception 'signing';end if;
end$$;
set local request.jwt.claims='{"sub":"00000000-0000-4000-a000-000000000014","is_anonymous":false,"role":"authenticated"}';
set local storage.operation='storage.object.get_authenticated';
update public.student_photos set share_with_coach=false where athlete_id='00000000-0000-4000-a000-000000000012';
set local request.jwt.claims='{"sub":"00000000-0000-4000-a000-000000000011","is_anonymous":false,"role":"authenticated"}';
do $$begin
 if exists(select from storage.objects where bucket_id='student-photos' and name='00000000-0000-4000-a000-000000000012/qa.png') then raise exception 'consent withdrawal';end if;
end$$;
select true passed;
rollback;
