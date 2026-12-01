import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword } from '../api/_lib/password.js';
import {
  signSession, verifySession, parseCookies, sessionCookie, clearSessionCookie, readSessionUser, COOKIE_NAME,
} from '../api/_lib/session.js';

test('비밀번호: 해시 후 확인, 틀리면 거부', async () => {
  const hash = await hashPassword('test1');
  assert.match(hash, /^scrypt\$16384\$8\$1\$/);
  assert.equal(await verifyPassword('test1', hash), true);
  assert.equal(await verifyPassword('test2', hash), false);
  assert.notEqual(await hashPassword('test1'), hash, '소금이 달라 해시도 달라야 함');
});

test('비밀번호: 망가진 해시는 false', async () => {
  assert.equal(await verifyPassword('x', 'plain'), false);
  assert.equal(await verifyPassword('x', 'scrypt$1$2$3$aa$bb'), false);
  assert.equal(await verifyPassword(undefined, 'x'), false);
});

const SECRET = 'test-secret';

test('세션: 서명한 토큰은 통과', () => {
  const token = signSession({ uid: 'test1', name: 'test1' }, SECRET);
  const body = verifySession(token, SECRET);
  assert.equal(body.uid, 'test1');
});

test('세션: 변조·다른 키·만료는 거부', () => {
  const token = signSession({ uid: 'test1' }, SECRET, { now: 0, ttlSec: 100 });
  const [data, sig] = token.split('.');
  const forged = Buffer.from(JSON.stringify({ uid: 'test2', exp: 9e9 })).toString('base64url');
  assert.equal(verifySession(`${forged}.${sig}`, SECRET, { now: 0 }), null);
  assert.equal(verifySession(`${data}.${sig.slice(0, -2)}aa`, SECRET, { now: 0 }), null);
  assert.equal(verifySession(token, 'other', { now: 0 }), null);
  assert.equal(verifySession(token, SECRET, { now: 101_000 }), null);
  assert.ok(verifySession(token, SECRET, { now: 50_000 }));
  assert.equal(verifySession('garbage', SECRET), null);
  assert.equal(verifySession(undefined, SECRET), null);
});

test('쿠키: HttpOnly·Secure·SameSite=Lax', () => {
  const c = sessionCookie('abc');
  for (const part of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/']) assert.ok(c.includes(part), part);
  assert.ok(clearSessionCookie().includes('Max-Age=0'));
  assert.deepEqual(parseCookies('a=1; b=%ED%95%9C'), { a: '1', b: '한' });
});

test('요청 쿠키에서 사용자 읽기', () => {
  const token = signSession({ uid: 'test3', name: 'test3' }, SECRET);
  const req = { headers: { cookie: `x=1; ${COOKIE_NAME}=${token}` } };
  assert.deepEqual(readSessionUser(req, SECRET), { id: 'test3', name: 'test3', role: 'customer' });
  assert.equal(readSessionUser({ headers: {} }, SECRET), null);
});
