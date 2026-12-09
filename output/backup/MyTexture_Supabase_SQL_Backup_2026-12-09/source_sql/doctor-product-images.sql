-- Product images are public catalog assets, while writes remain limited to
-- authenticated dermatologists in their own storage folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mytexture-product-images', 'mytexture-product-images', true, 5242880, null)
on conflict (id) do update set
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = null;

drop policy if exists "Anyone can view MyTexture product images" on storage.objects;
create policy "Anyone can view MyTexture product images"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'mytexture-product-images');

drop policy if exists "Dermatologists upload own product images" on storage.objects;
create policy "Dermatologists upload own product images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'mytexture-product-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'dermatologo'
    )
  );

drop policy if exists "Dermatologists update own product images" on storage.objects;
create policy "Dermatologists update own product images"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'mytexture-product-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'dermatologo'
    )
  )
  with check (
    bucket_id = 'mytexture-product-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'dermatologo'
    )
  );

drop policy if exists "Dermatologists delete own product images" on storage.objects;
create policy "Dermatologists delete own product images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'mytexture-product-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'dermatologo'
    )
  );

notify pgrst, 'reload schema';
