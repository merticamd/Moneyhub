-- =============================================================================
-- Moneyhub – Storage: privé-bucket voor documenten
-- Pad: {household_id}/{uuid}.{ext}
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'documents',
  'documents',
  false,
  10485760, -- 10 MB
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do nothing;

create policy "documents_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'documents'
    and public.is_household_member(public.try_uuid((storage.foldername(name))[1]), 'viewer')
  );

create policy "documents_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'documents'
    and public.is_household_member(public.try_uuid((storage.foldername(name))[1]), 'member')
  );

create policy "documents_update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'documents'
    and public.is_household_member(public.try_uuid((storage.foldername(name))[1]), 'member')
  )
  with check (
    bucket_id = 'documents'
    and public.is_household_member(public.try_uuid((storage.foldername(name))[1]), 'member')
  );

create policy "documents_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'documents'
    and public.is_household_member(public.try_uuid((storage.foldername(name))[1]), 'member')
  );
