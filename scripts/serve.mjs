// 로컬 확인용 간단 서버(의존성 없음). node scripts/serve.mjs → http://localhost:3000
// public/ 정적 파일, /shared/ 모듈, /api/* 함수를 Vercel과 같은 주소로 연결한다.
// 환경 변수가 없으면 3~5단계는 서버 메모리로 대신 저장한다.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, normalize, join, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = Number(process.env.PORT) || 3000;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
};

const API_ROUTES = new Set([
  '/api/v2/orders', '/api/v3/orders', '/api/v4/orders',
  '/api/v4/login', '/api/v4/logout', '/api/v4/me',
  '/api/v5/orders', '/api/v5/status',
]);

/** URL 경로 → 디스크 경로. 정해진 폴더 밖으로 나가면 null. */
function resolveStatic(pathname) {
  const [base, rel] = pathname.startsWith('/shared/')
    ? [join(ROOT, 'shared'), pathname.slice('/shared/'.length)]
    : [join(ROOT, 'public'), pathname === '/' ? 'index.html' : pathname.slice(1)];
  const full = normalize(join(base, rel));
  return full.startsWith(base + sep) ? full : null;
}

async function serveStatic(pathname, res) {
  const file = resolveStatic(decodeURIComponent(pathname));
  try {
    if (!file || !(await stat(file)).isFile()) throw new Error('not found');
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('찾는 파일이 없어요.');
  }
}

const handlers = new Map();
async function apiHandler(pathname) {
  if (!handlers.has(pathname)) {
    const url = pathToFileURL(join(ROOT, `${pathname.slice(1)}.js`));
    handlers.set(pathname, (await import(url.href)).default);
  }
  return handlers.get(pathname);
}

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (API_ROUTES.has(pathname)) {
    const handler = await apiHandler(pathname);
    return handler(req, res);
  }
  if (pathname.startsWith('/api/')) {
    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ error: '없는 주소예요.' }));
  }
  return serveStatic(pathname, res);
}).listen(PORT, () => {
  console.log(`알파벅스 로컬 서버: http://localhost:${PORT}`);
});
