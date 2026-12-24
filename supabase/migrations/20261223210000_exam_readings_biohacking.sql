-- Biohacking: leitura de exame (informativa, nao diagnostica)
create table if not exists public.exam_readings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  file_path text not null,
  file_name text not null,
  status text not null default 'done' check (status in ('done','error')),
  summary text,
  biomarkers jsonb not null default '[]'::jsonb,
  alerts jsonb not null default '[]'::jsonb,
  consent_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.exam_readings enable row level security;
drop policy if exists exam_readings_own on public.exam_readings;
create policy exam_readings_own on public.exam_readings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create index if not exists exam_readings_user_created_idx
  on public.exam_readings (user_id, created_at desc);

insert into storage.buckets (id, name, public)
values ('exam-files', 'exam-files', false)
on conflict (id) do update set public = false;

drop policy if exists exam_files_own on storage.objects;
create policy exam_files_own on storage.objects
  for all
  using (bucket_id = 'exam-files' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'exam-files' and (storage.foldername(name))[1] = auth.uid()::text);
