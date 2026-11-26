// 요청·응답 도우미와 IP별 횟수 제한. Vercel Node 함수와 scripts/serve.mjs 양쪽에서 쓴다.

export const MSG = Object.freeze({
  method: '지원하지 않는 요청이에요.',
  badJson: '주문 내용을 읽지 못했어요. 다시 시도해 주세요.',
  tooMany: '주문이 너무 빨라요. 10초 뒤에 다시 해 주세요.',
  server: '서버에 잠시 문제가 생겼어요. 조금 뒤 다시 해 주세요.',
  login: '로그인이 필요해요.',
  badLogin: '아이디 또는 비밀번호가 맞지 않아요.',
  config: '서버 설정이 아직 끝나지 않았어요.',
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
