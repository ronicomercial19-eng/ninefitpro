-- Run only in a disposable database or a rollback transaction.
begin;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-a000-000000000011';
do $qa$
declare target uuid := '00000000-0000-4000-a000-000000000012';
begin
 begin perform public.fn_get_athlete_timeline(target,1);raise exception 'timeline guard missing';exception when insufficient_privilege then null;end;
 begin perform public.fn_registrar_peso_avulso(target,70);raise exception 'weight guard missing';exception when insufficient_privilege then null;end;
 begin perform public.fn_generate_plan_from_bank_model(target,'qa',null);raise exception 'coach guard missing';exception when insufficient_privilege then null;end;
 begin insert into public.class_bookings(user_id,user_email,status,credits_used) values(auth.uid(),'qa@example.invalid','completed',0);raise exception 'booking guard missing';exception when insufficient_privilege then null;end;
end $qa$;
reset role;
select count(*) public_listing from pg_policies where tablename='objects' and policyname='Public read avatars';
rollback;
begin;
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values('00000000-0000-4000-a000-000000000011','fitpro-qa-guard@example.invalid',now(),'{}');
insert into public.gym_classes(id,class_name,location,class_datetime,available_slots,credits_required) values ('00000000-0000-4000-a000-000000000012','QA','QA',now()+interval '3 hours',3,1);
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-a000-000000000011';
set local request.jwt.claims='{"sub":"00000000-0000-4000-a000-000000000011","is_anonymous":false,"role":"authenticated"}';
insert into public.class_bookings(id,class_id,user_id,user_email,status,credits_used) values('00000000-0000-4000-a000-000000000013','00000000-0000-4000-a000-000000000012',auth.uid(),'fitpro-qa-guard@example.invalid','confirmed',1);
do $$begin if (select available_slots from public.gym_classes where id='00000000-0000-4000-a000-000000000012') is distinct from 2 then raise exception 'slots';end if;end$$;
update public.class_bookings set status='cancelled' where id='00000000-0000-4000-a000-000000000013';
do $$begin begin update public.class_bookings set status='confirmed' where id='00000000-0000-4000-a000-000000000013';raise exception 'booking reopened';exception when insufficient_privilege then null;end;end$$;
reset role;
select available_slots from public.gym_classes where id='00000000-0000-4000-a000-000000000012';rollback;
