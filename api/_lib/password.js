// 비밀번호 해시(scrypt). 형식: scrypt$N$r$p$salt(base64url)$hash(base64url)
import { scrypt, randomBytes, timingSafeEqual } from 'node:crypto';

const PARAMS = { N: 16384, r: 8, p: 1 };
const KEYLEN = 32;

function scryptAsync(password, salt, params) {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEYLEN, { ...params, maxmem: 64 * 1024 * 1024 }, (err, key) => (
      err ? reject(err) : resolve(key)
    ));
  });
}

export async function hashPassword(password, salt = randomBytes(16)) {
  if (typeof password !== 'string' || password.length === 0) throw new Error('empty password');
  const key = await scryptAsync(password, salt, PARAMS);
  const { N, r, p } = PARAMS;
  return `scrypt$${N}$${r}$${p}$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

export async function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [N, r, p] = parts.slice(1, 4).map(Number);
  if (![N, r, p].every(Number.isInteger) || N > 1 << 17) return false;
  const salt = Buffer.from(parts[4], 'base64url');
  const expected = Buffer.from(parts[5], 'base64url');
  if (expected.length !== KEYLEN) return false;
  try {
    const actual = await scryptAsync(password, salt, { N, r, p });
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}
