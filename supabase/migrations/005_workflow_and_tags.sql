-- Social Desk: agency workflow stages, a card for every client, links on cards, and tagging with notifications.
-- Run once, after 004_admin_assigning.sql. No existing card is deleted or moved.
begin;

-- 1. Workflow stages. The status is what a stage counts as in dashboards.
create function workflow_lists() returns table (list_name text, list_status task_status, list_position double precision)
language sql immutable set search_path = public as $$ values
  ('Project', 'todo'::task_status, 1::double precision), ('Marketing Strategy', 'in_progress', 2), ('Content Strategy', 'in_progress', 3),
  ('Content Strategy - QA', 'under_review', 4), ('Content Strategy - In Revision', 'revision', 5), ('Design Guide', 'in_progress', 6),
  ('Design Guide - QA', 'under_review', 7), ('Designs - In Process', 'in_progress', 8), ('Designs - In Revision', 'revision', 9),
  ('Content Calendar - QA', 'under_review', 10), ('Completed', 'completed', 11), ('On Hold', 'on_hold', 12) $$;

-- New clients get these stages and a card with the client's name in Project.
create or replace function add_default_lists() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into lists (client_id, name, status, position) select new.id, list_name, list_status, list_position from workflow_lists();
  insert into tasks (client_id, title) values (new.id, new.name);
  return new;
end $$;

-- Existing clients: old starter lists go just before Completed, and are removed only when empty.
update lists set position = 10 + position / 100 where name in ('To Do', 'In Progress', 'Under Review', 'Revision Required') and position < 10;
insert into lists (client_id, name, status, position)
  select c.id, w.list_name, w.list_status, w.list_position from clients c cross join workflow_lists() w
  where not exists (select 1 from lists l where l.client_id = c.id and lower(trim(l.name)) = lower(w.list_name));
update lists l set position = w.list_position from workflow_lists() w where lower(trim(l.name)) = lower(w.list_name);
delete from lists l where name in ('To Do', 'In Progress', 'Under Review', 'Revision Required') and not exists (select 1 from tasks t where t.list_id = l.id);
insert into tasks (client_id, title, list_id)
  select c.id, c.name, l.id from clients c join lists l on l.client_id = c.id and lower(trim(l.name)) = 'project'
  where c.status <> 'ended' and not exists (select 1 from tasks t where t.client_id = c.id and lower(trim(t.title)) = lower(trim(c.name)));

-- 2. An assigned SMM Executive may move any card of their clients (guard_task still blocks other changes).
create or replace function can_edit_task(t uuid) returns boolean language sql stable security definer set search_path = public as
$$ select is_manager() or exists (select 1 from tasks where id = t
     and ((assignee_id = auth.uid() and my_role() <> 'viewer') or (my_role() = 'exec' and is_member(client_id)))) $$;
drop policy t_update on tasks;
create policy t_update on tasks for update to authenticated
  using (is_manager() or (assignee_id = auth.uid() and my_role() <> 'viewer') or (my_role() = 'exec' and is_member(client_id)))
  with check (is_manager() or (assignee_id = auth.uid() and my_role() <> 'viewer') or (my_role() = 'exec' and is_member(client_id)));

-- Recent activity names the stage a card moved to.
create or replace function after_task() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.assignee_id is not null then
    insert into client_members values (new.client_id, new.assignee_id) on conflict do nothing;
  end if;
  if tg_op = 'INSERT' then
    insert into activity (client_id, actor_id, message) values (new.client_id, auth.uid(), 'Card created: ' || new.title);
  elsif new.list_id is distinct from old.list_id then
    insert into activity (client_id, actor_id, message)
      select new.client_id, auth.uid(), new.title || ' moved to ' || name from lists where id = new.list_id;
  end if;
  return new;
end $$;

-- 3. Links on cards, for example the content strategy document.
create table card_links (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references tasks(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 120),
  url text not null check (url ~* '^https?://' and length(url) <= 2000),
  created_at timestamptz not null default now()
);
create index on card_links (task_id);
alter table card_links enable row level security;
create policy cl_read on card_links for select to authenticated using (can_see_task(task_id));
create policy cl_insert on card_links for insert to authenticated with check (can_edit_task(task_id));
create policy cl_delete on card_links for delete to authenticated using (can_edit_task(task_id));

-- 4. Tagging people in comments. Each tagged person gets a private notification.
alter table task_comments add column tagged uuid[] not null default '{}';
create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  task_id uuid not null references tasks(id) on delete cascade,
  actor_id uuid references profiles(id) on delete set null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on notifications (user_id, created_at desc);
alter table notifications enable row level security;
create policy n_read on notifications for select to authenticated using (user_id = auth.uid() and can_see_task(task_id));
create policy n_update on notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create function notify_tagged() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from unnest(new.tagged) x where not exists (
      select 1 from profiles p join tasks t on t.id = new.task_id where p.id = x and p.active and (p.role in ('admin', 'senior_exec')
        or t.assignee_id = p.id or exists (select 1 from client_members m where m.client_id = t.client_id and m.user_id = p.id)))) then
    raise exception 'Someone you tagged does not have access to this card';
  end if;
  insert into notifications (user_id, task_id, actor_id, body)
    select distinct x, new.task_id, new.author_id, new.body from unnest(new.tagged) x where x <> new.author_id;
  return new;
end $$;
create trigger notify_tagged after insert on task_comments for each row execute function notify_tagged();

revoke all on card_links, notifications from anon, authenticated;
grant select, insert, delete on card_links to authenticated;
grant select on notifications to authenticated;
grant update (read_at) on notifications to authenticated;
grant all on card_links, notifications to service_role;

commit;
