// HMAC 서명 쿠키 세션. 토큰 = base64url(JSON) + "." + base64url(HMAC-SHA256)
import { createHmac, timingSafeEqual } from 'node:crypto';

export const COOKIE_NAME = 'ab_session';
export const SESSION_TTL_SEC = 60 * 60 * 8; // 8시간

function mac(data, secret) {
  return createHmac('sha256', secret).update(data).digest('base64url');
}

export function signSession(payload, secret, { now = Date.now(), ttlSec = SESSION_TTL_SEC } = {}) {
  if (!secret) throw new Error('missing secret');
  const body = { ...payload, exp: Math.floor(now / 1000) + ttlSec };
  const data = Buffer.from(JSON.stringify(body)).toString('base64url');
  return `${data}.${mac(data, secret)}`;
}

/** 서명이 맞고 만료 전이면 payload, 아니면 null. */
export function verifySession(token, secret, { now = Date.now() } = {}) {
  if (!secret || typeof token !== 'string') return null;
  const dot = token.indexOf('.');
  if (dot < 1 || dot !== token.lastIndexOf('.')) return null;
  const data = token.slice(0, dot);
  const given = Buffer.from(token.slice(dot + 1), 'base64url');
  const expected = Buffer.from(mac(data, secret), 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const body = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (typeof body.exp !== 'number' || body.exp * 1000 <= now) return null;
    return body;
  } catch {
    return null;
  }
}

export function parseCookies(header) {
  const out = {};
  if (typeof header !== 'string') return out;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 1) continue;
    const key = part.slice(0, eq).trim();
    const raw = part.slice(eq + 1).trim();
    try { out[key] = decodeURIComponent(raw); } catch { out[key] = raw; }
  }
  return out;
}

export function sessionCookie(token, maxAge = SESSION_TTL_SEC) {
  return `${COOKIE_NAME}=${token}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}

export function clearSessionCookie() {
  return `${COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
}

/** 요청 쿠키에서 로그인 사용자를 꺼낸다. 없거나 변조되면 null. */
export function readSessionUser(req, secret, opts) {
  const token = parseCookies(req.headers?.cookie)[COOKIE_NAME];
  const body = verifySession(token, secret, opts);
  if (!body || typeof body.uid !== 'string') return null;
  return { id: body.uid, name: typeof body.name === 'string' ? body.name : body.uid, role: body.role ?? 'customer' };
}
