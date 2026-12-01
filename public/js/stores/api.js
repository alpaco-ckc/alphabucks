// 2~5단계 저장소: 서버 API를 fetch로 부른다. memory.js와 같은 모양.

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
  const storageKey = `alphabucks:cancelKeys:${base}`;
  let memKeys = {};

  function readKeys() {
    try {
      const raw = globalThis.localStorage?.getItem(storageKey);
      if (!raw) return { ...memKeys };
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return { ...memKeys, ...parsed };
      }
    } catch {
      // localStorage가 막혀 있어도 화면은 그대로 동작한다.
    }
    return { ...memKeys };
  }

  function writeKeys(next) {
    memKeys = { ...next };
    try {
      globalThis.localStorage?.setItem(storageKey, JSON.stringify(next));
    } catch {
      // localStorage 쓰기 실패 무시
    }
  }

  function saveKey(id, key) {
    if (id === undefined || id === null || typeof key !== 'string' || !key) return;
    const next = readKeys();
    next[String(id)] = key;
    writeKeys(next);
  }

  function removeKey(id) {
    const next = readKeys();
    delete next[String(id)];
    writeKeys(next);
  }

  function clearKeys() {
    memKeys = {};
    try {
      globalThis.localStorage?.removeItem(storageKey);
    } catch {
      // localStorage 삭제 실패 무시
    }
  }

  return {
    kind: 'api',
    async list() {
      const data = await requestJson(`${base}/orders`);
      const keys = readKeys();
      const orders = (data.orders ?? []).map((o) => (
        o.mine || Object.prototype.hasOwnProperty.call(keys, String(o.id))
          ? { ...o, mine: true }
          : o
      ));
      return { orders, storage: data.storage ?? 'server' };
    },
    async add(input) {
      const data = await requestJson(`${base}/orders`, { method: 'POST', body: JSON.stringify(input) });
      const order = data.order;
      const cancelKey = data.cancelKey ?? order?.cancelKey;
      if (order?.id !== undefined && cancelKey) {
        saveKey(order.id, cancelKey);
      }
      return order ? { ...order, mine: true } : order;
    },
    async remove(id) {
      const keys = readKeys();
      const key = keys[String(id)];
      try {
        await requestJson(`${base}/orders`, {
          method: 'DELETE',
          body: JSON.stringify(key ? { id, key } : { id }),
        });
        if (key) removeKey(id);
      } catch (err) {
        if (key && err?.status === 403) removeKey(id);
        throw err;
      }
    },
    async clearMine(orders = []) {
      const mine = orders.filter((o) => o.mine);
      for (const o of mine) {
        await this.remove(o.id);
      }
    },
    async restart() {
      const data = await requestJson(`${base}/orders`, { method: 'POST', body: JSON.stringify({ restart: true }) });
      if (data.cleared) clearKeys();
      return data;
    },
    async clearAll(resetCode = '') {
      await requestJson(`${base}/orders`, {
        method: 'DELETE',
        body: JSON.stringify({ resetCode }),
      });
      clearKeys();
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
