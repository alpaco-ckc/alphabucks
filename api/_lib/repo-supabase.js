// Supabase 저장소. PostgREST REST API를 fetch로 부른다. 키는 서버에서만 쓴다.
// 오류 메시지에 키·URL·응답 본문을 담지 않는다.

const ORDER_COLS = 'id,stage,name,menu_id,size,price,user_id,created_at,status,status_at';

function toOrder(row) {
  return {
    id: row.id,
    stage: row.stage,
    name: row.name,
    menuId: row.menu_id,
    size: row.size,
    price: row.price,
    userId: row.user_id ?? null,
    createdAt: row.created_at,
    status: row.status,
    statusAt: row.status_at ?? null,
  };
}

export function createSupabaseRepo({ url, key, fetchImpl = globalThis.fetch }) {
  if (!url || !key) throw new Error('supabase not configured');
  const base = `${url.replace(/\/+$/, '')}/rest/v1`;
  const headers = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
  };

  async function call(path, init = {}) {
    let res;
    try {
      res = await fetchImpl(`${base}${path}`, { ...init, headers: { ...headers, ...init.headers } });
    } catch {
      throw new Error('db_unreachable');
    }
    if (!res.ok) throw new Error(`db_error_${res.status}`);
    if (res.status === 204) return null;
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }

  return {
    kind: 'db',
    async list({ stage, limit = 30 } = {}) {
      const q = new URLSearchParams({ select: ORDER_COLS, order: 'id.desc', limit: String(limit) });
      if (stage !== undefined) q.set('stage', `eq.${stage}`);
      const rows = await call(`/alphabucks_orders?${q}`);
      return (rows ?? []).map(toOrder);
    },
    async add(order) {
      const rows = await call('/alphabucks_orders', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({
          stage: order.stage,
          name: order.name,
          menu_id: order.menuId,
          size: order.size,
          price: order.price,
          user_id: order.userId ?? null,
          cancel_key_hash: order.cancelKeyHash ?? order.hash ?? null,
        }),
      });
      return toOrder(rows[0]);
    },
    async findOrder({ id, stage }) {
      const q = new URLSearchParams({ select: ORDER_COLS, id: `eq.${id}`, stage: `eq.${stage}`, limit: '1' });
      const rows = await call(`/alphabucks_orders?${q}`);
      return rows?.[0] ? toOrder(rows[0]) : null;
    },
    async setStatus({ id, stage, from, to }) {
      const q = new URLSearchParams({ id: `eq.${id}`, stage: `eq.${stage}`, status: `eq.${from}` });
      const rows = await call(`/alphabucks_orders?${q}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ status: to, status_at: new Date().toISOString() }),
      });
      return rows?.[0] ? toOrder(rows[0]) : null;
    },
    async delete({ id, stage, cancelKeyHash, hash, userId, name } = {}) {
      const targetId = Number(id);
      const keyHash = cancelKeyHash ?? hash;
      if (!Number.isInteger(targetId) || stage === undefined) return false;
      const q = new URLSearchParams({ id: `eq.${targetId}`, stage: `eq.${stage}` });
      if (keyHash !== undefined) {
        if (!keyHash) return false;
        q.set('cancel_key_hash', `eq.${keyHash}`);
      } else if (userId) {
        q.set('user_id', `eq.${userId}`);
      } else if (name) {
        q.set('name', `eq.${name}`);
      } else {
        return false;
      }
      const rows = await call(`/alphabucks_orders?${q}`, {
        method: 'DELETE',
        headers: { Prefer: 'return=representation' },
      });
      return Array.isArray(rows) && rows.length > 0;
    },
    async clearStage(stage) {
      if (stage === undefined) return 0;
      const q = new URLSearchParams({ stage: `eq.${stage}` });
      const rows = await call(`/alphabucks_orders?${q}`, {
        method: 'DELETE',
        headers: { Prefer: 'return=representation' },
      });
      return Array.isArray(rows) ? rows.length : 0;
    },
    /** 표 전체에서 최근 keep개만 남기고 오래된 것을 지운다. */
    async prune(keep) {
      const q = new URLSearchParams({ select: 'id', order: 'id.desc', offset: String(keep - 1), limit: '1' });
      const rows = await call(`/alphabucks_orders?${q}`);
      if (!rows || rows.length === 0) return;
      const cutoff = Number(rows[0].id);
      if (!Number.isFinite(cutoff)) return;
      await call(`/alphabucks_orders?id=lt.${cutoff}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
    },
    async findUser(id) {
      const q = new URLSearchParams({ select: 'id,pw_hash,display_name,role', id: `eq.${id}`, limit: '1' });
      const rows = await call(`/alphabucks_users?${q}`);
      const row = rows?.[0];
      return row ? { id: row.id, pwHash: row.pw_hash, displayName: row.display_name, role: row.role ?? 'customer' } : null;
    },
  };
}
