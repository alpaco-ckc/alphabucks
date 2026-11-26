import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryRepo, createMemoryUserRepo, getSharedMemoryRepo } from '../api/_lib/repo-memory.js';
import { createSupabaseRepo } from '../api/_lib/repo-supabase.js';
import { createRateLimiter } from '../api/_lib/http.js';
import { createApiStore } from '../public/js/stores/api.js';

const order = (n, stage = 2) => ({ stage, name: `n${n}`, menuId: 'latte', size: 'M', price: 5000 });

test('메모리 저장소: 추가·최근순·단계 구분', async () => {
  const repo = createMemoryRepo();
  const a = await repo.add(order(1));
  await repo.add(order(2));
  await repo.add(order(3, 3));
  assert.equal(a.id, 1);
  assert.ok(a.createdAt);
  const list = await repo.list({ stage: 2 });
  assert.deepEqual(list.map((o) => o.name), ['n2', 'n1']);
  assert.equal((await repo.list({ stage: 3 })).length, 1);
});

test('메모리 저장소: limit와 prune', async () => {
  const repo = createMemoryRepo();
  for (let i = 0; i < 40; i++) await repo.add(order(i));
  assert.equal((await repo.list({ stage: 2, limit: 30 })).length, 30);
  await repo.prune(10);
  assert.equal(await repo.count(), 10);
  assert.equal((await repo.list({ stage: 2 }))[0].name, 'n39');
});

test('메모리 저장소: 돌려준 값을 고쳐도 원본은 그대로', async () => {
  const repo = createMemoryRepo();
  const saved = await repo.add(order(1));
  saved.name = 'hacked';
  assert.equal((await repo.list())[0].name, 'n1');
});

test('공유 저장소는 키별로 하나', () => {
  assert.equal(getSharedMemoryRepo('t'), getSharedMemoryRepo('t'));
  assert.notEqual(getSharedMemoryRepo('t'), getSharedMemoryRepo('u'));
});

test('사용자 저장소', async () => {
  const users = createMemoryUserRepo([{ id: 'a', pwHash: 'h', displayName: 'A' }]);
  assert.equal((await users.findUser('a')).displayName, 'A');
  assert.equal(await users.findUser('b'), null);
});

test('횟수 제한: 10초에 3번', () => {
  let t = 0;
  const gate = createRateLimiter({ max: 3, windowMs: 10_000, now: () => t });
  assert.deepEqual([1, 2, 3, 4].map(() => gate.allow('ip')), [true, true, true, false]);
  assert.equal(gate.allow('other'), true);
  t = 10_001;
  assert.equal(gate.allow('ip'), true);
});

test('Supabase 저장소: delete는 id·stage·cancel_key_hash 필터로 PostgREST DELETE 호출', async () => {
  const calls = [];
  const repo = createSupabaseRepo({
    url: 'https://example.supabase.co',
    key: 'service-key',
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify([{ id: 7 }]),
      };
    },
  });

  const ok = await repo.delete({ id: 7, stage: 3, cancelKeyHash: 'sha256-hash-value' });
  assert.equal(ok, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].init.method, 'DELETE');
  assert.match(calls[0].url, /id=eq\.7/);
  assert.match(calls[0].url, /stage=eq\.3/);
  assert.match(calls[0].url, /cancel_key_hash=eq\.sha256-hash-value/);
});

test('브라우저 API 저장소: localStorage {id: cancelKey} 보관·mine 판별·예외 내성', async () => {
  const storageMap = new Map();
  const prevStorage = globalThis.localStorage;
  const prevFetch = globalThis.fetch;
  try {
    globalThis.localStorage = {
      getItem: (k) => storageMap.get(k) ?? null,
      setItem: (k, v) => storageMap.set(k, v),
      removeItem: (k) => storageMap.delete(k),
    };
    const sent = [];
    globalThis.fetch = async (url, init = {}) => {
      sent.push({ url, method: init.method ?? 'GET', body: init.body ? JSON.parse(init.body) : null });
      if ((init.method ?? 'GET') === 'POST') {
        return {
          ok: true,
          status: 201,
          json: async () => ({
            order: { id: 10, name: '민지', mine: false, menuId: 'latte', size: 'M', price: 5000 },
            cancelKey: 'k'.repeat(43),
            storage: 'memory',
          }),
        };
      }
      if (init.method === 'DELETE') {
        return { ok: true, status: 200, json: async () => ({ ok: true }) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          orders: [
            { id: 10, name: '민지', mine: false, menuId: 'latte', size: 'M', price: 5000 },
            { id: 11, name: '남의것', mine: false, menuId: 'americano', size: 'S', price: 4000 },
          ],
          storage: 'memory',
        }),
      };
    };

    const store = createApiStore('/api/v2');
    await store.add({ name: '민지', menuId: 'latte', size: 'M' });
    const savedMap = JSON.parse(storageMap.get('alphabucks:cancelKeys:/api/v2'));
    assert.equal(savedMap['10'], 'k'.repeat(43));

    const { orders } = await store.list();
    assert.equal(orders.find((o) => o.id === 10).mine, true);
    assert.equal(orders.find((o) => o.id === 11).mine, false);

    await store.remove(10);
    const delCall = sent.find((c) => c.method === 'DELETE');
    assert.deepEqual(delCall.body, { id: 10, key: 'k'.repeat(43) });
    assert.equal(JSON.parse(storageMap.get('alphabucks:cancelKeys:/api/v2'))['10'], undefined);

    // localStorage가 예외를 던져도 동작해야 한다.
    globalThis.localStorage = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
      removeItem: () => { throw new Error('blocked'); },
    };
    const storeNoStorage = createApiStore('/api/v3');
    const created = await storeNoStorage.add({ name: '민지', menuId: 'latte', size: 'M' });
    assert.equal(created.mine, true);
  } finally {
    globalThis.localStorage = prevStorage;
    globalThis.fetch = prevFetch;
  }
});
