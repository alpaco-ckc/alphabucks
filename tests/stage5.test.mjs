// 5단계(바리스타 화면) 완성 조건 시험. 구현 전에 먼저 쓴다(docs/features/stage5-barista.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STATUSES, STATUS_LABEL, nextStatus, canMove,
} from '../shared/order-core.js';
import { createOrdersHandler } from '../api/_lib/orders-handler.js';
import { createStatusHandler } from '../api/_lib/status-handler.js';
import { createLoginHandler } from '../api/_lib/auth-handlers.js';
import { createMemoryRepo, createMemoryUserRepo } from '../api/_lib/repo-memory.js';
import { createSupabaseRepo } from '../api/_lib/repo-supabase.js';
import { createRateLimiter } from '../api/_lib/http.js';
import { hashPassword } from '../api/_lib/password.js';
import { readSessionUser, COOKIE_NAME } from '../api/_lib/session.js';
import { userRepo } from '../api/_lib/wiring.js';

function fakeReq({ method = 'GET', body, ip = '1.1.1.1', cookie } = {}) {
  return { method, body, headers: { 'x-forwarded-for': ip, ...(cookie ? { cookie } : {}) }, socket: {} };
}
function fakeRes() {
  const res = { statusCode: 200, headers: {}, body: null };
  res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v; };
  res.end = (text) => { res.body = text ? JSON.parse(text) : null; };
  return res;
}
async function call(handler, opts) {
  const res = fakeRes();
  await handler(fakeReq(opts), res);
  return res;
}
const open = () => createRateLimiter({ max: 100, windowMs: 1000 });
const good = { name: '민지네', menuId: 'latte', size: 'M' };
const barista = { id: 'barista', name: 'barista', role: 'barista' };
const customer = { id: 'test1', name: 'test1', role: 'customer' };

function stage5(repo, viewer = null) {
  return createOrdersHandler({
    stage: 5, getRepo: () => ({ repo, storage: 'memory' }), getUser: () => viewer, limiter: open(),
  });
}
function statusH(repo, viewer) {
  return createStatusHandler({
    stage: 5, getRepo: () => ({ repo, storage: 'memory' }), getUser: () => viewer, limiter: open(),
  });
}

// ---------- 순수 로직 ----------

test('상태 규칙: 들어옴 → 만드는 중 → 완료, 앞으로만', () => {
  assert.deepEqual([...STATUSES], ['received', 'making', 'done']);
  assert.equal(STATUS_LABEL.received, '주문 들어옴');
  assert.equal(STATUS_LABEL.making, '만드는 중');
  assert.equal(STATUS_LABEL.done, '음료 나왔어요');
  assert.equal(nextStatus('received'), 'making');
  assert.equal(nextStatus('making'), 'done');
  assert.equal(nextStatus('done'), null);
  assert.equal(nextStatus('weird'), null);
  assert.equal(canMove('received', 'making'), true);
  assert.equal(canMove('making', 'done'), true);
  assert.equal(canMove('received', 'done'), false); // 건너뛰기
  assert.equal(canMove('done', 'making'), false);   // 되돌리기
  assert.equal(canMove('making', 'received'), false);
  assert.equal(canMove('received', 'received'), false);
});

// ---------- 손님 주문 ----------

test('5단계 주문: 로그인 없이 주문, 처음 상태는 received, cancelKey 받음', async () => {
  const repo = createMemoryRepo();
  const post = await call(stage5(repo), { method: 'POST', body: good });
  assert.equal(post.statusCode, 201);
  assert.equal(post.body.order.status, 'received');
  assert.equal(typeof post.body.cancelKey, 'string');
  assert.ok(post.body.order.price > 0);
});

test('5단계 목록: 손님에게는 이름을 가리고, 바리스타에게는 보인다, 상태가 함께 온다', async () => {
  const repo = createMemoryRepo();
  await call(stage5(repo), { method: 'POST', body: good });
  const guest = await call(stage5(repo, null));
  assert.equal(guest.statusCode, 200);
  assert.notEqual(guest.body.orders[0].name, '민지네');
  assert.equal(guest.body.orders[0].status, 'received');
  const asCustomer = await call(stage5(repo, customer));
  assert.notEqual(asCustomer.body.orders[0].name, '민지네');
  const asBarista = await call(stage5(repo, barista));
  assert.equal(asBarista.body.orders[0].name, '민지네');
});

test('1~4단계 응답 모양은 그대로(상태 칸이 끼어들지 않음)', async () => {
  const repo = createMemoryRepo();
  const h = createOrdersHandler({ stage: 3, getRepo: () => ({ repo, storage: 'memory' }), limiter: open() });
  await call(h, { method: 'POST', body: good });
  const get = await call(h);
  assert.equal(get.body.orders[0].name, '민지네');
  assert.equal(get.body.orders[0].status, undefined);
});

// ---------- 바리스타 상태 바꾸기 ----------

test('상태 바꾸기: 로그인 없음·손님 계정은 403', async () => {
  const repo = createMemoryRepo();
  const { body } = await call(stage5(repo), { method: 'POST', body: good });
  const id = body.order.id;
  assert.equal((await call(statusH(repo, null), { method: 'POST', body: { id, to: 'making' } })).statusCode, 403);
  assert.equal((await call(statusH(repo, customer), { method: 'POST', body: { id, to: 'making' } })).statusCode, 403);
  const list = await call(stage5(repo, barista));
  assert.equal(list.body.orders[0].status, 'received');
});

test('상태 바꾸기: 바리스타는 앞으로 한 칸씩, 건너뛰기·되돌리기는 400', async () => {
  const repo = createMemoryRepo();
  const { body } = await call(stage5(repo), { method: 'POST', body: good });
  const id = body.order.id;
  const h = statusH(repo, barista);
  assert.equal((await call(h, { method: 'POST', body: { id, to: 'done' } })).statusCode, 400);
  const toMaking = await call(h, { method: 'POST', body: { id, to: 'making' } });
  assert.equal(toMaking.statusCode, 200);
  assert.equal(toMaking.body.order.status, 'making');
  assert.ok(toMaking.body.order.statusAt);
  assert.equal((await call(h, { method: 'POST', body: { id, to: 'received' } })).statusCode, 400);
  assert.equal((await call(h, { method: 'POST', body: { id, to: 'done' } })).statusCode, 200);
  assert.equal((await call(h, { method: 'POST', body: { id, to: 'making' } })).statusCode, 400);
  assert.equal((await call(h, { method: 'POST', body: { id, to: 'nope' } })).statusCode, 400);
  const guest = await call(stage5(repo, null));
  assert.equal(guest.body.orders[0].status, 'done');
});

test('상태 바꾸기: 없는 주문·다른 단계 주문은 404, GET은 405', async () => {
  const repo = createMemoryRepo();
  const s4 = await repo.add({ stage: 4, name: 'test1', menuId: 'latte', size: 'M', price: 5000 });
  const h = statusH(repo, barista);
  assert.equal((await call(h, { method: 'POST', body: { id: 999, to: 'making' } })).statusCode, 404);
  assert.equal((await call(h, { method: 'POST', body: { id: s4.id, to: 'making' } })).statusCode, 404);
  assert.equal((await call(h, { method: 'GET' })).statusCode, 405);
});

// ---------- 저장소 ----------

test('메모리 저장소 setStatus: from이 맞을 때만 바꾼다', async () => {
  const repo = createMemoryRepo();
  const row = await repo.add({ stage: 5, name: 'a', menuId: 'latte', size: 'M', price: 5000 });
  assert.equal(row.status, 'received');
  assert.equal(await repo.setStatus({ id: row.id, stage: 5, from: 'making', to: 'done' }), null);
  const moved = await repo.setStatus({ id: row.id, stage: 5, from: 'received', to: 'making' });
  assert.equal(moved.status, 'making');
  assert.ok(moved.statusAt);
  assert.equal(await repo.setStatus({ id: row.id, stage: 4, from: 'making', to: 'done' }), null);
});

test('Supabase 저장소: setStatus는 id·stage·status 조건으로 PATCH, 목록은 status를 읽는다', async () => {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const row = {
      id: 7, stage: 5, name: 'a', menu_id: 'latte', size: 'M', price: 5000, user_id: null,
      created_at: '2026-12-01T00:00:00Z', status: 'making', status_at: '2026-12-01T00:01:00Z',
    };
    return { ok: true, status: 200, text: async () => JSON.stringify([row]) };
  };
  const repo = createSupabaseRepo({ url: 'https://x.supabase.co', key: 'k', fetchImpl });
  const moved = await repo.setStatus({ id: 7, stage: 5, from: 'received', to: 'making' });
  assert.equal(moved.status, 'making');
  assert.equal(moved.statusAt, '2026-12-01T00:01:00Z');
  const patch = calls[0];
  assert.equal(patch.init.method, 'PATCH');
  assert.match(patch.url, /id=eq\.7/);
  assert.match(patch.url, /stage=eq\.5/);
  assert.match(patch.url, /status=eq\.received/);
  assert.equal(JSON.parse(patch.init.body).status, 'making');
  const listed = await repo.list({ stage: 5 });
  assert.equal(listed[0].status, 'making');
  assert.match(calls[1].url, /select=[^&]*status/);
});

// ---------- 로그인 역할 ----------

test('로그인: 바리스타 계정은 세션에 role=barista, 손님은 customer', async () => {
  const users = createMemoryUserRepo([
    { id: 'barista', pwHash: await hashPassword('barista'), displayName: 'barista', role: 'barista' },
    { id: 'test1', pwHash: await hashPassword('test1'), displayName: 'test1' },
  ]);
  const secret = 'x'.repeat(40);
  const h = createLoginHandler({ getUserRepo: () => users, getSecret: () => secret, limiter: open() });
  for (const [id, role] of [['barista', 'barista'], ['test1', 'customer']]) {
    const res = await call(h, { method: 'POST', body: { id, password: id } });
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.user.role, role);
    const token = String(res.headers['set-cookie']).split(';')[0].split('=').slice(1).join('=');
    const user = readSessionUser({ headers: { cookie: `${COOKIE_NAME}=${token}` } }, secret);
    assert.equal(user.role, role);
  }
});

test('DB 없을 때 체험 계정: barista/barista가 있고 역할이 barista', async () => {
  const repo = userRepo({});
  const b = await repo.findUser('barista');
  assert.ok(b);
  assert.equal(b.role, 'barista');
  const t = await repo.findUser('test1');
  assert.notEqual(t.role, 'barista');
});
