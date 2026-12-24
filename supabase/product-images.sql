-- Product photos: public reads, upload rights limited to authorized shop staff.
alter table public.products add column image_path text
  check (image_path is null or image_path ~ '^products/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|png|webp)$');
-- An empty public bucket for menu images only, as documented by Supabase.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('product-images','product-images',true,5242880,array['image/jpeg','image/png','image/webp']);
create policy brasa_product_images_admin_upload on storage.objects
  for insert to authenticated
  with check (
    bucket_id='product-images'
    and name ~ '^products/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|png|webp)$'
    and exists (select 1 from public.admin_users where user_id=(select auth.uid()))
  );
