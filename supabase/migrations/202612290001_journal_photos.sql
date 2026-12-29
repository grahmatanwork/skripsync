-- Private journal photos: each user can access only their own folder.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('journal-photos','journal-photos',false,10485760,array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "Users read own journal photos" on storage.objects for select to authenticated
using (bucket_id='journal-photos' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "Users upload own journal photos" on storage.objects for insert to authenticated
with check (bucket_id='journal-photos' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "Users delete own journal photos" on storage.objects for delete to authenticated
using (bucket_id='journal-photos' and (storage.foldername(name))[1]=(select auth.uid())::text);
