-- Run in Supabase SQL Editor after dermatologist-dashboard.sql.
-- Lets the assigned dermatologist respond to a user's report. The response remains
-- visible only to the reporter and the dermatologist assigned to the consultation.

alter table public.consultation_reports
  add column if not exists professional_response text,
  add column if not exists responded_at timestamptz;

create or replace function public.reply_to_consultation_report(p_report_id uuid, p_response text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_response is null or char_length(btrim(p_response)) < 5 or char_length(p_response) > 2000 then
    raise exception 'La explicación debe tener entre 5 y 2000 caracteres.';
  end if;

  update public.consultation_reports r
  set professional_response = btrim(p_response),
      responded_at = now()
  where r.id = p_report_id
    and r.dermatologist_id = auth.uid()
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'dermatologo'
    );

  if not found then raise exception 'No se encontró una denuncia asignada a tu perfil.'; end if;
end;
$$;

revoke all on function public.reply_to_consultation_report(uuid, text) from public, anon;
grant execute on function public.reply_to_consultation_report(uuid, text) to authenticated;

notify pgrst, 'reload schema';
