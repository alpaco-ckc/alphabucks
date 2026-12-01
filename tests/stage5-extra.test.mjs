import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryRepo } from '../api/_lib/repo-memory.js';
import { createOrdersHandler } from '../api/_lib/orders-handler.js';
import { createStatusHandler } from '../api/_lib/status-handler.js';
import { createSupabaseRepo } from '../api/_lib/repo-supabase.js';
import { createShopStore } from '../public/js/stores/stage5-shop.js';

const barista = { id: 'barista', name: 'barista', role: 'barista' };
const input = { name: '민지', menuId: 'latte', size: 'M', price: 5000, stage: 5 };
async function call(handler, body, method = 'POST') {
  const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; },
    end(text) { this.body = JSON.parse(text); } };
  await handler({ method, body, headers: {}, socket: {} }, res);
  return res;
}
function ordersHandler(repo, viewer = null) {
  return createOrdersHandler({ stage: 5, getRepo: () => ({ repo, storage: 'memory' }), getUser: () => viewer });
}
function statusHandler(repo, extras = {}) {
  return createStatusHandler({ stage: 5, getRepo: () => ({ repo, storage: 'memory' }), getUser: () => barista, ...extras });
}

test('5단계 동시 상태 변경: 같은 상태에서 한 명만 성공, 나머지는 409', async () => {
  const repo = createMemoryRepo();
  const order = await repo.add(input);
  const handler = statusHandler(repo);
  const replies = await Promise.all([
    call(handler, { id: order.id, to: 'making' }), call(handler, { id: order.id, to: 'making' }),
  ]);
  assert.deepEqual(replies.map((r) => r.statusCode).sort(), [200, 409]);
  assert.equal(replies.find((r) => r.statusCode === 409).body.error,
    '다른 사람이 먼저 바꿨어요. 새로 보기를 눌러 주세요.');
});

test('5단계 상태 요청: 잘못된 JSON·상태는 400, 제한 초과는 429', async () => {
  const repo = createMemoryRepo();
  const handler = statusHandler(repo);
  for (const body of ['{', null, { to: '__proto__' }]) {
    assert.equal((await call(handler, body)).statusCode, 400);
  }
  assert.equal((await call(statusHandler(repo, { limiter: { allow: () => false } }), {})).statusCode, 429);
});

test('5단계 주문 소유권: 같은 계정·이름이어도 cancelKey만 쓰고 키는 노출하지 않음', async () => {
  const repo = createMemoryRepo();
  const h = ordersHandler(repo, { id: 'test1', name: '민지', role: 'customer' });
  const created = await call(h, input);
  assert.equal(created.statusCode, 201);
  assert.equal(created.body.order.mine, false);
  assert.notEqual(created.body.order.name, input.name);
  const stored = await repo.findOrder({ id: created.body.order.id, stage: 5 });
  assert.equal(stored.userId, null);
  const listed = await call(h, undefined, 'GET');
  for (const key of ['cancelKeyHash', 'cancelKey', 'userId']) assert.equal(key in listed.body.orders[0], false);
  assert.equal((await call(h, { id: stored.id }, 'DELETE')).statusCode, 403);
  assert.equal((await call(h, { id: stored.id, key: created.body.cancelKey }, 'DELETE')).statusCode, 200);
});

test('5단계 오래된 미완료 주문도 목록·상태 변경에서 누락하지 않음', async () => {
  const repo = createMemoryRepo();
  const oldest = await repo.add(input);
  for (let i = 0; i < 35; i++) await repo.add(input);
  const list = await call(ordersHandler(repo), undefined, 'GET');
  assert.equal(list.body.orders.length, 36);
  const moved = await call(statusHandler(repo), { id: oldest.id, to: 'making' });
  assert.equal(moved.statusCode, 200);
});

test('Supabase 상태 충돌·정확한 주문 조회·역할 조회 계약', async () => {
  const calls = [];
  const repo = createSupabaseRepo({ url: 'https://example.invalid', key: 'test',
    fetchImpl: async (url, init = {}) => {
      calls.push({ url, init });
      return { ok: true, status: 200, text: async () => JSON.stringify(
        String(url).includes('alphabucks_users') ? [{ id: 'barista', role: 'barista' }] : [],
      ) };
    },
  });
  assert.equal(await repo.setStatus({ id: 7, stage: 5, from: 'received', to: 'making' }), null);
  assert.equal(await repo.findOrder({ id: 7, stage: 5 }), null);
  assert.equal(new URL(calls[1].url).searchParams.get('id'), 'eq.7');
  assert.equal(new URL(calls[1].url).searchParams.get('stage'), 'eq.5');
  assert.equal((await repo.findUser('barista')).role, 'barista');
  assert.ok(new URL(calls[2].url).searchParams.get('select').split(',').includes('role'));
});

test('손님 저장소: 내 이름 복원·타인 이름 유지·새로고침 후 완료 알림 한 번', async () => {
  const previous = { fetch: globalThis.fetch, storage: Object.getOwnPropertyDescriptor(globalThis, 'localStorage') };
  const saved = new Map();
  let state = 'received';
  try {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
      getItem: (k) => saved.get(k), setItem: (k, v) => saved.set(k, v), removeItem: (k) => saved.delete(k),
    } });
    globalThis.fetch = async (_url, init) => ({ ok: true, json: async () => init.method === 'POST'
      ? { order: { id: 1, name: '민*', status: state }, cancelKey: 'key' }
      : { orders: [{ id: 1, name: '민*', status: state }, { id: 2, name: '손*', status: 'done' }] },
    });
    const store = createShopStore();
    await store.add(input);
    let orders = (await store.list()).orders;
    assert.equal(orders[0].name, '민지');
    assert.equal(orders[0].mine, true);
    assert.equal(orders[1].name, '손*');
    assert.equal(store.takeCompleted(orders), false);
    state = 'done';
    orders = (await store.list()).orders;
    assert.equal(store.takeCompleted(orders), true);
    assert.equal(store.takeCompleted(orders), false);
    const reloaded = createShopStore();
    assert.equal(reloaded.takeCompleted((await reloaded.list()).orders), false);
    assert.equal((await reloaded.list()).orders[0].name, '민지');
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('blocked'); } });
    const blocked = createShopStore();
    state = 'received';
    await blocked.add(input);
    assert.equal((await blocked.list()).orders[0].name, '민지');
    state = 'done';
    assert.equal(blocked.takeCompleted((await blocked.list()).orders), true);
    assert.equal(blocked.takeCompleted((await blocked.list()).orders), false);
  } finally {
    globalThis.fetch = previous.fetch;
    if (previous.storage) Object.defineProperty(globalThis, 'localStorage', previous.storage);
    else delete globalThis.localStorage;
  }
});
