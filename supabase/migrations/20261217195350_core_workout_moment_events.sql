-- Emit only from persisted workout transitions. No historical replay.
create function public.fn_core_workout_started() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'in_progress' and new.started_at is not null then
    if tg_op = 'INSERT' then
      perform public.fn_core_enqueue('app.workout_started', new.athlete_id,
        jsonb_build_object('workout_id', coalesce(new.daily_workout_id, new.id),
          'execution_id', new.id, 'started_at', new.started_at),
        'workout-started:' || new.id);
    elsif old.started_at is null or old.status is distinct from 'in_progress' then
      perform public.fn_core_enqueue('app.workout_started', new.athlete_id,
        jsonb_build_object('workout_id', coalesce(new.daily_workout_id, new.id),
          'execution_id', new.id, 'started_at', new.started_at),
        'workout-started:' || new.id);
    end if;
  end if;
  return new;
end $$;
revoke all on function public.fn_core_workout_started() from public, anon, authenticated;
create trigger trg_core_workout_started after insert or update of status, started_at
on public.workout_executions for each row execute function public.fn_core_workout_started();

-- Preserve the existing skip event and its idempotency key.
create or replace function public.fn_core_os_workout_skipped() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if new.status = 'skipped' and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    select count(*)::integer into n from (
      select d, row_number() over(order by d desc) as rn from (
        select distinct workout_date as d from public.workout_executions
        where athlete_id = new.athlete_id and status = 'skipped'
          and workout_date <= new.workout_date
      ) dates
    ) ranked where d = new.workout_date - (rn - 1)::integer;
    perform public.fn_core_enqueue('workout.skipped', new.athlete_id,
      jsonb_build_object('workout_id', coalesce(new.daily_workout_id, new.id),
        'execution_id', new.id, 'planned_date', new.workout_date, 'consecutive_skips', n),
      'skipped:' || new.id);
  end if;
  return new;
end $$;
