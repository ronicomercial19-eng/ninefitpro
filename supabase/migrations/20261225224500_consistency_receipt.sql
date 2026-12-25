revoke insert,update,delete on public.user_achievements from public,anon,authenticated;
drop policy if exists "Own achievements insert" on public.user_achievements;

create or replace function private.fitpro_consistency_badge()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.athlete_id is distinct from public.fn_current_athlete_id() or new.xp is distinct from 500 then
   raise exception 'invalid_receipt' using errcode='42501';
 end if;
 insert into public.user_achievements(athlete_id,user_email,achievement_type,achievement_name,description,points)
 select new.athlete_id,u.email,'consistency_7d','7 dias de consistência','Conquista de 7 dias de consistência',new.xp
 from auth.users u where u.id=auth.uid() and u.email is not null
 on conflict do nothing;
 return new;
end $$;
revoke all on function private.fitpro_consistency_badge() from public,anon,authenticated;
create trigger fitpro_consistency_badge after insert on private.student_reward_receipts
for each row when (new.event_type='complete_profile_7d' and new.event_id='complete_profile_7d')
execute function private.fitpro_consistency_badge();
