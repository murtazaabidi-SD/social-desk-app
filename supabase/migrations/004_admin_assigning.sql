-- Social Desk: only the Administrator assigns; executives fill in brand material for their own clients.
-- Run once, after 003_boards.sql.
begin;

create function is_admin() returns boolean language sql stable security definer set search_path = public as
$$ select coalesce(my_role() = 'admin', false) $$;
create function can_edit_brand(c uuid) returns boolean language sql stable security definer set search_path = public as
$$ select is_manager() or (coalesce(my_role() = 'exec', false) and is_member(c)) $$;

-- Adding clients and assigning people to them: Administrator only.
drop policy c_insert on clients;
create policy c_insert on clients for insert to authenticated with check (is_admin());
drop policy m_write on client_members;
create policy m_write on client_members for all to authenticated using (is_admin()) with check (is_admin());

-- Assigned SMM Executives may edit brand material, and nothing else, on their clients.
drop policy c_update on clients;
create policy c_update on clients for update to authenticated using (can_edit_brand(id)) with check (can_edit_brand(id));
create function guard_client() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not is_manager()
     and (to_jsonb(new) - 'strategy' - 'design_guide' - 'brand_guidelines' - 'drive_links')
       is distinct from (to_jsonb(old) - 'strategy' - 'design_guide' - 'brand_guidelines' - 'drive_links') then
    raise exception 'You can only edit the strategy, design guide, brand guidelines and Drive links';
  end if;
  return new;
end $$;
create trigger guard_client before update on clients for each row execute function guard_client();

-- Assigning cards: Administrator only.
create function guard_assignment() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or is_admin() then return new; end if;
  if (tg_op = 'INSERT' and new.assignee_id is not null)
     or (tg_op = 'UPDATE' and (new.assignee_id is distinct from old.assignee_id
       or (new.client_id <> old.client_id and new.assignee_id is not null))) then
    raise exception 'Only an administrator can assign work to people';
  end if;
  return new;
end $$;
create trigger guard_assignment before insert or update on tasks for each row execute function guard_assignment();

-- Private files for each client. Object path: <client_id>/<section>/<file name>
insert into storage.buckets (id, name, public) values ('client-files', 'client-files', false) on conflict (id) do nothing;
create policy client_files_read on storage.objects for select to authenticated
  using (bucket_id = 'client-files' and (is_manager() or is_member(((storage.foldername(name))[1])::uuid)));
create policy client_files_add on storage.objects for insert to authenticated
  with check (bucket_id = 'client-files' and can_edit_brand(((storage.foldername(name))[1])::uuid));
create policy client_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'client-files' and can_edit_brand(((storage.foldername(name))[1])::uuid));

commit;
