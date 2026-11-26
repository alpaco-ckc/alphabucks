// 2~4단계 저장소: 서버 API를 fetch로 부른다. memory.js와 같은 모양.

const OFFLINE = '서버에 연결하지 못했어요. 잠시 뒤 다시 해 주세요.';

export async function requestJson(url, init = {}) {
  let res;
  try {
    res = await fetch(url, {
      credentials: 'same-origin',
      ...init,
      headers: { Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
    });
  } catch {
    throw new Error(OFFLINE);
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const err = new Error(data?.error || OFFLINE);
    err.status = res.status;
    throw err;
  }
  return data ?? {};
}

/** base 예: '/api/v2' */
export function createApiStore(base) {
  return {
    kind: 'api',
    async list() {
      const data = await requestJson(`${base}/orders`);
      return { orders: data.orders ?? [], storage: data.storage ?? 'server' };
    },
    async add(input) {
      const data = await requestJson(`${base}/orders`, { method: 'POST', body: JSON.stringify(input) });
      return data.order;
    },
  };
}

/** 4단계 로그인 API */
export function createAuthApi(base) {
  return {
    async me() {
      const data = await requestJson(`${base}/me`);
      return data.user ?? null;
    },
    async login(id, password) {
      const data = await requestJson(`${base}/login`, { method: 'POST', body: JSON.stringify({ id, password }) });
      return data.user;
    },
    async logout() {
      await requestJson(`${base}/logout`, { method: 'POST', body: '{}' });
      return null;
    },
  };
}
