begin;
insert into auth.users(id,email,email_confirmed_at) values('00000000-0000-4000-a000-000000000011','fitpro-qa-guard@example.invalid',now());
insert into public.sp_subscriptions(coach_id,plan_id) select '00000000-0000-4000-a000-000000000011',id from public.sp_plans where aluno_limit is null or aluno_limit>0 limit 1;
insert into auth.users(id,email,email_confirmed_at) values('00000000-0000-4000-a000-000000000014','fitpro-qa-photo@example.invalid',now());
update public.profiles set role='professor' where user_id='00000000-0000-4000-a000-000000000011';

insert into public.students(professor_id,profile_id,nome,email,objetivo)
select '00000000-0000-4000-a000-000000000011',id,'QA','qa-billing@example.invalid','QA' from public.profiles where user_id='00000000-0000-4000-a000-000000000014';
insert into public.payments(student_id,amount) values('00000000-0000-4000-a000-000000000014',97);
set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-4000-a000-000000000014","role":"authenticated"}';
do $$begin
 if not exists(select from public.payments where student_id=auth.uid()) then raise exception 'receipt unavailable';end if;
 update public.payments set amount=1 where student_id=auth.uid();
 if found then raise exception 'student update';end if;
 delete from public.payments where student_id=auth.uid();
 if found then raise exception 'student delete';end if;
 begin
 insert into public.payments(student_id,amount) values(auth.uid(),1);
 raise exception 'student insert';
 exception when insufficient_privilege then null;end;
end$$;
set local request.jwt.claims='{"sub":"00000000-0000-4000-a000-000000000011","role":"authenticated"}';
do $$begin
 update public.payments set amount=98 where student_id='00000000-0000-4000-a000-000000000014' and amount=97;
 if not found then raise exception 'assigned professor denied';end if;
end$$;
set local request.jwt.claims='{"sub":"00000000-0000-4000-a000-000000000011","role":"authenticated","is_anonymous":true}';
do $$begin
 if exists(select from public.payments where student_id='00000000-0000-4000-a000-000000000014') then raise exception 'guest receipt';end if;
end$$;
select true passed;
rollback;
