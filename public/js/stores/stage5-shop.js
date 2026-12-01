// 기존 API 저장소를 감싸 내 주문 이름과 완료 알림 여부만 이 브라우저에 보관한다.
import { createApiStore } from './api.js';

const STORAGE_KEY = 'alphabucks:stage5:myOrders';

export function createShopStore() {
  const api = createApiStore('/api/v5');
  let memory = {};
  function read() {
    try {
      const data = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? '{}');
      if (data && typeof data === 'object' && !Array.isArray(data)) return { ...memory, ...data };
    } catch { /* 저장이 막힌 브라우저에서는 이 탭의 기억을 쓴다. */ }
    return { ...memory };
  }
  function write(records) {
    memory = records;
    try { globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(records)); }
    catch { /* 메모리 사본으로 계속 쓴다. */ }
  }
  return {
    ...api,
    async add(input) {
      const order = await api.add(input);
      if (order) write({ ...read(), [order.id]: { name: input.name, notified: false } });
      return order;
    },
    async list() {
      const data = await api.list();
      const records = read();
      return { ...data, orders: data.orders.map((o) => o.mine && typeof records[o.id]?.name === 'string'
        ? { ...o, name: records[o.id].name } : o) };
    },
    takeCompleted(orders) {
      const records = read();
      let completed = false;
      for (const order of orders) {
        if (order.mine && order.status === 'done' && !records[order.id]?.notified) {
          records[order.id] = { ...records[order.id], notified: true };
          completed = true;
        }
      }
      if (completed) write(records);
      return completed;
    },
  };
}
