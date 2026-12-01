// 환경 변수에 따라 저장소를 고른다. 처음 요청 때 만들고, import 때는 아무것도 하지 않는다.
// SUPABASE_URL·SUPABASE_SERVICE_KEY가 없으면 메모리 저장소로 대신한다(로컬 체험용).
import { createSupabaseRepo } from './repo-supabase.js';
import { getSharedMemoryRepo, createMemoryUserRepo } from './repo-memory.js';
import { hashPassword } from './password.js';
import { sessionSecret } from './http.js';
import { readSessionUser } from './session.js';

export const TEST_ACCOUNTS = Object.freeze(
  Array.from({ length: 10 }, (_, i) => `test${i + 1}`),
);
export const BARISTA_ACCOUNT = 'barista';

let supabase = null;
function supabaseRepo(env) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY) return null;
  supabase ??= createSupabaseRepo({ url: env.SUPABASE_URL, key: env.SUPABASE_SERVICE_KEY });
  return supabase;
}

export function orderRepoFor(stage, env = process.env) {
  const db = supabaseRepo(env);
  if (db) return { repo: db, storage: 'db' };
  return { repo: getSharedMemoryRepo(`v${stage}`), storage: 'memory' };
}

// DB가 없을 때 쓰는 체험 계정 저장소. 해시는 처음 로그인할 때 계정별로 한 번 만든다.
let fallbackUsers = null;
function memoryTestUsers() {
  if (fallbackUsers) return fallbackUsers;
  const cache = new Map();
  const empty = createMemoryUserRepo([]);
  fallbackUsers = {
    kind: 'memory',
    async findUser(id) {
      if (!TEST_ACCOUNTS.includes(id) && id !== BARISTA_ACCOUNT) return empty.findUser(id);
      if (!cache.has(id)) cache.set(id, hashPassword(id));
      return { id, pwHash: await cache.get(id), displayName: id, role: id === BARISTA_ACCOUNT ? 'barista' : 'customer' };
    },
  };
  return fallbackUsers;
}

export function userRepo(env = process.env) {
  return supabaseRepo(env) ?? memoryTestUsers();
}

export function getSecret() {
  return sessionSecret();
}

export function currentUser(req) {
  const secret = sessionSecret();
  return secret ? readSessionUser(req, secret) : null;
}
