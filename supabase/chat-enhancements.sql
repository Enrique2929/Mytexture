-- Apply after schema.sql and dermatologist-chat.sql.
-- Adds read receipts and a safe way to load the other participant's public chat profile.

alter table public.consultation_messages
  add column if not exists read_at timestamptz;

alter table public.ai_requests
  add column if not exists conversation_id uuid not null default gen_random_uuid();
create index if not exists ai_requests_conversation_created
  on public.ai_requests (user_id, conversation_id, created_at);

create or replace function public.delete_my_ai_conversation(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.ai_requests a
  where a.conversation_id = p_conversation_id
    and a.user_id = auth.uid();
  if not found then raise exception 'No existe esta conversación de IA.'; end if;
end;
$$;
revoke all on function public.delete_my_ai_conversation(uuid) from public, anon;
grant execute on function public.delete_my_ai_conversation(uuid) to authenticated;

create or replace function public.mark_consultation_messages_read(p_consultation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.consultations c
    where c.id = p_consultation_id
      and (c.user_id = auth.uid() or c.dermatologist_id = auth.uid())
  ) then
    raise exception 'No tienes acceso a esta conversación.';
  end if;

  update public.consultation_messages m
  set read_at = now()
  where m.consultation_id = p_consultation_id
    and m.sender_id <> auth.uid()
    and m.read_at is null;
end;
$$;
revoke all on function public.mark_consultation_messages_read(uuid) from public, anon;
grant execute on function public.mark_consultation_messages_read(uuid) to authenticated;

create or replace function public.get_consultation_peer_profile(p_consultation_id uuid)
returns table (peer_id uuid, full_name text, avatar_path text, last_seen_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  peer uuid;
begin
  select case when c.user_id = auth.uid() then c.dermatologist_id else c.user_id end
  into peer
  from public.consultations c
  where c.id = p_consultation_id
    and (c.user_id = auth.uid() or c.dermatologist_id = auth.uid())
    and c.status in ('aceptada', 'agendada', 'respondida');

  if peer is null then raise exception 'No tienes acceso a esta conversación.'; end if;

  return query
    select p.id, p.full_name, p.avatar_path, p.last_seen_at
    from public.profiles p
    where p.id = peer;
end;
$$;
revoke all on function public.get_consultation_peer_profile(uuid) from public, anon;
grant execute on function public.get_consultation_peer_profile(uuid) to authenticated;

create or replace function public.get_my_consultation_peers()
returns table (consultation_id uuid, peer_id uuid, full_name text, avatar_path text, last_seen_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id,
         case when c.user_id = auth.uid() then c.dermatologist_id else c.user_id end,
         p.full_name,
         p.avatar_path,
         p.last_seen_at
  from public.consultations c
  join public.profiles p on p.id = case when c.user_id = auth.uid() then c.dermatologist_id else c.user_id end
  where (c.user_id = auth.uid() or c.dermatologist_id = auth.uid())
    and c.status in ('aceptada', 'agendada', 'respondida');
$$;
revoke all on function public.get_my_consultation_peers() from public, anon;
grant execute on function public.get_my_consultation_peers() to authenticated;

notify pgrst, 'reload schema';
