begin;
insert into auth.users(id,email,email_confirmed_at) values('00000000-0000-4000-a000-000000000011','fitpro-qa-guard@example.invalid',now());
insert into public.sp_subscriptions(coach_id,plan_id) select '00000000-0000-4000-a000-000000000011',id from public.sp_plans where aluno_limit is null or aluno_limit>0 limit 1;
insert into auth.users(id,email,email_confirmed_at) values('00000000-0000-4000-a000-000000000014','fitpro-qa-photo@example.invalid',now());
update public.profiles set role='professor' where user_id='00000000-0000-4000-a000-000000000011';
insert into public.athletes(id,coach_id,user_id,name) values('00000000-0000-4000-a000-000000000012','00000000-0000-4000-a000-000000000011','00000000-0000-4000-a000-000000000014','QA');

insert into auth.users(id,email,email_confirmed_at) values('00000000-0000-4000-a000-000000000015','qa-other-coach@example.invalid',now());
update public.profiles set role='professor' where user_id='00000000-0000-4000-a000-000000000015';
-- Professional entitlement on the recipient, without a coach relationship to the target.
update public.profiles set role='professor' where user_id='00000000-0000-4000-a000-000000000014';
insert into public.student_training_assignments(student_id,training_name,created_by,is_active,start_date)
select '00000000-0000-4000-a000-000000000012',label,'00000000-0000-4000-a000-000000000011',active,current_date+offset_days
from (values ('available',true,-2),('future',true,2),('inactive',false,-2)) v(label,active,offset_days);
set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-4000-a000-000000000014","is_anonymous":false,"role":"authenticated"}';
do $$begin
 if (select count(*) from public.student_training_assignments where student_id='00000000-0000-4000-a000-000000000012')<>1 then raise exception 'assignment visibility 14';end if;
end$$;
set local request.jwt.claims='{"sub":"00000000-0000-4000-a000-000000000015","is_anonymous":false,"role":"authenticated"}';
do $$begin
 if (select count(*) from public.student_training_assignments where student_id='00000000-0000-4000-a000-000000000012')<>0 then raise exception 'assignment visibility 15';end if;
end$$;
set local request.jwt.claims='{"sub":"00000000-0000-4000-a000-000000000011","is_anonymous":false,"role":"authenticated"}';
do $$begin
 if (select count(*) from public.student_training_assignments where student_id='00000000-0000-4000-a000-000000000012')<>3 then raise exception 'assignment visibility 11';end if;
end$$;
reset role;
do $$declare tbl text;begin
 foreach tbl in array array['public.fitpro_healthflix_assignments','public.fitpro_healthflix_progress'] loop
 if has_table_privilege('authenticated',tbl,'SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('anon',tbl,'SELECT,INSERT,UPDATE,DELETE') or not has_table_privilege('service_role',tbl,'SELECT') then raise exception 'proxy access';end if;
 end loop;
end$$;
select true passed;
rollback;
