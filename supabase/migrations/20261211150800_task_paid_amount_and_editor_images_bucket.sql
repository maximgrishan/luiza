alter table public.tasks
  add column paid_amount numeric(12, 2) not null default 0,
  add constraint tasks_paid_amount_check check (paid_amount >= 0);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'editor-images',
  'editor-images',
  true,
  10485760,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "editor_images_public_read" on storage.objects;
create policy "editor_images_public_read"
on storage.objects
for select
to public
using (bucket_id = 'editor-images');
