import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryRepo, createMemoryUserRepo, getSharedMemoryRepo } from '../api/_lib/repo-memory.js';
import { createRateLimiter } from '../api/_lib/http.js';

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
