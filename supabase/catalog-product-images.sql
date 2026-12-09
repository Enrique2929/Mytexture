-- Preserve the shared catalog image when a user saves a product to their collection.
alter table public.products
  add column if not exists catalog_image_url text;

alter table public.products
  drop constraint if exists products_catalog_image_url_length;
alter table public.products
  add constraint products_catalog_image_url_length
  check (catalog_image_url is null or char_length(catalog_image_url) <= 1000);

notify pgrst, 'reload schema';

-- Repair legacy catalog images: the original SQL referenced JPG names that
-- are not deployed; the app ships the matching WebP assets instead.
update public.product_catalog
set image_url = case slug
  when 'limpiador-suave' then '/assets/home-cleanse.webp'
  when 'hidratante-ligera' then '/assets/home-skin.webp'
  when 'crema-nutritiva' then '/assets/home-skin.webp'
  when 'protector-solar' then '/assets/home-diversity.webp'
  when 'serum-hidratante' then '/assets/home-cleanse.webp'
  when 'champu-suave' then '/assets/home-hair.webp'
  when 'acondicionador-hidratante' then '/assets/home-curls.webp'
  when 'mascarilla-capilar' then '/assets/home-curls.webp'
  when 'limpiador-hidratante-duo' then '/assets/home-cleanse.webp'
  else image_url
end
where slug in ('limpiador-suave','hidratante-ligera','crema-nutritiva','protector-solar','serum-hidratante','champu-suave','acondicionador-hidratante','mascarilla-capilar','limpiador-hidratante-duo');

-- Saved copies inherit the fixed catalog image and remain independent records.
update public.products saved
set catalog_image_url = catalog.image_url
from public.product_catalog catalog
where saved.name = catalog.name
  and saved.brand = catalog.brand
  and (saved.catalog_image_url is null or saved.catalog_image_url like '/assets/%.jpg');

notify pgrst, 'reload schema';
