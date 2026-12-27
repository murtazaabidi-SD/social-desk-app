-- Social Desk, Phase 1: core schema and row level security
create type user_role as enum ('admin','senior_exec','exec','designer','writer','video_editor','viewer');
create type task_status as enum ('todo','in_progress','under_review','revision','completed','on_hold');
create type task_priority as enum ('low','medium','high','urgent');

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  role user_role not null default 'viewer',
  active boolean not null default false,
  created_at timestamptz not null default now()
);
create table clients (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  contact_name text, contact_email text, contact_phone text,
  website text, industry text,
  status text not null default 'active' check (status in ('active','onboarding','paused','ended')),
  start_date date, end_date date,
  platforms text, services text,
  target_static int not null default 0 check (target_static >= 0),
  target_carousel int not null default 0 check (target_carousel >= 0),
  target_reel int not null default 0 check (target_reel >= 0),
  target_story int not null default 0 check (target_story >= 0),
  strategy text, design_guide text, brand_guidelines text, drive_links text, notes text,
  created_at timestamptz not null default now()
);
create table client_members (
  client_id uuid references clients(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  primary key (client_id, user_id)
);
create table tasks (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients(id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  description text,
  assignee_id uuid references profiles(id) on delete set null,
  priority task_priority not null default 'medium',
  status task_status not null default 'todo',
  start_date date, deadline date, completed_at timestamptz,
  created_at timestamptz not null default now()
);
create table task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references tasks(id) on delete cascade,
  author_id uuid not null default auth.uid() references profiles(id) on delete cascade,
  body text not null check (length(trim(body)) > 0),
  created_at timestamptz not null default now()
);
create table activity (
  id bigint generated always as identity primary key,
  client_id uuid references clients(id) on delete cascade,
  actor_id uuid references profiles(id) on delete set null,
  message text not null,
  created_at timestamptz not null default now()
);
create index on tasks (client_id);
create index on tasks (assignee_id);
create index on tasks (deadline);

-- Helpers. security definer avoids recursive policies. Inactive users have no role.
create function my_role() returns user_role language sql stable security definer set search_path = public as
$$ select role from profiles where id = auth.uid() and active $$;
create function is_manager() returns boolean language sql stable security definer set search_path = public as
$$ select coalesce(my_role() in ('admin','senior_exec'), false) $$;
create function is_member(c uuid) returns boolean language sql stable security definer set search_path = public as
$$ select my_role() is not null and exists (select 1 from client_members where client_id = c and user_id = auth.uid()) $$;
create function can_see_task(t uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from tasks where id = t and
     (is_manager() or is_member(client_id) or (my_role() is not null and assignee_id = auth.uid()))) $$;

create function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name)
  values (new.id, coalesce(new.email,''), coalesce(new.raw_user_meta_data->>'full_name', split_part(coalesce(new.email,''),'@',1)));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- Only admins change roles or activation. auth.uid() is null in the SQL editor (used for the first admin).
create function guard_profile() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and my_role() is distinct from 'admin'::user_role
     and (new.role, new.active, new.email, new.id) is distinct from (old.role, old.active, old.email, old.id) then
    raise exception 'Only an administrator can change roles or access';
  end if;
  return new;
end $$;
create trigger guard_profile before update on profiles for each row execute function guard_profile();

-- Non-managers may only change the status of their own tasks.
create function guard_task() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and auth.uid() is not null and not is_manager()
     and (to_jsonb(new) - 'status' - 'completed_at') is distinct from (to_jsonb(old) - 'status' - 'completed_at') then
    raise exception 'You can only update the status of this task';
  end if;
  if new.status <> 'completed' then new.completed_at := null;
  elsif tg_op = 'INSERT' or old.status <> 'completed' then new.completed_at := now();
  else new.completed_at := old.completed_at;
  end if;
  return new;
end $$;
create trigger guard_task before insert or update on tasks for each row execute function guard_task();

-- Assigning a task also gives that person access to the client. Log activity.
create function after_task() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.assignee_id is not null then
    insert into client_members values (new.client_id, new.assignee_id) on conflict do nothing;
  end if;
  if tg_op = 'INSERT' then
    insert into activity (client_id, actor_id, message) values (new.client_id, auth.uid(), 'Task created: ' || new.title);
  elsif new.status <> old.status then
    insert into activity (client_id, actor_id, message)
    values (new.client_id, auth.uid(), new.title || ' moved to ' || replace(new.status::text,'_',' '));
  end if;
  return new;
end $$;
create trigger after_task after insert or update on tasks for each row execute function after_task();

alter table profiles enable row level security;
alter table clients enable row level security;
alter table client_members enable row level security;
alter table tasks enable row level security;
alter table task_comments enable row level security;
alter table activity enable row level security;

create policy p_read on profiles for select to authenticated using (id = auth.uid() or my_role() is not null);
create policy p_update on profiles for update to authenticated
  using (my_role() = 'admin' or id = auth.uid()) with check (my_role() = 'admin' or id = auth.uid());

create policy c_read on clients for select to authenticated using (is_manager() or is_member(id));
create policy c_insert on clients for insert to authenticated with check (is_manager());
create policy c_update on clients for update to authenticated using (is_manager()) with check (is_manager());
create policy c_delete on clients for delete to authenticated using (my_role() = 'admin');

create policy m_read on client_members for select to authenticated using (is_manager() or is_member(client_id));
create policy m_write on client_members for all to authenticated using (is_manager()) with check (is_manager());

create policy t_read on tasks for select to authenticated
  using (is_manager() or is_member(client_id) or (my_role() is not null and assignee_id = auth.uid()));
create policy t_insert on tasks for insert to authenticated with check (is_manager());
create policy t_update on tasks for update to authenticated
  using (is_manager() or (assignee_id = auth.uid() and my_role() <> 'viewer'))
  with check (is_manager() or (assignee_id = auth.uid() and my_role() <> 'viewer'));
create policy t_delete on tasks for delete to authenticated using (is_manager());

create policy cm_read on task_comments for select to authenticated using (can_see_task(task_id));
create policy cm_insert on task_comments for insert to authenticated
  with check (author_id = auth.uid() and can_see_task(task_id) and my_role() <> 'viewer');

create policy a_read on activity for select to authenticated using (is_manager() or is_member(client_id));
