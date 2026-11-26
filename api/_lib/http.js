// 요청·응답 도우미와 IP별 횟수 제한. Vercel Node 함수와 scripts/serve.mjs 양쪽에서 쓴다.
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { LIMITS } from '../../shared/menu.js';

export const MSG = Object.freeze({
  method: '지원하지 않는 요청이에요.',
  badJson: '주문 내용을 읽지 못했어요. 다시 시도해 주세요.',
  tooMany: '주문이 너무 빨라요. 10초 뒤에 다시 해 주세요.',
  server: '서버에 잠시 문제가 생겼어요. 조금 뒤 다시 해 주세요.',
  login: '로그인이 필요해요.',
  badLogin: '아이디 또는 비밀번호가 맞지 않아요.',
  config: '서버 설정이 아직 끝나지 않았어요.',
  badDelete: '지울 주문을 찾지 못했어요.',
  forbiddenDelete: '내 주문만 취소할 수 있어요.',
  noResetCode: '강사용 코드가 설정되지 않았어요',
  badResetCode: '강사용 코드가 맞지 않아요.',
  resetLocked: '코드를 여러 번 틀려 10분 동안 잠겼어요. 잠시 뒤 다시 해 주세요.',
});

export function sendJson(res, status, body, extraHeaders = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  for (const [k, v] of Object.entries(extraHeaders)) res.setHeader(k, v);
  res.end(JSON.stringify(body));
}

/** Vercel이 이미 읽어 둔 req.body가 있으면 쓰고, 없으면 직접 읽는다(최대 4KB). */
export async function readJson(req, maxBytes = 4096) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
    return JSON.parse(String(req.body));
  }
  if (typeof req?.[Symbol.asyncIterator] !== 'function') return {};
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw new Error('too_large');
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? JSON.parse(text) : {};
}

/** URL 쿼리와 JSON 본문을 합쳐서 읽는다. */
export async function readInput(req, maxBytes = 4096) {
  const query = {};
  if (typeof req?.url === 'string' && req.url.includes('?')) {
    const sp = new URL(req.url, 'http://localhost').searchParams;
    for (const [k, v] of sp.entries()) query[k] = v;
  }
  const body = await readJson(req, maxBytes);
  return { ...query, ...(body && typeof body === 'object' ? body : {}) };
}

/** 2·3단계 주문 취소용 무작위 열쇠(32바이트 이상)와 SHA-256 해시. */
export function makeCancelKey(bytes = LIMITS.cancelKeyBytes) {
  return randomBytes(Math.max(32, bytes)).toString('base64url');
}

export function hashCancelKey(key) {
  if (typeof key !== 'string' || key.length === 0) return null;
  return createHash('sha256').update(key, 'utf8').digest('hex');
}

/** 문자열 상수 시간 비교(timingSafeEqual). 길이가 달라도 예외를 던지지 않는다. */
export function safeEqualText(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length === 0 || b.length === 0) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  const hashA = createHash('sha256').update(bufA).digest();
  const hashB = createHash('sha256').update(bufB).digest();
  const sameHash = timingSafeEqual(hashA, hashB);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB) && sameHash;
}

/** 같은 키(IP)에서 windowMs 안에 max번 실패하면 잠근다. */
export function createFailBlocker({
  max = LIMITS.resetFailMax,
  windowMs = LIMITS.resetBlockMs,
  now = () => Date.now(),
} = {}) {
  const fails = new Map();
  function recentOf(key, t) {
    const recent = (fails.get(key) ?? []).filter((x) => t - x < windowMs);
    if (recent.length > 0) fails.set(key, recent);
    else fails.delete(key);
    return recent;
  }
  return {
    isBlocked(key) {
      return recentOf(key, now()).length >= max;
    },
    recordFail(key) {
      const t = now();
      const recent = recentOf(key, t);
      recent.push(t);
      fails.set(key, recent);
      if (fails.size > 5000) {
        for (const k of fails.keys()) recentOf(k, t);
      }
      return recent.length >= max;
    },
    clear(key) {
      fails.delete(key);
    },
  };
}

export function clientIp(req) {
  const fwd = req.headers?.['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd) return fwd.split(',')[0].trim();
  return req.socket?.remoteAddress ?? 'unknown';
}

/** 같은 키(IP)가 windowMs 안에 max번까지만 통과. 메모리 기준. */
export function createRateLimiter({ max, windowMs, now = () => Date.now() }) {
  const hits = new Map();
  return {
    allow(key) {
      const t = now();
      const recent = (hits.get(key) ?? []).filter((x) => t - x < windowMs);
      if (recent.length >= max) {
        hits.set(key, recent);
        return false;
      }
      recent.push(t);
      hits.set(key, recent);
      if (hits.size > 5000) {
        for (const [k, list] of hits) if (list.every((x) => t - x >= windowMs)) hits.delete(k);
      }
      return true;
    },
  };
}

/** 운영(Vercel)에서는 SESSION_SECRET이 꼭 있어야 한다. 로컬에서는 개발용 값을 쓴다. */
export function sessionSecret(env = process.env) {
  if (env.SESSION_SECRET) return env.SESSION_SECRET;
  if (env.VERCEL) return null;
  return 'local-dev-only-secret';
}
