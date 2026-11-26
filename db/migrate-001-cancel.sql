-- 이미 만든 alphabucks_orders 표에 주문 취소용 해시 칼럼을 더한다.
alter table public.alphabucks_orders
  add column if not exists cancel_key_hash text null;
