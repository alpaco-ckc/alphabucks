// 상태 변경은 바리스타만 수행하며, 읽은 상태가 그대로일 때만 저장한다.
import { STATUSES, canMove } from '../../shared/order-core.js';
import { LIMITS } from '../../shared/menu.js';
import { MSG, sendJson, readJson, clientIp, createRateLimiter } from './http.js';
import { toPublicOrder } from './orders-handler.js';

export function createStatusHandler({ stage, getRepo, getUser = () => null, limiter }) {
  const gate = limiter ?? createRateLimiter({ max: 30, windowMs: 10_000 });
  return async function statusHandler(req, res) {
    if (req.method !== 'POST') return sendJson(res, 405, { error: MSG.method }, { Allow: 'POST' });
    try {
      const viewer = getUser(req);
      if (viewer?.role !== 'barista') return sendJson(res, 403, { error: '바리스타 계정만 바꿀 수 있어요.' });
      if (!gate.allow(clientIp(req))) return sendJson(res, 429, { error: '변경이 너무 빨라요. 잠시 뒤 다시 해 주세요.' });
      let input;
      try { input = await readJson(req); }
      catch { return sendJson(res, 400, { error: MSG.badJson }); }
      const id = Number(input?.id);
      const to = input?.to;
      if (!STATUSES.includes(to)) return sendJson(res, 400, { error: '주문 상태를 다시 골라 주세요.' });
      if (!Number.isSafeInteger(id) || id <= 0) return sendJson(res, 404, { error: '주문을 찾지 못했어요.' });
      const { repo } = getRepo();
      const order = repo.findOrder
        ? await repo.findOrder({ id, stage })
        : (await repo.list({ stage, limit: LIMITS.dbKeep })).find((o) => o.id === id);
      if (!order || order.stage !== stage) return sendJson(res, 404, { error: '주문을 찾지 못했어요.' });
      if (!canMove(order.status, to)) return sendJson(res, 400, { error: '상태는 다음 칸으로만 옮길 수 있어요.' });
      const saved = await repo.setStatus({ id, stage, from: order.status, to });
      if (!saved) return sendJson(res, 409, { error: '다른 사람이 먼저 바꿨어요. 새로 보기를 눌러 주세요.' });
      return sendJson(res, 200, { order: toPublicOrder(saved, { viewer, stage }) });
    } catch (err) {
      console.error(`status v${stage} failed:`, err?.message);
      return sendJson(res, 500, { error: MSG.server });
    }
  };
}
