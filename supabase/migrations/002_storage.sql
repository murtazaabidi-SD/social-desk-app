-- Private bucket for task attachments. Object path: <task_id>/<file name>
insert into storage.buckets (id, name, public) values ('task-files','task-files',false);
create policy files_read on storage.objects for select to authenticated
  using (bucket_id = 'task-files' and can_see_task(((storage.foldername(name))[1])::uuid));
create policy files_add on storage.objects for insert to authenticated
  with check (bucket_id = 'task-files' and can_see_task(((storage.foldername(name))[1])::uuid) and my_role() <> 'viewer');
create policy files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'task-files' and is_manager());
