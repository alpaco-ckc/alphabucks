// 주문 API 핸들러 공장. 저장소·사용자 확인을 밖에서 넣어 주므로 시험에서 가짜를 끼울 수 있다.
import { validateOrder, maskName } from '../../shared/order-core.js';
import { LIMITS } from '../../shared/menu.js';
import { MSG, sendJson, readJson, clientIp, createRateLimiter } from './http.js';

/** 화면으로 내보낼 모양. 다른 사람의 user_id는 보내지 않는다. */
export function toPublicOrder(order, { viewer = null, maskOthers = false } = {}) {
  const mine = Boolean(viewer && order.userId && order.userId === viewer.id);
  return {
    id: order.id,
    name: maskOthers && !mine ? maskName(order.name) : order.name,
    mine,
    menuId: order.menuId,
    size: order.size,
    price: order.price,
    createdAt: order.createdAt,
  };
}

/**
 * @param {object} o
 * @param {number} o.stage 2 | 3 | 4
 * @param {() => {repo: object, storage: 'memory'|'db'}} o.getRepo
 * @param {(req) => ({id, name}|null)} [o.getUser] 4단계: 로그인 사용자
 * @param {boolean} [o.requireLogin] 주문에 로그인이 필요한지
 * @param {object} [o.limiter] createRateLimiter 결과
 */
export function createOrdersHandler({ stage, getRepo, getUser = () => null, requireLogin = false, limiter }) {
  const gate = limiter ?? createRateLimiter({ max: LIMITS.postMax, windowMs: LIMITS.postWindowMs });
  const maskOthers = requireLogin;

  return async function ordersHandler(req, res) {
    try {
      const { repo, storage } = getRepo();
      const viewer = getUser(req);

      if (req.method === 'GET') {
        const rows = await repo.list({ stage, limit: LIMITS.listMax });
        const orders = rows.map((o) => toPublicOrder(o, { viewer, maskOthers }));
        return sendJson(res, 200, { orders, storage });
      }

      if (req.method !== 'POST') {
        return sendJson(res, 405, { error: MSG.method }, { Allow: 'GET, POST' });
      }

      if (requireLogin && !viewer) return sendJson(res, 401, { error: MSG.login });
      if (!gate.allow(clientIp(req))) return sendJson(res, 429, { error: MSG.tooMany });

      let body;
      try {
        body = await readJson(req);
      } catch {
        return sendJson(res, 400, { error: MSG.badJson });
      }
      const input = { ...(body && typeof body === 'object' ? body : {}) };
      if (requireLogin) input.name = viewer.name; // 로그인 단계는 계정 이름으로 주문

      const checked = validateOrder(input);
      if (!checked.ok) return sendJson(res, 400, { error: checked.error });

      const saved = await repo.add({ ...checked.value, stage, userId: viewer?.id ?? null });
      try {
        await repo.prune?.(LIMITS.dbKeep);
      } catch (err) {
        console.error('prune failed:', err.message);
      }
      return sendJson(res, 201, { order: toPublicOrder(saved, { viewer, maskOthers }), storage });
    } catch (err) {
      console.error(`orders v${stage} failed:`, err?.message);
      return sendJson(res, 500, { error: MSG.server });
    }
  };
}
