-- Private photo follow-up history for the camera-based visual analysis feature.
-- Run after schema.sql. This stores photos and capture metadata only; no AI diagnosis.

create table if not exists public.skin_scans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  scan_kind text not null check (scan_kind in ('piel', 'cabello')),
  photo_path text not null,
  face_detected boolean not null default false,
  analysis_status text not null default 'pendiente_api'
    check (analysis_status in ('pendiente_api', 'completado', 'fallido')),
  result jsonb,
  created_at timestamptz not null default now()
);

create index if not exists skin_scans_user_created
  on public.skin_scans (user_id, created_at desc);

alter table public.skin_scans enable row level security;
drop policy if exists "Users read own skin scans" on public.skin_scans;
create policy "Users read own skin scans" on public.skin_scans
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Users save own skin scans" on public.skin_scans;
create policy "Users save own skin scans" on public.skin_scans
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "Users update own skin scans" on public.skin_scans;
create policy "Users update own skin scans" on public.skin_scans
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
drop policy if exists "Users delete own skin scans" on public.skin_scans;
create policy "Users delete own skin scans" on public.skin_scans
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.skin_scans from public, anon, authenticated;
grant select, insert, update, delete on public.skin_scans to authenticated;

notify pgrst, 'reload schema';
