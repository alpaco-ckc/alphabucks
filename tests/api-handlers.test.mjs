import test from 'node:test';
import assert from 'node:assert/strict';
import { createOrdersHandler } from '../api/_lib/orders-handler.js';
import { createLoginHandler, createMeHandler, createLogoutHandler } from '../api/_lib/auth-handlers.js';
import { createMemoryRepo, createMemoryUserRepo } from '../api/_lib/repo-memory.js';
import { createRateLimiter } from '../api/_lib/http.js';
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
  assert.equal((await call(h, { method: 'DELETE' })).statusCode, 405);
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
  assert.deepEqual(ok.body.user, { id: 'test1', name: 'test1' });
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
