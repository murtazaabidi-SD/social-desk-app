\set ON_ERROR_STOP on
insert into auth.users (id,email) values
 ('00000000-0000-0000-0000-000000000001','admin@t'),('00000000-0000-0000-0000-000000000002','designer@t'),
 ('00000000-0000-0000-0000-000000000003','viewer@t'),('00000000-0000-0000-0000-000000000004','new@t');
update profiles set role='admin', active=true where email='admin@t';
update profiles set role='designer', active=true where email='designer@t';
update profiles set active=true where email='viewer@t';
create function expect(ok boolean, label text) returns void language plpgsql as
$$ begin if ok is not true then raise exception 'FAIL: %', label; end if; raise notice 'PASS: %', label; end $$;
create function denied(q text, label text) returns void language plpgsql as $$
declare n bigint;
begin
  begin execute q; get diagnostics n = row_count; exception when others then raise notice 'PASS: %', label; return; end;
  if n > 0 then raise exception 'FAIL: %', label; end if;
  raise notice 'PASS: %', label;
end $$;
set role authenticated;
set test.uid = '00000000-0000-0000-0000-000000000001';
insert into clients (id,name) values ('10000000-0000-0000-0000-000000000001','Acme'),('10000000-0000-0000-0000-000000000002','Other');
insert into tasks (id,client_id,title,assignee_id) values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','Design post','00000000-0000-0000-0000-000000000002');
select expect((select count(*) from clients)=2, 'admin sees all clients');
set test.uid = '00000000-0000-0000-0000-000000000002';
select expect((select count(*) from clients)=1, 'designer sees only assigned client');
select denied($$insert into clients (name) values ('x')$$, 'designer cannot add a client');
select denied($$update tasks set title='hacked'$$, 'designer cannot rename a task');
select denied($$delete from tasks$$, 'designer cannot delete a task');
select denied($$update profiles set role='admin' where id=auth.uid()$$, 'designer cannot promote self');
update tasks set status='completed';
select expect((select completed_at is not null from tasks), 'designer can complete own task');
insert into task_comments (task_id,body) values ('20000000-0000-0000-0000-000000000001','done');
select expect((select count(*) from activity)=2, 'activity is logged');
set test.uid = '00000000-0000-0000-0000-000000000003';
select expect((select count(*) from clients)=0 and (select count(*) from tasks)=0, 'unassigned viewer sees nothing');
set test.uid = '00000000-0000-0000-0000-000000000004';
select expect((select count(*) from profiles)=1 and (select count(*) from clients)=0, 'unapproved account sees only itself');
select denied($$update profiles set active=true where id=auth.uid()$$, 'unapproved account cannot activate itself');
