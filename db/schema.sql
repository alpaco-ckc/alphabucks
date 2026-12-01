-- 알파벅스 표. Supabase SQL 편집기에서 한 번 실행한다.
-- 두 표 모두 RLS를 켜고 정책을 두지 않는다 → anon 키로는 읽기·쓰기 불가, 서버의 service 키로만 접근.

create table if not exists public.alphabucks_orders (
  id              bigint generated always as identity primary key,
  stage           smallint not null check (stage in (3, 4, 5)),
  name            text not null check (char_length(name) between 1 and 12),
  menu_id         text not null,
  size            text not null check (size in ('S', 'M', 'L')),
  price           integer not null check (price > 0),
  user_id         text null,
  cancel_key_hash text null,
  status          text not null default 'received' check (status in ('received', 'making', 'done')),
  status_at       timestamptz null,
  created_at      timestamptz not null default now()
);

create index if not exists alphabucks_orders_stage_id_idx
  on public.alphabucks_orders (stage, id desc);

create table if not exists public.alphabucks_users (
  id           text primary key,
  pw_hash      text not null,
  display_name text not null,
  role         text not null default 'customer' check (role in ('customer', 'barista')),
  created_at   timestamptz not null default now()
);

alter table public.alphabucks_orders enable row level security;
alter table public.alphabucks_users  enable row level security;

-- 체험 계정은 `node db/seed.mjs` 가 출력하는 INSERT 문을 이어서 실행한다.
