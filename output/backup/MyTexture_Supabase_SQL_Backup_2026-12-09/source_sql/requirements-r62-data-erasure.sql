-- R62: complete account erasure for all MyTexture-owned storage assets and
-- allow the account that initiated an administrative action to be deleted
-- without losing the non-identifying audit/sanction history.

alter table public.admin_sanctions
  alter column admin_id drop not null;
alter table public.admin_sanctions
  drop constraint if exists admin_sanctions_admin_id_fkey;
alter table public.admin_sanctions
  add constraint admin_sanctions_admin_id_fkey
  foreign key (admin_id) references auth.users(id) on delete set null;

alter table public.admin_audit_log
  alter column admin_id drop not null;
alter table public.admin_audit_log
  drop constraint if exists admin_audit_log_admin_id_fkey;
alter table public.admin_audit_log
  add constraint admin_audit_log_admin_id_fkey
  foreign key (admin_id) references auth.users(id) on delete set null;

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_id uuid := auth.uid();
begin
  if account_id is null then
    raise exception 'Authentication required';
  end if;

  -- Storage objects are not removed by auth.users foreign-key cascades.
  -- Both buckets use the account UUID as the first folder segment.
  delete from storage.objects
  where bucket_id in ('mytexture-private', 'mytexture-product-images')
    and (storage.foldername(name))[1] = account_id::text;

  -- Preserve action history while removing its direct administrator link.
  update public.admin_audit_log
    set entity_id = null,
        details = case
          when entity_id = account_id::text
            then jsonb_build_object('account_erased', true)
          else details - 'user_id' - 'profile_id' - 'account_id'
        end
    where entity_id = account_id::text
       or details->>'user_id' = account_id::text
       or details->>'profile_id' = account_id::text
       or details->>'account_id' = account_id::text;

  delete from auth.users where id = account_id;
  if not found then
    raise exception 'Account not found';
  end if;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

notify pgrst, 'reload schema';
