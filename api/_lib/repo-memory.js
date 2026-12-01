// 메모리 저장소. 서버 함수 하나가 살아 있는 동안만 남는다(2단계용, DB가 없을 때 대체용).

/** 주문 저장소: list({stage, limit}), add(order), delete({id, stage, cancelKeyHash, userId, name}), clearStage(stage), prune(keep) */
export function createMemoryRepo({ now = () => new Date() } = {}) {
  let rows = [];
  let nextId = 1;
  return {
    kind: 'memory',
    async list({ stage, limit = 30 } = {}) {
      return rows
        .filter((r) => stage === undefined || r.stage === stage)
        .slice(-limit)
        .reverse()
        .map((r) => ({ ...r }));
    },
    async add(order) {
      const row = {
        id: nextId++,
        stage: order.stage,
        name: order.name,
        menuId: order.menuId,
        size: order.size,
        price: order.price,
        userId: order.userId ?? null,
        cancelKeyHash: order.cancelKeyHash ?? order.hash ?? null,
        createdAt: now().toISOString(),
        status: 'received',
        statusAt: null,
      };
      rows.push(row);
      return { ...row };
    },
    async findOrder({ id, stage }) {
      const row = rows.find((r) => r.id === Number(id) && r.stage === stage);
      return row ? { ...row } : null;
    },
    async setStatus({ id, stage, from, to }) {
      const row = rows.find((r) => r.id === Number(id) && r.stage === stage && r.status === from);
      if (!row) return null;
      row.status = to;
      row.statusAt = now().toISOString();
      return { ...row };
    },
    async delete({ id, stage, cancelKeyHash, hash, userId, name } = {}) {
      const targetId = Number(id);
      const keyHash = cancelKeyHash ?? hash;
      if (!Number.isInteger(targetId) || stage === undefined) return false;
      const idx = rows.findIndex((r) => {
        if (r.id !== targetId || r.stage !== stage) return false;
        if (keyHash !== undefined) return Boolean(r.cancelKeyHash) && r.cancelKeyHash === keyHash;
        if (userId !== undefined || name !== undefined) {
          return Boolean((userId && r.userId === userId) || (name && r.name === name));
        }
        return false;
      });
      if (idx === -1) return false;
      rows.splice(idx, 1);
      return true;
    },
    async clearStage(stage) {
      const before = rows.length;
      rows = rows.filter((r) => r.stage !== stage);
      return before - rows.length;
    },
    async prune(keep) {
      if (rows.length > keep) rows = rows.slice(rows.length - keep);
    },
    async count() {
      return rows.length;
    },
  };
}

/** 사용자 저장소: findUser(id) → { id, pwHash, displayName } | null */
export function createMemoryUserRepo(users = []) {
  const map = new Map(users.map((u) => [u.id, { ...u }]));
  return {
    kind: 'memory',
    async findUser(id) {
      const u = map.get(id);
      return u ? { ...u } : null;
    },
  };
}

// 함수 인스턴스 하나에서 공유하는 저장소. 처음 부를 때 만든다(import 때 만들지 않음).
const shared = new Map();
export function getSharedMemoryRepo(key) {
  if (!shared.has(key)) shared.set(key, createMemoryRepo());
  return shared.get(key);
}
