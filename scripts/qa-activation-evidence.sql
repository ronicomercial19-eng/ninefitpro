begin;
insert into auth.users(id,email,email_confirmed_at) values('00000000-0000-4000-a000-000000000011','fitpro-qa-guard@example.invalid',now());
insert into public.sp_subscriptions(coach_id,plan_id) select '00000000-0000-4000-a000-000000000011',id from public.sp_plans where aluno_limit is null or aluno_limit>0 limit 1;
insert into public.athletes(id,coach_id,user_id,name) values('00000000-0000-4000-a000-000000000012','00000000-0000-4000-a000-000000000011','00000000-0000-4000-a000-000000000011','QA');
set local role authenticated;
set local request.jwt.claims='{"sub":"00000000-0000-4000-a000-000000000011","is_anonymous":false,"role":"authenticated"}';
do $$declare target uuid:='00000000-0000-4000-a000-000000000012';begin
 for i in 1..7 loop perform public.activation_advance(target,'consistency'); end loop;
 if (select consistency_days from public.athlete_activation where athlete_id=target) is distinct from 0 then raise exception 'consistency';end if;
 begin perform public.activation_advance(target,'execute');raise exception 'accepted';exception when others then if sqlerrm<>'completed_workout_required' then raise;end if;end;
 begin perform public.activation_finish(target);raise exception 'accepted';exception when others then if sqlerrm<>'activation_prerequisites_incomplete' then raise;end if;end;
end$$; reset role;
select has_table_privilege('authenticated','public.athlete_activation','insert') direct_insert,has_column_privilege('authenticated','public.athlete_activation','consistency_days','update') direct_update;rollback;
