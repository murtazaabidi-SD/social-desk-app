-- Social Desk: cover pictures, per-card activity, and executives completing card details for their own clients.
-- Run once, after 005_workflow_and_tags.sql. No existing data is changed.
begin;

-- The cover is the name of one of the card's own attachments.
alter table tasks add column cover text check (cover is null or (length(cover) between 1 and 300 and cover !~ '/'));

-- An assigned SMM Executive may fill in the details of their clients' cards, but not change the client or who is assigned.
-- Everyone else who is not a manager may still only move their own cards.
create or replace function guard_task() returns trigger language plpgsql security definer set search_path = public as $$
declare s task_status; allowed text[] := array['status', 'completed_at', 'list_id', 'position'];
begin
  if tg_op = 'UPDATE' and auth.uid() is not null and not is_manager() then
    if my_role() = 'exec' and is_member(old.client_id) then
      allowed := allowed || array['title', 'description', 'labels', 'priority', 'start_date', 'deadline', 'cover'];
    end if;
    if (to_jsonb(new) - allowed) is distinct from (to_jsonb(old) - allowed) then
      raise exception 'You do not have permission to change that on this card';
    end if;
  end if;
  if tg_op = 'UPDATE' then
    if new.client_id <> old.client_id and new.list_id is not distinct from old.list_id then new.list_id := null; end if;
  end if;
  if new.list_id is not null and (tg_op = 'INSERT' or new.list_id is distinct from old.list_id) then
    select status into s from lists where id = new.list_id and client_id = new.client_id;
    if s is null then raise exception 'That list belongs to another board'; end if;
    new.status := s;
  elsif new.list_id is null or new.status <> old.status then
    select id into new.list_id from lists where client_id = new.client_id and status = new.status order by position limit 1;
    if new.list_id is null then raise exception 'This client''s board has no list for that status'; end if;
  end if;
  if new.status <> 'completed' then new.completed_at := null;
  elsif tg_op = 'INSERT' or old.status <> 'completed' then new.completed_at := now();
  else new.completed_at := old.completed_at;
  end if;
  return new;
end $$;

-- Activity remembers its card, so the card window can show its own history.
alter table activity add column task_id uuid references tasks(id) on delete set null;
alter table activity add column detail text;
create index on activity (task_id);
create or replace function after_task() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.assignee_id is not null then
    insert into client_members values (new.client_id, new.assignee_id) on conflict do nothing;
  end if;
  if tg_op = 'INSERT' then
    insert into activity (client_id, actor_id, task_id, message, detail)
      select new.client_id, auth.uid(), new.id, 'Card created: ' || new.title, 'added this card to ' || name from lists where id = new.list_id;
  elsif new.list_id is distinct from old.list_id then
    insert into activity (client_id, actor_id, task_id, message, detail)
      select new.client_id, auth.uid(), new.id, new.title || ' moved to ' || name, 'moved this card to ' || name from lists where id = new.list_id;
  end if;
  return new;
end $$;

-- Whoever may edit a card may also remove its attachments (before: managers only).
drop policy files_delete on storage.objects;
create policy files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'task-files' and can_edit_task(((storage.foldername(name))[1])::uuid));

commit;
