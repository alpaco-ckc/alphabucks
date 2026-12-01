-- migrate-001-cancel.sql 다음에 실행한다. 기존 주문과 계정은 보존한다.
begin;
do $$
declare stage_check record;
begin
  for stage_check in
    select c.conname from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
    where c.conrelid = 'public.alphabucks_orders'::regclass
      and c.contype = 'c' and a.attname = 'stage'
  loop
    execute format('alter table public.alphabucks_orders drop constraint %I', stage_check.conname);
  end loop;
end $$;
alter table public.alphabucks_orders
  add constraint alphabucks_orders_stage_check check (stage in (3, 4, 5)),
  add column if not exists status text not null default 'received'
    check (status in ('received', 'making', 'done')),
  add column if not exists status_at timestamptz null;
alter table public.alphabucks_users
  add column if not exists role text not null default 'customer'
    check (role in ('customer', 'barista'));
commit;
