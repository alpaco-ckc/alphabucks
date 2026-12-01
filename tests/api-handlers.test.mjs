import test from 'node:test';
import assert from 'node:assert/strict';
import { createOrdersHandler } from '../api/_lib/orders-handler.js';
import { createLoginHandler, createMeHandler, createLogoutHandler } from '../api/_lib/auth-handlers.js';
import { createMemoryRepo, createMemoryUserRepo } from '../api/_lib/repo-memory.js';
import { createRateLimiter, createFailBlocker, hashCancelKey } from '../api/_lib/http.js';
import { hashPassword } from '../api/_lib/password.js';
import { signSession, COOKIE_NAME } from '../api/_lib/session.js';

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
const good = { name: '민지', menuId: 'latte', size: 'M' };
const open = () => createRateLimiter({ max: 100, windowMs: 1000 });

test('주문 API: POST 후 GET에 보임, 가격은 서버가 계산', async () => {
  const repo = createMemoryRepo();
  const h = createOrdersHandler({ stage: 2, getRepo: () => ({ repo, storage: 'memory' }), limiter: open() });
  const post = await call(h, { method: 'POST', body: { ...good, price: 1 } });
  assert.equal(post.statusCode, 201);
  assert.equal(post.body.order.price, 5000);
  const get = await call(h);
  assert.equal(get.statusCode, 200);
  assert.equal(get.body.orders.length, 1);
  assert.equal(get.body.storage, 'memory');
  assert.equal(get.headers['cache-control'], 'no-store');
});

test('주문 API: 잘못된 입력은 한국어 400', async () => {
  const repo = createMemoryRepo();
  const h = createOrdersHandler({ stage: 3, getRepo: () => ({ repo, storage: 'db' }), limiter: open() });
  for (const body of [{ ...good, name: '' }, { ...good, name: 'x'.repeat(13) }, { ...good, menuId: 'beer' }, { ...good, size: 'XL' }]) {
    const res = await call(h, { method: 'POST', body });
    assert.equal(res.statusCode, 400);
    assert.match(res.body.error, /[가-힣]/);
  }
  assert.equal((await call(h, { method: 'POST', body: 'not json{' })).statusCode, 400);
  assert.equal((await call(h, { method: 'PUT' })).statusCode, 405);
});

test('주문 API: 같은 IP 10초에 3번까지', async () => {
  const repo = createMemoryRepo();
  const h = createOrdersHandler({ stage: 2, getRepo: () => ({ repo, storage: 'memory' }) });
  const codes = [];
  for (let i = 0; i < 4; i++) codes.push((await call(h, { method: 'POST', body: good, ip: '9.9.9.9' })).statusCode);
  assert.deepEqual(codes, [201, 201, 201, 429]);
  assert.equal((await call(h, { method: 'POST', body: good, ip: '8.8.8.8' })).statusCode, 201);
});

test('주문 API: 저장소 오류는 키·스택 없이 500', async () => {
  const broken = { list: async () => { throw new Error('secret-key-abc stack'); } };
  const h = createOrdersHandler({ stage: 3, getRepo: () => ({ repo: broken, storage: 'db' }) });
  const original = console.error;
  console.error = () => {};
  const res = await call(h);
  console.error = original;
  assert.equal(res.statusCode, 500);
  assert.ok(!JSON.stringify(res.body).includes('secret'));
});

test('주문 API: 삽입 뒤 prune(500) 한 번', async () => {
  const repo = createMemoryRepo();
  let keep = null;
  repo.prune = async (n) => { keep = n; };
  const h = createOrdersHandler({ stage: 3, getRepo: () => ({ repo, storage: 'db' }), limiter: open() });
  await call(h, { method: 'POST', body: good });
  assert.equal(keep, 500);
});

test('4단계 주문: 로그인 필요, 계정 이름으로 저장, 남의 이름은 가림', async () => {
  const repo = createMemoryRepo();
  let viewer = null;
  const h = createOrdersHandler({
    stage: 4, getRepo: () => ({ repo, storage: 'db' }), getUser: () => viewer, requireLogin: true, limiter: open(),
  });
  assert.equal((await call(h, { method: 'POST', body: good })).statusCode, 401);
  viewer = { id: 'test3', name: 'test3' };
  const post = await call(h, { method: 'POST', body: { ...good, name: '다른사람' } });
  assert.equal(post.statusCode, 201);
  assert.equal(post.body.order.name, 'test3');
  assert.equal(post.body.order.mine, true);
  viewer = { id: 'test1', name: 'test1' };
  const seen = (await call(h)).body.orders[0];
  assert.equal(seen.name, 'te*t3');
  assert.equal(seen.mine, false);
  assert.equal('userId' in seen, false);
  viewer = null;
  assert.equal((await call(h)).body.orders[0].name, 'te*t3');
});

test('로그인·내 정보·로그아웃', async () => {
  const users = createMemoryUserRepo([{ id: 'test1', pwHash: await hashPassword('test1'), displayName: 'test1' }]);
  const getSecret = () => 's3cret';
  const login = createLoginHandler({ getUserRepo: () => users, getSecret, limiter: open() });
  const bad = await call(login, { method: 'POST', body: { id: 'test1', password: 'nope' } });
  assert.equal(bad.statusCode, 401);
  assert.equal((await call(login, { method: 'POST', body: { id: 'ghost', password: 'x' } })).statusCode, 401);
  const ok = await call(login, { method: 'POST', body: { id: ' TEST1 ', password: 'test1' } });
  assert.equal(ok.statusCode, 200);
  assert.deepEqual(ok.body.user, { id: 'test1', name: 'test1', role: 'customer' });
  const cookie = ok.headers['set-cookie'];
  assert.match(cookie, /HttpOnly; Secure; SameSite=Lax/);

  const me = createMeHandler({ getSecret });
  const token = cookie.split(';')[0];
  assert.equal((await call(me, { cookie: token })).body.user.id, 'test1');
  assert.equal((await call(me)).body.user, null);
  const forged = `${COOKIE_NAME}=${signSession({ uid: 'test2' }, 'wrong')}`;
  assert.equal((await call(me, { cookie: forged })).body.user, null);

  const out = await call(createLogoutHandler(), { method: 'POST' });
  assert.match(out.headers['set-cookie'], /Max-Age=0/);
});

test('로그인: 비밀 키가 없으면 설정 오류', async () => {
  const login = createLoginHandler({ getUserRepo: () => createMemoryUserRepo(), getSecret: () => null });
  const res = await call(login, { method: 'POST', body: { id: 'test1', password: 'test1' } });
  assert.equal(res.statusCode, 500);
});

test('2·3단계 주문 취소: cancelKey 해시만 저장하고 맞을 때만 삭제, 틀리면 403', async () => {
  const repo = createMemoryRepo();
  const h = createOrdersHandler({ stage: 3, getRepo: () => ({ repo, storage: 'memory' }), limiter: open() });

  const post = await call(h, { method: 'POST', body: good });
  assert.equal(post.statusCode, 201);
  const { order, cancelKey } = post.body;
  assert.equal(typeof cancelKey, 'string');
  assert.ok(Buffer.from(cancelKey, 'base64url').length >= 32, 'cancelKey는 32바이트 이상');

  // 저장소에는 해시만 있고 평문 cancelKey는 없어야 한다.
  const rawRows = await repo.list({ stage: 3 });
  assert.equal(rawRows.length, 1);
  assert.equal(rawRows[0].cancelKeyHash, hashCancelKey(cancelKey));
  assert.ok(!JSON.stringify(rawRows).includes(cancelKey), '평문 key가 저장소에 없어야 함');

  // GET 응답에는 cancelKey나 cancelKeyHash가 노출되지 않는다.
  const get1 = await call(h);
  assert.ok(!JSON.stringify(get1.body).includes(cancelKey));
  assert.ok(!JSON.stringify(get1.body).includes(rawRows[0].cancelKeyHash));

  // 틀린 key 또는 빈 key는 403이고 주문이 남는다.
  assert.equal((await call(h, { method: 'DELETE', body: { id: order.id, key: 'wrong-key' } })).statusCode, 403);
  assert.equal((await call(h, { method: 'DELETE', body: { id: order.id } })).statusCode, 403);
  assert.equal((await call(h)).body.orders.length, 1);

  // 맞는 key를 보내면 200이고 주문이 지워진다.
  const del = await call(h, { method: 'DELETE', body: { id: order.id, key: cancelKey } });
  assert.equal(del.statusCode, 200);
  assert.equal((await call(h)).body.orders.length, 0);
});

test('4단계 주문 취소: 본인 주문만 삭제, 남의 주문은 403', async () => {
  const repo = createMemoryRepo();
  let viewer = { id: 'test1', name: 'test1' };
  const h = createOrdersHandler({
    stage: 4,
    getRepo: () => ({ repo, storage: 'memory' }),
    getUser: () => viewer,
    requireLogin: true,
    limiter: open(),
  });

  const post = await call(h, { method: 'POST', body: good });
  assert.equal(post.statusCode, 201);
  const orderId = post.body.order.id;

  // 비로그인 상태에서는 401
  viewer = null;
  assert.equal((await call(h, { method: 'DELETE', body: { id: orderId } })).statusCode, 401);

  // test2가 test1의 주문을 지우려 하면 403
  viewer = { id: 'test2', name: 'test2' };
  const forbidden = await call(h, { method: 'DELETE', body: { id: orderId } });
  assert.equal(forbidden.statusCode, 403);
  assert.equal((await call(h)).body.orders.length, 1);

  // test1 본인이 지우면 200
  viewer = { id: 'test1', name: 'test1' };
  const ok = await call(h, { method: 'DELETE', body: { id: orderId } });
  assert.equal(ok.statusCode, 200);
  assert.equal((await call(h)).body.orders.length, 0);
});

test('강사용 전체 비우기: RESET_CODE 없음 403, 맞음 전체 삭제, 틀림 5번 뒤 10분 막힘', async () => {
  const repo = createMemoryRepo();
  let now = 1_000_000;
  let resetCode = undefined;
  const resetBlocker = createFailBlocker({ max: 5, windowMs: 10 * 60 * 1000, now: () => now });
  const h2 = createOrdersHandler({
    stage: 2,
    getRepo: () => ({ repo, storage: 'memory' }),
    limiter: open(),
    resetBlocker,
    getResetCode: () => resetCode,
  });

  await call(h2, { method: 'POST', body: good });
  await call(h2, { method: 'POST', body: { name: '준호', menuId: 'americano', size: 'S' } });
  await repo.add({ stage: 3, name: '다른단계', menuId: 'latte', size: 'M', price: 5000 });

  // 1) RESET_CODE가 설정되지 않았으면 403과 안내 문구
  const noCode = await call(h2, { method: 'DELETE', body: { resetCode: 'any' } });
  assert.equal(noCode.statusCode, 403);
  assert.equal(noCode.body.error, '강사용 코드가 설정되지 않았어요');
  assert.equal((await call(h2)).body.orders.length, 2);

  // 2) RESET_CODE가 맞으면 해당 단계 주문만 모두 삭제
  resetCode = 'teacher-secret';
  const cleared = await call(h2, { method: 'DELETE', body: { resetCode: 'teacher-secret' } });
  assert.equal(cleared.statusCode, 200);
  assert.equal((await call(h2)).body.orders.length, 0);
  assert.equal((await repo.list({ stage: 3 })).length, 1, '다른 단계 주문은 유지');

  // 3) 같은 IP에서 틀린 코드 5번이면 10분 동안 맞는 코드도 막힘
  await call(h2, { method: 'POST', body: good });
  for (let i = 0; i < 5; i++) {
    const res = await call(h2, { method: 'DELETE', body: { resetCode: `wrong-${i}` }, ip: '7.7.7.7' });
    assert.equal(res.statusCode, 403);
  }
  const blocked = await call(h2, { method: 'DELETE', body: { resetCode: 'teacher-secret' }, ip: '7.7.7.7' });
  assert.equal(blocked.statusCode, 429);
  assert.equal((await call(h2)).body.orders.length, 1, '잠긴 동안에는 삭제되지 않음');

  // 다른 IP는 영향 없음, 10분 뒤에는 잠금 해제
  now += 10 * 60 * 1000 + 1;
  const unblocked = await call(h2, { method: 'DELETE', body: { resetCode: 'teacher-secret' }, ip: '7.7.7.7' });
  assert.equal(unblocked.statusCode, 200);
  assert.equal((await call(h2)).body.orders.length, 0);
});

test('서버 다시 켜기: 메모리 단계는 주문이 지워지고, DB 단계는 남는다', async () => {
  const mem = createMemoryRepo();
  const h2 = createOrdersHandler({ stage: 2, getRepo: () => ({ repo: mem, storage: 'memory' }), limiter: open() });
  await call(h2, { method: 'POST', body: good });
  await call(h2, { method: 'POST', body: good });
  const r2 = await call(h2, { method: 'POST', body: { restart: true } });
  assert.equal(r2.statusCode, 200);
  assert.equal(r2.body.cleared, true);
  assert.equal((await call(h2)).body.orders.length, 0);

  const db = createMemoryRepo();
  const h3 = createOrdersHandler({ stage: 3, getRepo: () => ({ repo: db, storage: 'db' }), limiter: open() });
  await call(h3, { method: 'POST', body: good });
  const r3 = await call(h3, { method: 'POST', body: { restart: true } });
  assert.equal(r3.statusCode, 200);
  assert.equal(r3.body.cleared, false);
  assert.equal(r3.body.kept, 1);
  assert.equal((await call(h3)).body.orders.length, 1);
});

test('서버 다시 켜기: restart가 true가 아니면 일반 주문으로 검사한다', async () => {
  const mem = createMemoryRepo();
  const h2 = createOrdersHandler({ stage: 2, getRepo: () => ({ repo: mem, storage: 'memory' }), limiter: open() });
  await call(h2, { method: 'POST', body: good });
  const res = await call(h2, { method: 'POST', body: { restart: 'true' } });
  assert.equal(res.statusCode, 400);
  assert.equal((await call(h2)).body.orders.length, 1);
});