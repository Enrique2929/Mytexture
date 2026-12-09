-- Run after schema.sql to allow signed reads of a dermatologist's published profile photo.
drop policy if exists "Users read available dermatologist profile photos" on storage.objects;
create policy "Users read available dermatologist profile photos" on storage.objects for select to authenticated using (
  bucket_id = 'mytexture-private'
  and exists (
    select 1 from public.doctor_profiles d
    where d.is_available = true
      and d.id::text = (storage.foldername(name))[1]
      and d.avatar_path = storage.objects.name
  )
);
