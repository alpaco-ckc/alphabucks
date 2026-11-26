// 1단계 저장소: 브라우저 메모리. 새로고침하면 사라진다.
// 모든 저장소는 같은 모양: list(), add(input), remove(id), clearMine(orders), clearAll(code)
import { validateOrder, newestFirst } from '/shared/order-core.js';
import { LIMITS } from '/shared/menu.js';

export function createMemoryStore() {
  let rows = [];
  let nextId = 1;
  return {
    kind: 'browser',
    async list() {
      return { orders: newestFirst(rows, LIMITS.listMax), storage: 'browser' };
    },
    async add(input) {
      const checked = validateOrder(input);
      if (!checked.ok) throw new Error(checked.error);
      const order = { ...checked.value, id: nextId++, mine: true, createdAt: new Date().toISOString() };
      rows.push(order);
      return order;
    },
    async remove(id) {
      const targetId = Number(id);
      rows = rows.filter((r) => r.id !== targetId);
    },
    async clearMine() {
      rows = rows.filter((r) => !r.mine);
    },
    async clearAll() {
      rows = [];
    },
  };
}
