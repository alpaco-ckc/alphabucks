// 로그인·로그아웃·내 정보 핸들러 공장.
import { verifyPassword } from './password.js';
import { signSession, sessionCookie, clearSessionCookie, readSessionUser } from './session.js';
import { MSG, sendJson, readJson, clientIp, createRateLimiter } from './http.js';

const ID_RE = /^[a-z0-9_-]{1,32}$/;

/**
 * @param {object} o
 * @param {() => {findUser(id)}} o.getUserRepo
 * @param {() => string|null} o.getSecret
 */
export function createLoginHandler({ getUserRepo, getSecret, limiter }) {
  const gate = limiter ?? createRateLimiter({ max: 5, windowMs: 10_000 });
  return async function loginHandler(req, res) {
    if (req.method !== 'POST') return sendJson(res, 405, { error: MSG.method }, { Allow: 'POST' });
    try {
      const secret = getSecret();
      if (!secret) return sendJson(res, 500, { error: MSG.config });
      if (!gate.allow(clientIp(req))) {
        return sendJson(res, 429, { error: '로그인 시도가 너무 빨라요. 10초 뒤에 다시 해 주세요.' });
      }
      let body;
      try {
        body = await readJson(req);
      } catch {
        return sendJson(res, 400, { error: MSG.badJson });
      }
      const id = String(body?.id ?? '').trim().toLowerCase();
      const password = String(body?.password ?? '');
      if (!ID_RE.test(id) || password.length < 1 || password.length > 128) {
        return sendJson(res, 401, { error: MSG.badLogin });
      }
      const user = await getUserRepo().findUser(id);
      const ok = user ? await verifyPassword(password, user.pwHash) : false;
      if (!ok) return sendJson(res, 401, { error: MSG.badLogin });

      const name = user.displayName || user.id;
      const role = user.role ?? 'customer';
      const token = signSession({ uid: user.id, name, role }, secret);
      return sendJson(res, 200, { user: { id: user.id, name, role } }, { 'Set-Cookie': sessionCookie(token) });
    } catch (err) {
      console.error('login failed:', err?.message);
      return sendJson(res, 500, { error: MSG.server });
    }
  };
}

export function createLogoutHandler() {
  return async function logoutHandler(req, res) {
    if (req.method !== 'POST') return sendJson(res, 405, { error: MSG.method }, { Allow: 'POST' });
    return sendJson(res, 200, { user: null }, { 'Set-Cookie': clearSessionCookie() });
  };
}

export function createMeHandler({ getSecret }) {
  return async function meHandler(req, res) {
    if (req.method !== 'GET') return sendJson(res, 405, { error: MSG.method }, { Allow: 'GET' });
    const secret = getSecret();
    const user = secret ? readSessionUser(req, secret) : null;
    return sendJson(res, 200, { user });
  };
}
