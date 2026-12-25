-- Sprint 1 multimodalidade. Aditiva: não altera dados nem a musculação.
create table if not exists public.modalities (
  key text primary key,
  name text not null,
  engine text not null check (engine in ('carga','fluxo','rounds','endurance')),
  config jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft','active')),
  sort_order int not null default 0
);

insert into public.modalities (key, name, engine, status, sort_order) values
  ('musculacao','Musculação','carga','active',1),
  ('corrida','Corrida','endurance','active',2),
  ('pilates','Pilates','fluxo','draft',3),
  ('funcional','Funcional / HIIT','rounds','draft',4),
  ('cross_training','Cross training','rounds','draft',5),
  ('boxe','Boxe','rounds','draft',6),
  ('muay_thai','Muay thai','rounds','draft',7),
  ('jiu_jitsu','Jiu-jitsu','rounds','draft',8),
  ('hyrox','Hyrox','rounds','draft',9),
  ('ciclismo','Ciclismo','endurance','draft',10),
  ('natacao','Natação','endurance','draft',11),
  ('triatlo','Triatlo','endurance','draft',12)
on conflict (key) do nothing;

create table if not exists public.athlete_modalities (
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  modality_key text not null references public.modalities(key),
  level text,
  goal text,
  training_days smallint[],
  is_primary boolean not null default false,
  target_event_date date,
  created_at timestamptz not null default now(),
  primary key (athlete_id, modality_key)
);
create unique index if not exists athlete_modalities_one_primary
  on public.athlete_modalities (athlete_id) where is_primary;

alter table public.workout_executions
  add column if not exists modality_key text references public.modalities(key),
  add column if not exists metrics jsonb;
alter table public.ninefit_template_library
  add column if not exists modality_key text references public.modalities(key);

alter table public.modalities enable row level security;
alter table public.athlete_modalities enable row level security;
revoke all on public.modalities, public.athlete_modalities from PUBLIC, anon, authenticated;
grant select on public.modalities to authenticated;
grant select, insert, update, delete on public.athlete_modalities to authenticated;

create policy modalities_read on public.modalities
  for select to authenticated using (private.fitpro_actor_role() IS NOT NULL AND (status='active' OR private.fitpro_actor_role() IN ('admin','super_admin','professor','trainer')));
-- Aluno só lê; quem atribui é o professor do aluno ou o admin.
create policy athlete_modalities_own_read on public.athlete_modalities
  for select to authenticated using (private.fitpro_actor_role() IS NOT NULL AND athlete_id=public.fn_current_athlete_id());
create policy athlete_modalities_coach on public.athlete_modalities
  for all to authenticated
  using (private.fitpro_actor_role() in ('professor','trainer') and athlete_id in (
    select id from public.athletes where coach_id = (select auth.uid())))
  with check (private.fitpro_actor_role() in ('professor','trainer') and athlete_id in (
    select id from public.athletes where coach_id = (select auth.uid())));
create policy athlete_modalities_admin on public.athlete_modalities
  for all to authenticated
  using (private.fitpro_actor_role() in ('admin','super_admin'))
  with check (private.fitpro_actor_role() in ('admin','super_admin'));
