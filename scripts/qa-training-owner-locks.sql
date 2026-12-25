begin;
insert into auth.users(id,email,email_confirmed_at) values('00000000-0000-4000-a000-000000000011','fitpro-qa-guard@example.invalid',now());
insert into public.sp_subscriptions(coach_id,plan_id) select '00000000-0000-4000-a000-000000000011',id from public.sp_plans where aluno_limit is null or aluno_limit>0 limit 1;
insert into auth.users(id,email,email_confirmed_at) values('00000000-0000-4000-a000-000000000014','fitpro-qa-photo@example.invalid',now());
update public.profiles set role='professor' where user_id='00000000-0000-4000-a000-000000000011';
insert into public.athletes(id,coach_id,user_id,name) values('00000000-0000-4000-a000-000000000012','00000000-0000-4000-a000-000000000011','00000000-0000-4000-a000-000000000014','QA');

insert into auth.users(id,email,email_confirmed_at) values('00000000-0000-4000-a000-000000000015','qa-other-coach@example.invalid',now());
update public.profiles set role='professor' where user_id='00000000-0000-4000-a000-000000000015';

insert into public.student_training_assignments(student_id,training_name,created_by,is_active,start_date)
select '00000000-0000-4000-a000-000000000012',label,'00000000-0000-4000-a000-000000000011',active,current_date+offset_days
from (values ('available',true,-2),('future',true,2),('inactive',false,-2)) v(label,active,offset_days);

insert into public.appointments(student_id,teacher_id,title,scheduled_at) values('00000000-0000-4000-a000-000000000012','00000000-0000-4000-a000-000000000011','QA rollback',now()+interval '7 days');
set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-4000-a000-000000000011","is_anonymous":false,"role":"authenticated"}';
do $$begin
 begin
 update public.student_training_assignments set created_by='00000000-0000-4000-a000-000000000015' where student_id='00000000-0000-4000-a000-000000000012';
 raise exception 'assignment lock not exercised';
 exception when insufficient_privilege then null;end;
 begin
 update public.appointments set teacher_id='00000000-0000-4000-a000-000000000015' where student_id='00000000-0000-4000-a000-000000000012';
 raise exception 'appointment lock not exercised';
 exception when insufficient_privilege then null;end;
end$$;
set local request.jwt.claims='{"sub":"00000000-0000-4000-a000-000000000014","is_anonymous":false,"role":"authenticated"}';
do $$begin
 begin
 update public.athletes set sync_score=coalesce(sync_score,0)+1 where id='00000000-0000-4000-a000-000000000012';
 if found then raise exception 'progress write';end if;
 exception when insufficient_privilege then null;end;
end$$;
do $$declare a uuid:='00000000-0000-4000-a000-000000000012';begin
 begin perform public.deliver_periodization_to_athlete(a,auth.uid(),null,'qa',0,'QA');raise exception 'delivery';exception when insufficient_privilege then null;end;
 begin perform public.fn_publicar_treino_smartreino(a,current_date,1,'QA',array['QA'],'QA',5,'[]'::jsonb,'QA');raise exception 'publish';exception when insufficient_privilege then null;end;
 begin perform public.fn_generate_plan_from_bank_model(a,'qa',auth.uid());raise exception 'model';exception when insufficient_privilege then null;end;
end$$;
select true passed;
rollback;
