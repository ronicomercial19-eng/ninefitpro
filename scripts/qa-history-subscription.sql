begin;
insert into auth.users(id,email,email_confirmed_at) values('00000000-0000-4000-a000-000000000011','fitpro-qa-guard@example.invalid',now());
insert into public.sp_subscriptions(coach_id,plan_id) select '00000000-0000-4000-a000-000000000011',id from public.sp_plans where aluno_limit is null or aluno_limit>0 limit 1;
insert into auth.users(id,email,email_confirmed_at) values('00000000-0000-4000-a000-000000000014','fitpro-qa-photo@example.invalid',now());
update public.profiles set role='professor' where user_id='00000000-0000-4000-a000-000000000011';

insert into auth.users(id,email,email_confirmed_at) values('00000000-0000-4000-a000-000000000015','unrelated-qa@example.invalid',now());
insert into public.workouts_new(id,name) values('00000000-0000-4000-a000-000000000016','QA');
insert into public.exercises(id,name) values('00000000-0000-4000-a000-000000000017','QA');
insert into public.workout_logs(id,student_id,workout_id) values('00000000-0000-4000-a000-000000000018','00000000-0000-4000-a000-000000000014','00000000-0000-4000-a000-000000000016');
insert into public.exercise_logs(workout_log_id,exercise_id) values('00000000-0000-4000-a000-000000000018','00000000-0000-4000-a000-000000000017');
insert into public.user_workout_logs(user_email,exercise_name) values('fitpro-qa-photo@example.invalid','QA');
insert into public.instructor_profiles(id,user_id) values('00000000-0000-4000-a000-000000000019','00000000-0000-4000-a000-000000000011');
insert into public.instructor_subscriptions(user_id,instructor_id) values('00000000-0000-4000-a000-000000000014','00000000-0000-4000-a000-000000000019');
set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-4000-a000-000000000014","role":"authenticated","email":"fitpro-qa-photo@example.invalid"}';
do $$declare expected int:=1;begin
 if (select count(*) from public.instructor_subscriptions where instructor_id='00000000-0000-4000-a000-000000000019')<>expected then raise exception 'subscription';end if;
 if (select count(*) from public.workout_logs where id='00000000-0000-4000-a000-000000000018')<>expected then raise exception 'workout';end if;
 if (select count(*) from public.exercise_logs where workout_log_id='00000000-0000-4000-a000-000000000018')<>expected then raise exception 'exercise';end if;
 if (select count(*) from public.user_workout_logs where user_email='fitpro-qa-photo@example.invalid')<>expected then raise exception 'user workout';end if;
end$$;
set local request.jwt.claims='{"sub":"00000000-0000-4000-a000-000000000015","role":"authenticated","email":"unrelated-qa@example.invalid"}';
do $$declare expected int:=0;begin
 if (select count(*) from public.instructor_subscriptions where instructor_id='00000000-0000-4000-a000-000000000019')<>expected then raise exception 'subscription';end if;
 if (select count(*) from public.workout_logs where id='00000000-0000-4000-a000-000000000018')<>expected then raise exception 'workout';end if;
 if (select count(*) from public.exercise_logs where workout_log_id='00000000-0000-4000-a000-000000000018')<>expected then raise exception 'exercise';end if;
 if (select count(*) from public.user_workout_logs where user_email='fitpro-qa-photo@example.invalid')<>expected then raise exception 'user workout';end if;
end$$;
do $$begin
 if public.can_access_instructor_content('00000000-0000-4000-a000-000000000014','00000000-0000-4000-a000-000000000019') is not false then raise exception 'subscription lookup';end if;
end$$;
select true passed;
rollback;
