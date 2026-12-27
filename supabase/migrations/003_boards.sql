-- Social Desk: Trello-style boards. Every client gets a board with its own lists.
-- Safe for existing data: current tasks are placed in the matching list. Run once, before uploading the new app files.
begin;

create table lists (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  status task_status not null, -- what cards in this list count as in dashboards and reports
  position double precision not null default extract(epoch from clock_timestamp())
);
create index on lists (client_id);

create table checklist_items (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references tasks(id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 300),
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index on checklist_items (task_id);

create function add_default_lists() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into lists (client_id, name, status, position) values
    (new.id, 'To Do', 'todo', 1), (new.id, 'In Progress', 'in_progress', 2), (new.id, 'Under Review', 'under_review', 3),
    (new.id, 'Revision Required', 'revision', 4), (new.id, 'Completed', 'completed', 5), (new.id, 'On Hold', 'on_hold', 6);
  return new;
end $$;
create trigger add_default_lists after insert on clients for each row execute function add_default_lists();
insert into lists (client_id, name, status, position)
  select c.id, v.n, v.s::task_status, v.p from clients c cross join (values
    ('To Do','todo',1), ('In Progress','in_progress',2), ('Under Review','under_review',3),
    ('Revision Required','revision',4), ('Completed','completed',5), ('On Hold','on_hold',6)) v(n, s, p);

alter table tasks add column list_id uuid references lists(id);
alter table tasks add column position double precision not null default extract(epoch from clock_timestamp());
alter table tasks add column labels text[] not null default '{}';
create index on tasks (list_id);
update tasks t set position = extract(epoch from t.created_at),
  list_id = (select l.id from lists l where l.client_id = t.client_id and l.status = t.status);

-- Keeps a card's list and status in step. Non-managers may only move their own cards.
create or replace function guard_task() returns trigger language plpgsql security definer set search_path = public as $$
declare s task_status;
begin
  if tg_op = 'UPDATE' and auth.uid() is not null and not is_manager()
     and (to_jsonb(new) - 'status' - 'completed_at' - 'list_id' - 'position') is distinct from (to_jsonb(old) - 'status' - 'completed_at' - 'list_id' - 'position') then
    raise exception 'You can only move this task or update its status';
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

create function can_edit_task(t uuid) returns boolean language sql stable security definer set search_path = public as
$$ select is_manager() or exists (select 1 from tasks where id = t and assignee_id = auth.uid() and my_role() <> 'viewer') $$;

alter table lists enable row level security;
alter table checklist_items enable row level security;
create policy l_read on lists for select to authenticated using (is_manager() or is_member(client_id));
create policy l_insert on lists for insert to authenticated with check (is_manager());
create policy l_update on lists for update to authenticated using (is_manager()) with check (is_manager());
create policy l_delete on lists for delete to authenticated using (is_manager());
create policy ci_read on checklist_items for select to authenticated using (can_see_task(task_id));
create policy ci_write on checklist_items for all to authenticated using (can_edit_task(task_id)) with check (can_edit_task(task_id));

revoke all on lists, checklist_items from anon, authenticated;
grant select, insert, delete on lists to authenticated;
grant update (name, position) on lists to authenticated;
grant select, insert, update, delete on checklist_items to authenticated;
grant all on lists, checklist_items to service_role;

commit;
